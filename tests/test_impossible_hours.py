"""An hour no home could use in a meter's statistics, raised as a Repair (ADR-0045).

Driven through the real recorder, issue registry and Repairs flow manager: the
statistics are imported as Home Assistant keeps them, and the correction is the
recorder's own adjustment, read back afterwards.
"""

from __future__ import annotations

import json
import logging
import threading
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path
from statistics import median
from typing import TYPE_CHECKING, Any
from unittest.mock import patch
from zoneinfo import ZoneInfo

import pytest
from homeassistant.components.energy.data import async_get_manager
from homeassistant.components.recorder.db_schema import StatisticsShortTerm
from homeassistant.components.recorder.models import (
    StatisticData,
    StatisticMeanType,
    StatisticMetaData,
)
from homeassistant.components.recorder.statistics import (
    async_import_statistics,
    statistics_during_period,
)
from homeassistant.components.repairs import repairs_flow_manager
from homeassistant.config_entries import ConfigSubentryData
from homeassistant.const import CONF_NAME
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.recorder import get_instance
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry,
    async_fire_time_changed,
)
from pytest_homeassistant_custom_component.components.recorder.common import (
    async_wait_recording_done,
)

from custom_components.home_energy_advisor import impossible_hours
from custom_components.home_energy_advisor.const import (
    CONF_CURRENCY,
    CONF_FIXED_PRICE,
    CONF_GRID_EXPORT_ENTITY,
    CONF_GRID_IMPORT_ENTITY,
    DOMAIN,
    SUBENTRY_TYPE_GRID,
)
from custom_components.home_energy_advisor.energy_dashboard import dashboard_money

if TYPE_CHECKING:
    from typing import Literal

    from freezegun.api import FrozenDateTimeFactory
    from homeassistant.core import HomeAssistant

LOCAL = ZoneInfo("Europe/Madrid")
# The integration's own common strings, which a test in English is shown.
LABELS: dict[str, str] = json.loads(
    (Path(impossible_hours.__file__).parent / "strings.json").read_text(
        encoding="utf-8"
    )
)["common"]
METER = "sensor.grid_import"
# The faulty hour: 20:00 on Wednesday 14 October 2026, local time.
FAULT = datetime(2026, 10, 14, 20, tzinfo=LOCAL)
# What the meter recorded at 20:00 on each of the seven days either side.
EVENINGS = [0.2, 0.6, 1.4, 0.5, 0.8, 0.3, 0.7, 0.9, 0.4, 1.1, 0.6, 0.5, 0.2, 1.0]
# Every other hour of the fortnight.
ORDINARY_HOUR = 0.25

_GRID = {
    CONF_NAME: "Grid",
    CONF_GRID_IMPORT_ENTITY: METER,
    CONF_GRID_EXPORT_ENTITY: "sensor.grid_export",
    CONF_FIXED_PRICE: 0.2,
}


def _house() -> MockConfigEntry:
    return MockConfigEntry(
        domain=DOMAIN,
        version=8,
        data={CONF_CURRENCY: "EUR"},
        subentries_data=[
            ConfigSubentryData(
                subentry_type=SUBENTRY_TYPE_GRID,
                title="Grid",
                data=_GRID,
                unique_id=None,
            )
        ],
    )


def _fortnight(
    fault_kwh: float | None, evenings: list[float] = EVENINGS
) -> list[tuple[datetime, float]]:
    """Each hour of the fortnight around the fault, and what the meter recorded.

    Each evening at 20:00 records the next of `evenings`, every other hour
    `ORDINARY_HOUR`, and the faulty hour `fault_kwh`.
    """
    first = FAULT - timedelta(days=7, hours=20)
    evening = iter(evenings)
    hours = []
    for index in range(15 * 24):
        start = first + timedelta(hours=index)
        if start == FAULT:
            change = fault_kwh if fault_kwh is not None else ORDINARY_HOUR
        elif start.hour == FAULT.hour:
            change = next(evening, ORDINARY_HOUR)
        else:
            change = ORDINARY_HOUR
        hours.append((start, change))
    return hours


def _record_fortnight(  # noqa: PLR0913 - each way a meter's statistics go wrong
    hass: HomeAssistant,
    fault_kwh: float | None,
    *,
    fault_reading: float | None = None,
    evenings: list[float] = EVENINGS,
    statistic_id: str = METER,
    gap_hours: int = 0,
    restarted: bool = False,
) -> None:
    """A fortnight of a meter's hourly statistics around the fault.

    `fault_reading` is the meter's own reading at the end of the faulty hour,
    where it differs from the running total, as when a sensor read zero and
    came back. `gap_hours` leaves no rows for that many hours before the fault,
    as when an integration stopped delivering data, so the fault's change is
    all that arrived across them. `restarted` starts the running total again
    from zero at the fault, as Home Assistant does when a statistic restarts.
    """
    total = 1000.0
    rows = []
    for start, change in _fortnight(fault_kwh, evenings):
        if FAULT - timedelta(hours=gap_hours) <= start < FAULT:
            continue
        total = 0.0 if start == FAULT and restarted else total + change
        state = fault_reading if start == FAULT and fault_reading else total
        rows.append(StatisticData(start=start.astimezone(UTC), state=state, sum=total))
    async_import_statistics(hass, _metadata(statistic_id), rows)


