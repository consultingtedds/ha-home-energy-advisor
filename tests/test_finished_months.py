"""Finished months are kept between payback's loads, and only while they hold (HEA-353).

Working out a month's saving prices its every hour, and payback goes back to
the first cost, so a home with years of history waited on months that had not
changed. Each finished month is worked out once. It is worked out again when
anything its saving was worked out from is no longer as it was, and a payback
given from kept months is the payback given without them.
"""

from __future__ import annotations

import asyncio
from dataclasses import replace
from datetime import UTC, date, datetime, timedelta
from types import MappingProxyType
from typing import TYPE_CHECKING, Any

import pytest
from homeassistant.components.energy.data import async_get_manager
from homeassistant.components.recorder.models import (
    StatisticData,
    StatisticMeanType,
    StatisticMetaData,
)
from homeassistant.components.recorder.statistics import (
    async_import_statistics,
    statistics_during_period,
)
from homeassistant.config_entries import ConfigSubentry
from homeassistant.const import CONF_NAME
from homeassistant.core import ServiceCall, ServiceResponse, SupportsResponse
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.recorder import get_instance
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_fire_time_changed
from pytest_homeassistant_custom_component.components.recorder.common import (
    async_wait_recording_done,
)
from tests.known_homes import (
    KNOWN_HOMES,
    SPANISH_TIME_OF_USE,
    KnownHome,
    entry_of,
    record,
)

from custom_components.home_energy_advisor import finished_months, reset
from custom_components.home_energy_advisor import payback as payback_module
from custom_components.home_energy_advisor.clear_period import (
    async_clear_period,
    whole_hours,
)
from custom_components.home_energy_advisor.const import (
    CONF_COST_AMOUNT,
    CONF_COST_DAY,
    CONF_COST_KIND,
    CONF_ENERGY_ENTITY,
    CONF_GENERATION_ENTITY,
    CONF_HOUSE_CONSUMPTION_ENTITY,
    CONF_PLAN_DAILY_CHARGE,
    CONF_PLAN_WITHOUT_INSTALLATION,
    COST_KIND_COST,
    DOMAIN,
    SUBENTRY_TYPE_DEVICE,
    SUBENTRY_TYPE_INSTALLATION_COST,
)
from custom_components.home_energy_advisor.history_carry import async_carry
from custom_components.home_energy_advisor.payback import async_payback
from custom_components.home_energy_advisor.plan_comparison import async_compare_plans

if TYPE_CHECKING:
    from collections.abc import Mapping

    from homeassistant.core import HomeAssistant
    from pytest_homeassistant_custom_component.common import MockConfigEntry

pytestmark = pytest.mark.usefixtures("recorder_mock")

_IMPORT = "sensor.grid_import"
_EXPORT = "sensor.grid_export"
_PRICE = "sensor.time_of_use_price"

_OCTOBER = date(2026, 10, 14)
_NOVEMBER = date(2026, 11, 1)
_DECEMBER = date(2026, 12, 1)
# Both months with anything recorded are over, and the third is under way.
_TODAY = date(2026, 12, 20)


def _with_panels(home: KnownHome) -> KnownHome:
    """The home with panels, where what the house used is what it imported."""
    return replace(
        home,
        house={
            **home.house,
            CONF_GENERATION_ENTITY: ["sensor.generation"],
            CONF_HOUSE_CONSUMPTION_ENTITY: _IMPORT,
        },
    )


_INSTALLED = _with_panels(SPANISH_TIME_OF_USE)


async def _home(
    hass: HomeAssistant, home: KnownHome = _INSTALLED, bought: date = _OCTOBER
) -> MockConfigEntry:
    """Panels bought, and a day recorded in October and another in November.

    Measured against the flat offer where the home has one: against the current
    plan, what was imported costs the same on both sides, and a change to it
    would not show.
    """
    await record(hass, home)
    _record_november(hass, home)
    await async_wait_recording_done(hass)
    entry = entry_of(home)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    if flat := entry.subentries.get("flat_offer"):
        hass.config_entries.async_update_subentry(
            entry, flat, data={**flat.data, CONF_PLAN_WITHOUT_INSTALLATION: True}
        )
    _add(hass, entry, SUBENTRY_TYPE_INSTALLATION_COST, _panels(bought))
    await hass.async_block_till_done()
    return entry


def _panels(bought: date) -> dict[str, Any]:
    return {
        CONF_NAME: "Panels",
        CONF_COST_KIND: COST_KIND_COST,
        CONF_COST_DAY: bought.isoformat(),
        CONF_COST_AMOUNT: 5400.0,
    }


def _add(
    hass: HomeAssistant, entry: MockConfigEntry, kind: str, data: dict[str, Any]
) -> None:
    hass.config_entries.async_add_subentry(
        entry,
        ConfigSubentry(
            data=MappingProxyType(data),
            subentry_type=kind,
            title=data[CONF_NAME],
            unique_id=None,
        ),
    )


def _record_november(hass: HomeAssistant, home: KnownHome) -> None:
    """The home's recorded day again on 18 November, its totals carrying on."""
    day = home.day.replace(month=11, day=18)
    for statistic_id, hours in ((_IMPORT, home.imported), (_EXPORT, home.exported)):
        if hours:
            _write_meter(hass, statistic_id, day, sum(hours.values()), hours)
    unit = f"{home.currency}/kWh"
    for entity, hours in home.prices.items():
        _write_prices(hass, entity, day, hours, unit)


def _write_meter(
    hass: HomeAssistant,
    statistic_id: str,
    day: datetime,
    before: float,
    hours: Mapping[int, float],
) -> None:
    rows = []
    total = before
    for hour in range(24):
        total += hours.get(hour, 0.0)
        start = (day + timedelta(hours=hour)).astimezone(UTC)
        rows.append(StatisticData(start=start, state=total, sum=total))
    metadata = StatisticMetaData(
        has_sum=True,
        mean_type=StatisticMeanType.NONE,
        name=None,
        source="recorder",
        statistic_id=statistic_id,
        unit_class="energy",
        unit_of_measurement="kWh",
    )
    async_import_statistics(hass, metadata, rows)


def _write_an_earlier_day(hass: HomeAssistant, day: datetime) -> None:
    """2.5 kWh imported at noon on a day before the rest, lifting what follows."""
    _write_meter(hass, _IMPORT, day, 0.0, {12: 2.5})
    get_instance(hass).async_adjust_statistics(
        _IMPORT, day + timedelta(days=1), 2.5, "kWh"
    )


def _write_prices(
    hass: HomeAssistant,
    statistic_id: str,
    day: datetime,
    hours: Mapping[int, float],
    unit: str,
) -> None:
    metadata = StatisticMetaData(
        has_sum=False,
        mean_type=StatisticMeanType.ARITHMETIC,
        name=None,
        source="recorder",
        statistic_id=statistic_id,
        unit_class=None,
        unit_of_measurement=unit,
    )
    rows = [
        StatisticData(
            start=(day + timedelta(hours=hour)).astimezone(UTC),
            mean=price,
            min=price,
            max=price,
        )
        for hour, price in hours.items()
    ]
    async_import_statistics(hass, metadata, rows)


@pytest.fixture
def worked_out(monkeypatch: pytest.MonkeyPatch) -> list[date]:
    """The first day of each month worked out, in order."""
    asked: list[date] = []

    async def compared(*args: Any) -> dict[str, Any]:  # noqa: ANN401 - passed through
        asked.append(args[2].date())
        return await async_compare_plans(*args)

    monkeypatch.setattr(payback_module, "async_compare_plans", compared)
    return asked


async def _without_keeping(
    hass: HomeAssistant, entry: MockConfigEntry, today: date = _TODAY
) -> dict[str, Any]:
    """Payback with every month worked out afresh."""
    finished_months.async_forget(hass)
    return await async_payback(hass, entry, today)


# What is kept


async def test_a_finished_month_is_worked_out_once(
    hass: HomeAssistant, worked_out: list[date]
) -> None:
    # Given payback loaded once
    entry = await _home(hass)
    first = await async_payback(hass, entry, _TODAY)
    assert worked_out == [_OCTOBER, _NOVEMBER, _DECEMBER]
    assert first["saved"] > 0
    worked_out.clear()

    # When it is loaded again
    second = await async_payback(hass, entry, _TODAY)

    # Then only the month under way is worked out, and the answer is the same
    assert worked_out == [_DECEMBER]
    assert second == first