# What the import was charged: evenings dearer than the rest of the day.
EVENING_PRICE = 0.3
DAY_PRICE = 0.2
COST = "sensor.grid_import_cost"


def _record_cost(
    hass: HomeAssistant, fault_kwh: float, statistic_id: str = COST
) -> None:
    """The Energy Dashboard's cost of the same fortnight, its fault priced too.

    A glitch is priced at the hour's real price, as Home Assistant's cost sensor
    prices whatever the meter reports. Export's compensation is recorded the
    same way.
    """
    total = 0.0
    rows = []
    for start, change in _fortnight(fault_kwh):
        price = EVENING_PRICE if start.hour == FAULT.hour else DAY_PRICE
        total += change * price
        rows.append(StatisticData(start=start.astimezone(UTC), state=total, sum=total))
    metadata = StatisticMetaData(
        has_sum=True,
        mean_type=StatisticMeanType.NONE,
        name=None,
        source="recorder",
        statistic_id=statistic_id,
        unit_class=None,
        unit_of_measurement="EUR",
    )
    async_import_statistics(hass, metadata, rows)


async def _energy_dashboard(hass: HomeAssistant, *sources: dict[str, Any]) -> None:
    """Save the Energy Dashboard's sources, as its own editor does."""
    manager = await async_get_manager(hass)
    update: Any = {"energy_sources": [dict(source) for source in sources]}
    await manager.async_update(update)
    await hass.async_block_till_done()


# The Energy Dashboard's grid source, its import priced by a cost statistic.
_PRICED_GRID = {
    "type": "grid",
    "stat_energy_from": METER,
    "stat_energy_to": "sensor.grid_export",
    "stat_cost": COST,
}


def _record_five_minutes(hass: HomeAssistant, windows: dict[int, float]) -> None:
    """The faulty hour's five-minute statistics: each window's change by minute."""
    total = 1000.0
    rows = [
        StatisticData(
            start=(FAULT - timedelta(minutes=5)).astimezone(UTC), state=total, sum=total
        )
    ]
    for minute in range(0, 60, 5):
        total += windows.get(minute, 0.0)
        start = FAULT + timedelta(minutes=minute)
        rows.append(StatisticData(start=start.astimezone(UTC), state=total, sum=total))
    get_instance(hass).async_import_statistics(
        _metadata(METER), rows, StatisticsShortTerm
    )


def _metadata(statistic_id: str) -> StatisticMetaData:
    return StatisticMetaData(
        has_sum=True,
        mean_type=StatisticMeanType.NONE,
        name=None,
        source="recorder",
        statistic_id=statistic_id,
        unit_class="energy",
        unit_of_measurement="kWh",
    )


async def _set_up(hass: HomeAssistant) -> MockConfigEntry:
    await hass.config.async_set_time_zone("Europe/Madrid")
    await async_wait_recording_done(hass)
    entry = _house()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


def _issue_id(key: str = "impossible_hour", statistic_id: str = METER) -> str:
    return f"{key}_{statistic_id}_{int(FAULT.timestamp())}"


def _cost_issue_id() -> str:
    return _issue_id("impossible_cost", COST)


def _issue(hass: HomeAssistant, issue_id: str | None = None) -> ir.IssueEntry | None:
    return ir.async_get(hass).async_get_issue(DOMAIN, issue_id or _issue_id())


async def _choice(hass: HomeAssistant, issue_id: str | None = None) -> Any:  # noqa: ANN401 - the flow's result
    """Open the Repair, as selecting it in Settings does: its first step."""
    await async_setup_component(hass, "repairs", {})
    manager = repairs_flow_manager(hass)
    assert manager is not None
    return await manager.async_init(DOMAIN, data={"issue_id": issue_id or _issue_id()})


async def _open(hass: HomeAssistant, issue_id: str | None = None) -> Any:  # noqa: ANN401 - the flow's result
    """Open the Repair and choose to correct the hour."""
    choice = await _choice(hass, issue_id)
    return await _answer(choice["flow_id"], {"next_step_id": "correct"}, hass)


async def _answer(flow_id: str, answer: dict[str, Any], hass: HomeAssistant) -> Any:  # noqa: ANN401
    manager = repairs_flow_manager(hass)
    assert manager is not None
    result = await manager.async_configure(flow_id, answer)
    await hass.async_block_till_done()
    return result


def _hour_now(
    hass: HomeAssistant,
    period: Literal["hour", "5minute"] = "hour",
    at: datetime = FAULT,
) -> float:
    """What the recorder now holds as the meter's change in that interval."""
    length = timedelta(hours=1) if period == "hour" else timedelta(minutes=5)
    rows = statistics_during_period(
        hass, at, at + length, {METER}, period, {"energy": "kWh"}, {"change"}
    )
    change = rows[METER][0]["change"]
    assert change is not None
    return float(change)


# Finding it


@pytest.mark.usefixtures("recorder_mock")
async def test_an_impossible_hour_raises_a_repair_naming_meter_hour_and_kwh(
    hass: HomeAssistant,
) -> None:
    # Given - 11,041 kWh recorded in one hour on the grid meter
    _record_fortnight(hass, 11041.0)
    entry = await _set_up(hass)

    # When - the daily check runs
    await impossible_hours.async_check(hass, entry)

    # Then - one Repair the household can answer, saying which, when and how much
    issue = _issue(hass)
    assert issue is not None
    assert issue.is_fixable is True
    assert issue.translation_key == "impossible_hour"
    assert issue.translation_placeholders == {
        "sensor": METER,
        "when": "2026-10-14 20:00",
        "recorded": "11041.00 kWh",
    }


@pytest.mark.usefixtures("recorder_mock")
async def test_an_hour_at_the_ceiling_raises_nothing(hass: HomeAssistant) -> None:
    # Given - exactly 100 kWh, more than this home would use, but possible
    _record_fortnight(hass, 100.0)
    entry = await _set_up(hass)

    # When
    found = await impossible_hours.async_check(hass, entry)

    # Then
    assert found == []
    assert _issue(hass) is None


@pytest.mark.usefixtures("recorder_mock")
async def test_the_repair_clears_once_the_hour_is_corrected_elsewhere(
    hass: HomeAssistant,
) -> None:
    # Given - raised, then corrected in Developer Tools rather than here
    _record_fortnight(hass, 11041.0)
    entry = await _set_up(hass)
    await impossible_hours.async_check(hass, entry)
    get_instance(hass).async_adjust_statistics(
        METER, FAULT.astimezone(UTC), -11040.5, "kWh"
    )
    await async_wait_recording_done(hass)

    # When - the next day's check
    await impossible_hours.async_check(hass, entry)

    # Then - nothing left to answer
    assert _issue(hass) is None