@pytest.mark.parametrize("home", KNOWN_HOMES, ids=lambda home: home.name)
async def test_kept_months_give_the_payback_worked_out_afresh(
    hass: HomeAssistant, home: KnownHome
) -> None:
    # Given each known home with panels, its months kept
    entry = await _home(hass, _with_panels(home))
    await async_payback(hass, entry, _TODAY)

    # When
    kept = await async_payback(hass, entry, _TODAY)

    # Then every figure is the one worked out with nothing kept
    assert kept == await _without_keeping(hass, entry)


async def test_a_month_just_over_is_not_kept_yet(
    hass: HomeAssistant, worked_out: list[date]
) -> None:
    # Given the first of December, when November's last hours may still be written
    entry = await _home(hass)
    await async_payback(hass, entry, _DECEMBER)
    worked_out.clear()

    # When
    await async_payback(hass, entry, _DECEMBER)

    # Then November is worked out again, and October is not
    assert worked_out == [_NOVEMBER, _DECEMBER]


async def test_a_month_with_five_minute_statistics_is_not_kept(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Given November still priced from 5-minute statistics, which its figure
    # moves without once the recorder drops them
    entry = await _home(hass)
    asked: list[date] = []

    async def compared(*args: Any) -> dict[str, Any]:  # noqa: ANN401 - passed through
        asked.append(args[2].date())
        result = await async_compare_plans(*args)
        if args[2].date() == _NOVEMBER:
            return {**result, "five_minute_from": "2026-11-18T00:00:00+01:00"}
        return result

    monkeypatch.setattr(payback_module, "async_compare_plans", compared)
    await async_payback(hass, entry, _TODAY)
    asked.clear()

    # When
    await async_payback(hass, entry, _TODAY)

    # Then
    assert asked == [_NOVEMBER, _DECEMBER]


async def test_a_month_with_no_answer_is_asked_for_again(
    hass: HomeAssistant, worked_out: list[date]
) -> None:
    # Given panels bought in September, which has nothing recorded
    bought = date(2026, 9, 10)
    entry = await _home(hass, bought=bought)
    first = await async_payback(hass, entry, _TODAY)
    assert first["unpriced"][0]["why"] == "no_data"
    worked_out.clear()

    # When a day's readings are imported for September
    september = _INSTALLED.day.replace(month=9, day=16)
    _write_an_earlier_day(hass, september)
    _write_prices(hass, _PRICE, september, _INSTALLED.prices[_PRICE], "EUR/kWh")
    await async_wait_recording_done(hass)
    second = await async_payback(hass, entry, _TODAY)

    # Then September has its answer
    assert worked_out[0] == bought
    assert [month["first_day"] for month in second["unpriced"]] == ["2026-12-01"]


async def test_adding_a_device_or_a_cost_keeps_the_months(
    hass: HomeAssistant, worked_out: list[date]
) -> None:
    # Given the months kept
    entry = await _home(hass)
    await async_payback(hass, entry, _TODAY)
    worked_out.clear()

    # When a battery's cost is entered, and a device, which reloads the integration
    _add(
        hass,
        entry,
        SUBENTRY_TYPE_INSTALLATION_COST,
        {**_panels(_NOVEMBER), CONF_NAME: "Battery"},
    )
    _add(
        hass,
        entry,
        SUBENTRY_TYPE_DEVICE,
        {
            CONF_NAME: "Coarse Step Aircon",
            CONF_ENERGY_ENTITY: "sensor.coarse_step_energy",
        },
    )
    await hass.async_block_till_done()
    result = await async_payback(hass, entry, _TODAY)

    # Then neither changes what a month saved
    assert worked_out == [_DECEMBER]
    assert result["spent"] == pytest.approx(10800.0)


# What is worked out again


async def test_a_corrected_reading_shows_at_the_next_load(hass: HomeAssistant) -> None:
    # Given the months kept
    entry = await _home(hass)
    before = await async_payback(hass, entry, _TODAY)

    # When an hour in October is corrected in Developer Tools, 3 kWh higher
    get_instance(hass).async_adjust_statistics(
        _IMPORT, _INSTALLED.day + timedelta(hours=12), 3.0, "kWh"
    )
    await async_wait_recording_done(hass)
    after = await async_payback(hass, entry, _TODAY)

    # Then payback is what it would be with nothing kept, and has moved
    assert after == await _without_keeping(hass, entry)
    assert after["saved"] != before["saved"]


async def test_changing_a_plan_works_every_month_out_again(
    hass: HomeAssistant, worked_out: list[date]
) -> None:
    # Given the months kept
    entry = await _home(hass)
    await async_payback(hass, entry, _TODAY)
    worked_out.clear()

    # When the current plan's daily charge is changed
    plan = entry.subentries["current"]
    hass.config_entries.async_update_subentry(
        entry, plan, data={**plan.data, CONF_PLAN_DAILY_CHARGE: 1.9}
    )
    await hass.async_block_till_done()
    await async_payback(hass, entry, _TODAY)

    # Then
    assert worked_out == [_OCTOBER, _NOVEMBER, _DECEMBER]


async def test_changing_the_export_price_in_the_energy_dashboard_does_too(
    hass: HomeAssistant,
) -> None:
    # Given the months kept, export credited at the price sensor
    entry = await _home(hass)
    before = await async_payback(hass, entry, _TODAY)

    # When the Energy Dashboard is given a fixed export price instead
    manager = await async_get_manager(hass)
    update: Any = {
        "energy_sources": [
            {
                "type": "grid",
                "stat_energy_from": _IMPORT,
                "stat_energy_to": _EXPORT,
                "entity_energy_price_export": None,
                "number_energy_price_export": 0.09,
            }
        ]
    }
    await manager.async_update(update)
    await hass.async_block_till_done()
    after = await async_payback(hass, entry, _TODAY)

    # Then
    assert after == await _without_keeping(hass, entry)
    assert after["saved"] != before["saved"]


async def test_a_price_sensor_s_unit_is_part_of_what_a_month_was_priced_at(
    hass: HomeAssistant,
) -> None:
    # Given the months kept while the price sensor had not said its unit, as it
    # has not while Home Assistant starts
    entry = await _home(hass)
    before = await async_payback(hass, entry, _TODAY)

    # When it reads per MWh
    hass.states.async_set(_PRICE, "98", {"unit_of_measurement": "EUR/MWh"})
    after = await async_payback(hass, entry, _TODAY)

    # Then
    assert after == await _without_keeping(hass, entry)
    assert after["saved"] != before["saved"]


async def test_a_calendar_that_starts_to_answer_works_them_out_again(
    hass: HomeAssistant, worked_out: list[date]
) -> None:
    # Given the months kept while the holidays' calendar could not answer, as
    # it cannot while it loads: their days were priced as ordinary weekdays
    entry = await _home(hass)
    _calendar(hass, answers=False)
    await async_payback(hass, entry, _TODAY)
    worked_out.clear()

    # When it answers
    _calendar(hass, answers=True)
    await async_payback(hass, entry, _TODAY)

    # Then
    assert worked_out == [_OCTOBER, _NOVEMBER, _DECEMBER]


def _calendar(hass: HomeAssistant, *, answers: bool) -> None:
    async def get_events(call: ServiceCall) -> ServiceResponse:
        if not answers:
            message = "Calendar is not loaded"
            raise HomeAssistantError(message)
        return {call.data["entity_id"]: {"events": []}}

    hass.services.async_register(
        "calendar", "get_events", get_events, supports_response=SupportsResponse.ONLY
    )


async def test_price_history_carried_in_shows_at_the_next_load(
    hass: HomeAssistant,
) -> None:
    # Given the day before the price sensor began, used at a dearer price that
    # only an old sensor recorded, and the months kept
    day_before = _INSTALLED.day - timedelta(days=1)
    entry = await _home(hass, bought=date(2026, 10, 1))
    _write_an_earlier_day(hass, day_before)
    _write_prices(
        hass, "sensor.old_price", day_before, dict.fromkeys(range(24), 0.5), "EUR/kWh"
    )
    await async_wait_recording_done(hass)
    before = await async_payback(hass, entry, _TODAY)

    # When it is carried in behind the sensor, which changes no meter's total
    await async_carry(
        hass, entry, {"import_price": "sensor.old_price"}, {"import_price": _PRICE}
    )
    after = await async_payback(hass, entry, _TODAY)

    # Then October is priced at it
    assert after == await _without_keeping(hass, entry)
    assert after["saved"] < before["saved"]


@pytest.mark.parametrize("action", ["clear", "reset"])
async def test_clearing_statistics_works_every_month_out_again(
    hass: HomeAssistant, worked_out: list[date], action: str
) -> None:
    # Given the months kept
    entry = await _home(hass)
    await async_payback(hass, entry, _TODAY)
    worked_out.clear()

    # When the integration clears statistics of its own
    if action == "clear":
        day = _INSTALLED.day
        await async_clear_period(hass, entry, whole_hours(day, day + timedelta(days=1)))
    else:
        await reset.async_reset_totals(hass, entry)
    await async_payback(hass, entry, _TODAY)

    # Then
    assert worked_out == [_OCTOBER, _NOVEMBER, _DECEMBER]


async def test_a_month_worked_out_while_statistics_change_is_not_kept(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Given history carried in while October is being worked out
    entry = await _home(hass)
    asked: list[date] = []

    async def compared(*args: Any) -> dict[str, Any]:  # noqa: ANN401 - passed through
        result = await async_compare_plans(*args)
        if not asked:
            finished_months.async_forget(hass)
        asked.append(args[2].date())
        return result

    monkeypatch.setattr(payback_module, "async_compare_plans", compared)
    await async_payback(hass, entry, _TODAY)
    asked[:] = [_TODAY]

    # When
    await async_payback(hass, entry, _TODAY)

    # Then what was read before the change is not trusted
    assert asked[1:] == [_OCTOBER, _NOVEMBER, _DECEMBER]


# How it is read, and when


async def test_years_of_totals_are_never_read_in_one_go(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Given panels bought nearly four years ago
    entry = await _home(hass, bought=date(2023, 1, 5))
    spans: list[timedelta] = []

    def read(*args: Any) -> Any:  # noqa: ANN401 - passed through
        spans.append(args[2] - args[1])
        return statistics_during_period(*args)

    monkeypatch.setattr(finished_months, "statistics_during_period", read)

    # When
    await async_payback(hass, entry, _TODAY)

    # Then 47 finished months' 48 opens and closes are read a day each, and the
    # month before where the meters were silent, never the years (HEA-310)
    days = [span for span in spans if span <= timedelta(hours=25)]
    assert len(days) == 48
    assert max(spans) <= timedelta(days=30, hours=1)


async def test_two_loads_at_once_work_each_month_out_once(
    hass: HomeAssistant, worked_out: list[date]
) -> None:
    # Given
    entry = await _home(hass)

    # When two dashboards ask together
    one, other = await asyncio.gather(
        async_payback(hass, entry, _TODAY), async_payback(hass, entry, _TODAY)
    )

    # Then the second uses what the first worked out
    assert worked_out == [_OCTOBER, _NOVEMBER, _DECEMBER, _DECEMBER]
    assert one == other


async def test_the_months_are_worked_out_soon_after_a_start(
    hass: HomeAssistant, worked_out: list[date]
) -> None:
    # Given a home with panels, started again
    entry = await _home(hass)
    await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert worked_out == []

    # When a few minutes pass with nobody looking
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(minutes=4))
    await hass.async_block_till_done(wait_background_tasks=True)
    assert worked_out[:2] == [_OCTOBER, _NOVEMBER]
    worked_out.clear()

    # Then the first load finds them kept
    await async_payback(hass, entry, dt_util.now().date())
    assert _OCTOBER not in worked_out


async def test_a_home_with_no_costs_works_nothing_out(
    hass: HomeAssistant, worked_out: list[date]
) -> None:
    # Given a home with no installation cost entered
    await record(hass, _INSTALLED)
    await async_wait_recording_done(hass)
    entry = entry_of(_INSTALLED)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    # When
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(minutes=4))
    await hass.async_block_till_done(wait_background_tasks=True)

    # Then
    assert worked_out == []


async def test_removing_the_integration_removes_what_it_kept(
    hass: HomeAssistant,
) -> None:
    # Given the months kept
    entry = await _home(hass)
    await async_payback(hass, entry, _TODAY)
    assert entry.entry_id in hass.data[f"{DOMAIN}_finished_months"]

    # When
    await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()

    # Then
    assert entry.entry_id not in hass.data[f"{DOMAIN}_finished_months"]