@pytest.mark.usefixtures("recorder_mock")
async def test_the_check_runs_after_setup_and_then_daily(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given
    _record_fortnight(hass, 11041.0)
    await _set_up(hass)
    assert _issue(hass) is None

    # When - a few minutes after Home Assistant starts
    freezer.tick(timedelta(minutes=6))
    async_fire_time_changed(hass)
    await hass.async_block_till_done(wait_background_tasks=True)

    # Then
    assert _issue(hass) is not None


# What probably happened, and what it should have been


@pytest.mark.usefixtures("recorder_mock")
async def test_a_whole_total_counted_again_is_named_as_such(
    hass: HomeAssistant,
) -> None:
    # Given - the change is the meter's own reading: it read zero, then came
    # back, and its whole total was counted as that hour's use
    _record_fortnight(hass, 1084.65, fault_reading=1084.7)
    entry = await _set_up(hass)

    # When
    (found,) = await impossible_hours.async_check(hass, entry)

    # Then
    assert found.cause == impossible_hours.CAUSE_COUNTED_AGAIN


def test_a_fall_and_a_plain_jump_are_told_apart() -> None:
    # Given / When / Then - a fall is a fall, and a jump not matching the
    # reading is a jump
    fell = impossible_hours.ImpossibleHour(METER, FAULT, -500.0, 900.0)
    jumped = impossible_hours.ImpossibleHour(METER, FAULT, 500.0, 2500.0)
    assert fell.cause == impossible_hours.CAUSE_FELL
    assert jumped.cause == impossible_hours.CAUSE_JUMPED


@pytest.mark.usefixtures("recorder_mock")
async def test_the_same_hour_either_side_suggests_its_median_and_range(
    hass: HomeAssistant,
) -> None:
    # Given
    _record_fortnight(hass, 11041.0)
    entry = await _set_up(hass)

    # When
    (found,) = await impossible_hours.async_check(hass, entry)

    # Then - the household's own evenings, not the hours around the fault, to
    # the watt-hour, as it is typed into a form
    assert found.suggestion is not None
    assert found.suggestion.value == round(median(EVENINGS), 3)
    assert (found.suggestion.low, found.suggestion.high) == pytest.approx(
        (min(EVENINGS), max(EVENINGS))
    )
    assert found.suggestion.window is None
    assert found.corrected_at == FAULT


@pytest.mark.usefixtures("recorder_mock")
async def test_too_few_similar_hours_suggest_nothing(hass: HomeAssistant) -> None:
    # Given - only two evenings either side differ from an impossible one
    _record_fortnight(hass, 11041.0, evenings=[0.6, 0.8, *[500.0] * 12])
    entry = await _set_up(hass)

    # When
    found = await impossible_hours.async_check(hass, entry)

    # Then - the fault, but nothing to suggest for it
    fault = next(hour for hour in found if hour.start == FAULT)
    assert fault.suggestion is None


@pytest.mark.usefixtures("recorder_mock")
async def test_five_minutes_pin_the_jump_and_the_rest_of_the_hour(
    hass: HomeAssistant,
) -> None:
    # Given - the hour is recent enough to have its five-minute statistics:
    # 11,040.6 kWh in the five minutes from 20:35, 0.04 in each of the others
    windows = dict.fromkeys(range(0, 60, 5), 0.04) | {35: 11040.6}
    _record_fortnight(hass, sum(windows.values()))
    _record_five_minutes(hass, windows)
    entry = await _set_up(hass)

    # When
    (found,) = await impossible_hours.async_check(hass, entry)

    # Then - the rest of the hour as recorded, and a typical five minutes for
    # the faulty one, corrected where the jump is
    assert found.suggestion is not None
    assert found.suggestion.value == pytest.approx(0.44 + 0.04)
    assert found.suggestion.rest == pytest.approx(0.44)
    assert found.suggestion.jump == pytest.approx(11040.6)
    assert found.corrected_at == FAULT + timedelta(minutes=35)


# The Energy Dashboard's meters, and its cost, each with a Repair of its own


# Years of history (GitHub #64)


def _hourly_rows(
    start: datetime, hours: int, kwh: float, price: float, glitch_at: int
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """A meter's and its cost's hourly rows, as the recorder gives them.

    Every hour `kwh` at `price`, but one hour `glitch_at` recording 11,000 kWh
    and its cost at the same price.
    """
    meter, cost = [], []
    meter_sum = cost_sum = 0.0
    for hour in range(hours):
        energy = 11000.0 if hour == glitch_at else kwh
        meter_sum += energy
        cost_sum += energy * price
        moment = start + timedelta(hours=hour)
        meter.append(
            {"start": moment, "change": energy, "state": meter_sum, "sum": meter_sum}
        )
        cost.append(
            {
                "start": moment,
                "change": energy * price,
                "state": cost_sum,
                "sum": cost_sum,
            }
        )
    return meter, cost


def test_years_of_hourly_history_are_checked_in_seconds() -> None:
    # Given - three years of a meter and its cost, every hour, as a home that
    # has run Home Assistant since 2023 has; one glitched hour in the middle
    hours = 3 * 365 * 24
    meter, cost = _hourly_rows(
        datetime(2023, 11, 1, tzinfo=UTC), hours, 0.5, 0.2, glitch_at=hours // 2
    )
    checked = {
        METER: impossible_hours.Checked(METER, impossible_hours.ENERGY, COST),
        COST: impossible_hours.Checked(COST, impossible_hours.MONEY, METER),
    }

    # When
    began = time.perf_counter()
    found = impossible_hours.impossible_hours(
        {METER: meter, COST: cost}, checked, {COST: "EUR"}
    )
    took = time.perf_counter() - began

    # Then - found, both the meter's hour and its cost's, in seconds: a check
    # that scanned every price for every hour took minutes, on the event loop
    assert {(hour.statistic_id, round(hour.change, 2)) for hour in found} == {
        (METER, 11000.0),
        (COST, 2200.0),
    }
    assert took < 10


def test_the_dearest_price_is_from_the_week_either_side_the_hour_left_out() -> None:
    # Given - a glitched cost hour; a price of 0.50 exactly seven days before
    # it, a dearer 0.90 just beyond the week, and the glitched hour's own
    start = datetime(2026, 10, 1, tzinfo=UTC)
    glitch = 14 * 24
    meter, cost = _hourly_rows(start, 28 * 24, 1.0, 0.2, glitch_at=glitch)
    week_before = glitch - 7 * 24
    cost[week_before]["change"] = 0.5
    cost[week_before - 1]["change"] = 0.9
    checked = {COST: impossible_hours.Checked(COST, impossible_hours.MONEY, METER)}

    # When
    (hour,) = impossible_hours.impossible_hours(
        {METER: meter, COST: cost}, checked, {COST: "EUR"}
    )

    # Then - judged against 100 kWh at the week's dearest, 0.50, the edge of the
    # week counted and what lies beyond it not
    assert hour.start == start + timedelta(hours=glitch)
    assert hour.ceiling == pytest.approx(100 * 0.5)


@pytest.mark.usefixtures("recorder_mock")
async def test_the_check_is_worked_out_off_the_event_loop(hass: HomeAssistant) -> None:
    # Given - a recorded fortnight with an impossible hour
    _record_fortnight(hass, 11041.0)
    entry = await _set_up(hass)
    threads: list[str] = []
    real = impossible_hours.impossible_hours

    def watched(*args: Any, **kwargs: Any) -> Any:  # noqa: ANN401 - passed through
        threads.append(threading.current_thread().name)
        return real(*args, **kwargs)

    # When
    with patch.object(impossible_hours, "impossible_hours", watched):
        await impossible_hours.async_check(hass, entry)

    # Then - in an executor thread, so years of history never stall Home
    # Assistant
    assert threads
    assert threads[0] != threading.main_thread().name


# Three months of a meter, checked ten days at a time: a glitch on the edge of a
# window, and a row ending a nine-day gap that began in the window before.
_MONTHS_FROM = datetime(2026, 7, 1, tzinfo=LOCAL)
_ON_THE_EDGE = datetime(2026, 7, 11, tzinfo=LOCAL)
_GAP_FROM = datetime(2026, 8, 1, tzinfo=LOCAL)
_GAP_ENDS = datetime(2026, 8, 10, tzinfo=LOCAL)


def _record_months(hass: HomeAssistant) -> None:
    total = 1000.0
    rows = []
    start = _MONTHS_FROM
    while start < datetime(2026, 10, 1, tzinfo=LOCAL):
        if not _GAP_FROM <= start < _GAP_ENDS:
            change = {_ON_THE_EDGE: 11000.0, _GAP_ENDS: 30000.0}.get(start, 0.5)
            total += change
            rows.append(
                StatisticData(start=start.astimezone(UTC), state=total, sum=total)
            )
        start += timedelta(hours=1)
    async_import_statistics(hass, _metadata(METER), rows)


@pytest.mark.usefixtures("recorder_mock")
async def test_all_the_history_is_read_a_window_at_a_time(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Given - three months, checked ten days at a time
    _record_months(hass)
    entry = await _set_up(hass)
    monkeypatch.setattr(impossible_hours, "_WINDOW", timedelta(days=10))
    spans: list[timedelta] = []

    def watched(
        hass: HomeAssistant,
        start: datetime,
        end: datetime,
        *args: Any,  # noqa: ANN401 - passed through
    ) -> Any:  # noqa: ANN401 - passed through
        if args[1] == "hour":
            spans.append(end - start)
        return statistics_during_period(hass, start, end, *args)

    # When
    with patch.object(impossible_hours, "statistics_during_period", watched):
        found = await impossible_hours.async_check(hass, entry)

    # Then - the glitch on the edge of a window found once, and the row ending
    # the gap judged by the 217 hours since the row before it, which was read
    # in an earlier window: 30,000 kWh is more than 100 kWh an hour over them
    assert sorted((hour.start, hour.change) for hour in found) == [
        (_ON_THE_EDGE.astimezone(UTC), 11000.0),
        (_GAP_ENDS.astimezone(UTC), 30000.0),
    ]
    # and never more read at once than a window and the week either side
    assert spans
    assert max(spans) <= timedelta(days=10 + 14)


@pytest.mark.usefixtures("recorder_mock")
async def test_a_long_gap_s_row_within_the_ceiling_is_not_raised(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Given - the same, checked ten days at a time, but the gap's row recording
    # 20,000 kWh: less than 100 kWh an hour over its 217 hours
    _record_months(hass)
    get_instance(hass).async_adjust_statistics(
        METER, _GAP_ENDS.astimezone(UTC), -10000.0, "kWh"
    )
    entry = await _set_up(hass)
    monkeypatch.setattr(impossible_hours, "_WINDOW", timedelta(days=10))

    # When
    found = await impossible_hours.async_check(hass, entry)

    # Then - only the glitch: the gap's row is not judged as a single hour
    assert [hour.start for hour in found] == [_ON_THE_EDGE.astimezone(UTC)]


def test_the_energy_dashboard_costs_are_read_on_both_shapes() -> None:
    # Given - a cost the household chose on the source itself, and Home
    # Assistant's own cost and compensation sensors on the older flow lists
    on_source = {
        "energy_sources": [
            {"type": "grid", "stat_energy_from": METER, "stat_cost": COST}
        ]
    }
    flow_lists = {
        "energy_sources": [
            {
                "type": "grid",
                "flow_from": [{"stat_energy_from": METER}],
                "flow_to": [{"stat_energy_to": "sensor.grid_export"}],
            },
            {"type": "solar", "stat_energy_from": "sensor.solar"},
        ]
    }
    made = {
        METER: "sensor.grid_import_cost_2",
        "sensor.grid_export": "sensor.grid_export_compensation",
    }

    # When / Then - each money statistic, with the meter it prices
    assert dashboard_money(on_source, {}) == {COST: METER}
    assert dashboard_money(flow_lists, made) == {
        "sensor.grid_import_cost_2": METER,
        "sensor.grid_export_compensation": "sensor.grid_export",
    }


@pytest.mark.usefixtures("recorder_mock")
async def test_a_meter_only_the_energy_dashboard_uses_is_checked_too(
    hass: HomeAssistant,
) -> None:
    # Given - a solar meter in the Energy Dashboard that Home Energy Advisor
    # does not read, recording 11,041 kWh in an hour
    _record_fortnight(hass, None)
    _record_fortnight(hass, 11041.0, statistic_id="sensor.solar")
    entry = await _set_up(hass)
    await _energy_dashboard(
        hass, _PRICED_GRID, {"type": "solar", "stat_energy_from": "sensor.solar"}
    )

    # When
    await impossible_hours.async_check(hass, entry)

    # Then
    assert _issue(hass, _issue_id(statistic_id="sensor.solar")) is not None
    assert _issue(hass) is None


@pytest.mark.usefixtures("recorder_mock")
async def test_the_meter_and_its_cost_each_raise_a_repair_of_their_own(
    hass: HomeAssistant,
) -> None:
    # Given - the glitch priced into the Energy Dashboard's cost: 11,041 kWh at
    # the evening's 0.30 is 3,312.30 EUR, where 100 kWh at that week's dearest
    # price would be 30 EUR
    _record_fortnight(hass, 11041.0)
    _record_cost(hass, 11041.0)
    entry = await _set_up(hass)
    await _energy_dashboard(hass, _PRICED_GRID)

    # When
    await impossible_hours.async_check(hass, entry)

    # Then - two Repairs, one for each statistic, so each is answered on its own
    energy = _issue(hass)
    cost = _issue(hass, _cost_issue_id())
    assert energy is not None
    assert cost is not None
    assert cost.translation_key == "impossible_cost"
    assert cost.translation_placeholders == {
        "sensor": COST,
        "when": "2026-10-14 20:00",
        "recorded": "3312.30 EUR",
    }


COMPENSATION = "sensor.grid_export_compensation"


@pytest.mark.usefixtures("recorder_mock")
async def test_export_compensation_raises_a_repair_that_speaks_of_earnings(
    hass: HomeAssistant,
) -> None:
    # Given - a glitch on the export meter, priced into the Energy Dashboard's
    # compensation for it, as issue 70's household saw
    _record_fortnight(hass, None)
    _record_fortnight(hass, 11041.0, statistic_id="sensor.grid_export")
    _record_cost(hass, 11041.0, statistic_id=COMPENSATION)
    entry = await _set_up(hass)
    await _energy_dashboard(hass, {**_PRICED_GRID, "stat_compensation": COMPENSATION})

    # When
    await impossible_hours.async_check(hass, entry)

    # Then - a Repair of its own kind: what export earned, not what was paid
    # (HEA-329), and its cause told in those words
    issue_id = _issue_id("impossible_earning", COMPENSATION)
    earned = _issue(hass, issue_id)
    assert earned is not None
    assert earned.translation_key == "impossible_earning"
    assert _issue(hass, _issue_id("impossible_cost", COMPENSATION)) is None
    choice = await _choice(hass, issue_id)
    assert choice["description_placeholders"]["cause"] == (
        "This looks like the export meter's whole total being paid for again, as "
        "happens when its sensor briefly reads zero and then comes back."
    )


@pytest.mark.usefixtures("recorder_mock")
async def test_a_cost_is_suggested_from_the_meter_s_suggestion_at_the_hour_s_price(
    hass: HomeAssistant,
) -> None:
    # Given - the meter's hour still uncorrected
    _record_fortnight(hass, 11041.0)
    _record_cost(hass, 11041.0)
    entry = await _set_up(hass)
    await _energy_dashboard(hass, _PRICED_GRID)

    # When
    found = await impossible_hours.async_check(hass, entry)

    # Then - the meter's suggested evening at the price the glitch was charged
    cost = next(hour for hour in found if hour.statistic_id == COST)
    assert cost.suggestion is not None
    assert cost.suggestion.energy == round(median(EVENINGS), 3)
    assert cost.suggestion.price == pytest.approx(EVENING_PRICE)
    assert cost.suggestion.value == pytest.approx(
        round(median(EVENINGS), 3) * EVENING_PRICE, abs=1e-3
    )


@pytest.mark.usefixtures("recorder_mock")
async def test_correcting_the_meter_leaves_the_cost_s_repair_standing(
    hass: HomeAssistant,
) -> None:
    # Given - the household corrects the meter's hour to 0.6 kWh, and not the
    # cost
    _record_fortnight(hass, 11041.0)
    _record_cost(hass, 11041.0)
    entry = await _set_up(hass)
    await _energy_dashboard(hass, _PRICED_GRID)
    await impossible_hours.async_check(hass, entry)
    get_instance(hass).async_adjust_statistics(
        METER, FAULT.astimezone(UTC), 0.6 - 11041.0, "kWh"
    )
    await async_wait_recording_done(hass)

    # When - the next check
    found = await impossible_hours.async_check(hass, entry)

    # Then - the meter's Repair is gone, the cost's stands, now suggested at the
    # corrected kWh and the evening's usual price
    assert _issue(hass) is None
    assert _issue(hass, _cost_issue_id()) is not None
    (cost,) = found
    assert cost.suggestion is not None
    assert cost.suggestion.value == pytest.approx(0.6 * EVENING_PRICE, abs=1e-3)


@pytest.mark.usefixtures("recorder_mock")
async def test_each_repair_names_its_partner(hass: HomeAssistant) -> None:
    # Given
    _record_fortnight(hass, 11041.0)
    _record_cost(hass, 11041.0)
    entry = await _set_up(hass)
    await _energy_dashboard(hass, _PRICED_GRID)
    await impossible_hours.async_check(hass, entry)

    # When
    energy = await _open(hass)
    cost = await _open(hass, _cost_issue_id())

    # Then - each says the other may need correcting, and has its own Repair
    assert COST in energy["description_placeholders"]["partner"]
    assert METER in cost["description_placeholders"]["partner"]
    assert cost["description_placeholders"]["ceiling"] == "30.00 EUR"


@pytest.mark.usefixtures("recorder_mock")
async def test_correcting_the_cost_changes_the_cost_alone(
    hass: HomeAssistant,
) -> None:
    # Given
    _record_fortnight(hass, 11041.0)
    _record_cost(hass, 11041.0)
    entry = await _set_up(hass)
    await _energy_dashboard(hass, _PRICED_GRID)
    await impossible_hours.async_check(hass, entry)
    opened = await _open(hass, _cost_issue_id())
    confirm = await _answer(opened["flow_id"], {"value": 0.18}, hass)
    assert confirm["description_placeholders"]["value"] == "0.18 EUR"

    # When
    await _answer(confirm["flow_id"], {}, hass)
    await async_wait_recording_done(hass)

    # Then - the cost corrected in its own currency, the meter as it was
    assert _cost_now(hass) == pytest.approx(0.18)
    assert _hour_now(hass) == pytest.approx(11041.0)
    assert _issue(hass, _cost_issue_id()) is None
    assert _issue(hass) is not None


def _cost_now(hass: HomeAssistant) -> float:
    rows = statistics_during_period(
        hass, FAULT, FAULT + timedelta(hours=1), {COST}, "hour", None, {"change"}
    )
    change = rows[COST][0]["change"]
    assert change is not None
    return float(change)


# A row that ends a gap, judged across it (ADR-0046)


@pytest.mark.usefixtures("recorder_mock")
async def test_energy_recorded_late_across_a_gap_raises_nothing(
    hass: HomeAssistant,
) -> None:
    # Given - no rows for 75 hours, then 117.69 kWh in the first row back: about
    # 1.6 kWh an hour across the gap, as on the reference home in February 2025
    _record_fortnight(hass, 117.69, gap_hours=75)
    entry = await _set_up(hass)

    # When
    found = await impossible_hours.async_check(hass, entry)

    # Then - real energy, only recorded late, so not a fault
    assert found == []
    assert _issue(hass) is None


@pytest.mark.usefixtures("recorder_mock")
async def test_a_row_beyond_the_rate_across_its_gap_is_still_impossible(
    hass: HomeAssistant,
) -> None:
    # Given - 500 kWh in the first row after three hours with none: 125 kWh an
    # hour across the four hours it covers
    _record_fortnight(hass, 500.0, gap_hours=3)
    entry = await _set_up(hass)

    # When
    await impossible_hours.async_check(hass, entry)

    # Then
    assert _issue(hass) is not None


@pytest.mark.usefixtures("recorder_mock")
async def test_a_statistics_restart_is_named_and_suggested_as_nothing(
    hass: HomeAssistant,
) -> None:
    # Given - the running total restarted from zero after a week with no rows,
    # as on the reference home in November 2024
    _record_fortnight(hass, None, gap_hours=24 * 6, restarted=True)
    entry = await _set_up(hass)

    # When
    (found,) = await impossible_hours.async_check(hass, entry)

    # Then - a restart, not energy going backwards, and nothing recorded is
    # the honest value: the meter's reading across the gap is not trusted
    assert found.cause == impossible_hours.CAUSE_RESTARTED
    assert found.suggestion == impossible_hours.Suggestion(value=0.0)
    opened = await _open(hass)
    assert (
        opened["description_placeholders"]["suggestion"]
        == (LABELS["impossible_suggest_restarted"])
    )


# Leaving it as it is


@pytest.mark.usefixtures("recorder_mock")
async def test_a_repair_opens_on_a_choice_to_correct_or_leave_it(
    hass: HomeAssistant,
) -> None:
    # Given
    _record_fortnight(hass, 11041.0)
    entry = await _set_up(hass)
    await impossible_hours.async_check(hass, entry)

    # When
    choice = await _choice(hass)

    # Then - Home Assistant offers no Ignore on a Repair with a fix flow, so
    # leaving it is one of the Repair's own answers
    assert choice["type"] == "menu"
    assert choice["menu_options"] == ["correct", "leave"]
    assert choice["description_placeholders"]["recorded"] == "11041.00 kWh"


@pytest.mark.usefixtures("recorder_mock")
async def test_leaving_it_ignores_the_repair_and_changes_nothing(
    hass: HomeAssistant,
) -> None:
    # Given
    _record_fortnight(hass, 11041.0)
    entry = await _set_up(hass)
    await impossible_hours.async_check(hass, entry)
    choice = await _choice(hass)

    # When
    left = await _answer(choice["flow_id"], {"next_step_id": "leave"}, hass)
    await async_wait_recording_done(hass)

    # Then - ignored, as Ignore does, the hour as recorded, and still ignored
    # after the next check finds it again
    assert left["type"] == "abort"
    assert left["reason"] == "left_as_it_is"
    issue = _issue(hass)
    assert issue is not None
    assert issue.dismissed_version is not None
    assert _hour_now(hass) == pytest.approx(11041.0)
    await impossible_hours.async_check(hass, entry)
    still = _issue(hass)
    assert still is not None
    assert still.dismissed_version is not None


# Correcting it


@pytest.mark.usefixtures("recorder_mock")
async def test_the_repair_offers_the_suggestion_and_says_why(
    hass: HomeAssistant,
) -> None:
    # Given
    _record_fortnight(hass, 11041.0)
    entry = await _set_up(hass)
    await impossible_hours.async_check(hass, entry)

    # When
    opened = await _open(hass)

    # Then - the suggested value filled in, and what it came from in words
    assert opened["step_id"] == "correct"
    placeholders = opened["description_placeholders"]
    assert placeholders["sensor"] == METER
    assert placeholders["recorded"] == "11041.00 kWh"
    assert "0.20 kWh to 1.40 kWh" in placeholders["suggestion"]
    field = opened["data_schema"].schema
    (value,) = list(field)
    assert value.description == {"suggested_value": pytest.approx(median(EVENINGS))}


@pytest.mark.usefixtures("recorder_mock")
async def test_nothing_is_written_until_the_change_is_confirmed(
    hass: HomeAssistant,
) -> None:
    # Given
    _record_fortnight(hass, 11041.0)
    entry = await _set_up(hass)
    await impossible_hours.async_check(hass, entry)
    opened = await _open(hass)

    # When - a value given, but not yet confirmed
    confirm = await _answer(opened["flow_id"], {"value": 0.6}, hass)
    await async_wait_recording_done(hass)

    # Then - the confirmation says exactly what will change, and the hour is
    # as it was
    assert confirm["step_id"] == "confirm"
    assert confirm["description_placeholders"] == {
        "sensor": METER,
        "when": "2026-10-14 20:00",
        "recorded": "11041.00 kWh",
        "value": "0.60 kWh",
        "difference": "-11040.40 kWh",
    }
    assert _hour_now(hass) == pytest.approx(11041.0)
    assert _issue(hass) is not None


@pytest.mark.usefixtures("recorder_mock")
async def test_confirming_corrects_the_hour_and_says_how_to_undo_it(
    hass: HomeAssistant, caplog: pytest.LogCaptureFixture
) -> None:
    # Given
    _record_fortnight(hass, 11041.0)
    entry = await _set_up(hass)
    await impossible_hours.async_check(hass, entry)
    opened = await _open(hass)
    confirm = await _answer(opened["flow_id"], {"value": 0.6}, hass)

    # When
    with caplog.at_level(logging.WARNING):
        done = await _answer(confirm["flow_id"], {}, hass)
    await async_wait_recording_done(hass)

    # Then - that hour corrected, the hours after it untouched, the Repair gone,
    # and the change written down with the value to set back
    assert done["type"] == "create_entry"
    assert _hour_now(hass) == pytest.approx(0.6)
    assert _hour_now(hass, at=FAULT + timedelta(hours=1)) == pytest.approx(
        ORDINARY_HOUR
    )
    assert _issue(hass) is None
    assert "set the same hour back to 11041.00 kWh" in caplog.text


@pytest.mark.usefixtures("recorder_mock")
async def test_a_correction_found_in_five_minutes_is_made_there(
    hass: HomeAssistant,
) -> None:
    # Given - the jump in the five minutes from 20:35
    windows = dict.fromkeys(range(0, 60, 5), 0.04) | {35: 11040.6}
    _record_fortnight(hass, sum(windows.values()))
    _record_five_minutes(hass, windows)
    entry = await _set_up(hass)
    await impossible_hours.async_check(hass, entry)
    opened = await _open(hass)
    confirm = await _answer(opened["flow_id"], {"value": 0.48}, hass)

    # When
    await _answer(confirm["flow_id"], {}, hass)
    await async_wait_recording_done(hass)

    # Then - the hour and the five minutes that carried the jump, both
    assert _hour_now(hass) == pytest.approx(0.48)
    assert _hour_now(
        hass, "5minute", at=FAULT + timedelta(minutes=35)
    ) == pytest.approx(0.04)
    assert _hour_now(hass, "5minute", at=FAULT + timedelta(minutes=30)) == (
        pytest.approx(0.04)
    )
