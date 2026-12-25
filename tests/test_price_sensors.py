"""The price sensors the current plan provides, where the household asks (ADR-0048).

The household ticks "Provide my price sensors" on its current plan, and points
its Energy Dashboard and grid meters at them once. They follow the plan of the
period in force today: its bands by the clock, its holidays from its calendar, a
market plan's market, and the next period from the start of its day, so their
recorded statistics keep every price as it was charged.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import TYPE_CHECKING, Any
from zoneinfo import ZoneInfo

import pytest
from homeassistant.components.recorder import history
from homeassistant.config_entries import ConfigSubentryData, ConfigSubentryDataWithId
from homeassistant.const import CONF_NAME, STATE_UNAVAILABLE
from homeassistant.core import ServiceCall, ServiceResponse, State, SupportsResponse
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.recorder import get_instance
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry,
    async_fire_time_changed,
    mock_restore_cache,
    mock_restore_cache_with_extra_data,
)
from pytest_homeassistant_custom_component.components.recorder.common import (
    async_wait_recording_done,
)

from custom_components.home_energy_advisor.const import (
    CONF_BAND_DAYS,
    CONF_BAND_END,
    CONF_BAND_EXPORT_PRICE,
    CONF_BAND_IMPORT_PRICE,
    CONF_BAND_START,
    CONF_BANDS,
    CONF_CURRENCY,
    CONF_FIXED_PRICE,
    CONF_GRID_EXPORT_ENTITY,
    CONF_GRID_IMPORT_ENTITY,
    CONF_PERIOD_FROM,
    CONF_PERIOD_PLAN,
    CONF_PLAN_DAILY_CHARGE,
    CONF_PLAN_EXPORT_ALLOWANCE,
    CONF_PLAN_EXPORT_CAP,
    CONF_PLAN_EXPORT_PRICE,
    CONF_PLAN_EXPORT_PRICE_AFTER,
    CONF_PLAN_FOLLOWS,
    CONF_PLAN_HOLIDAYS,
    CONF_PLAN_IMPORT_PRICE_ADD,
    CONF_PLAN_IMPORT_PRICE_ENTITY,
    CONF_PLAN_PERIODS,
    CONF_PLAN_PROVIDES_PRICES,
    DOMAIN,
    SUBENTRY_TYPE_GRID,
    SUBENTRY_TYPE_PLAN,
)

if TYPE_CHECKING:
    from freezegun.api import FrozenDateTimeFactory
    from homeassistant.core import HomeAssistant

MADRID = ZoneInfo("Europe/Madrid")
# Thursday 19 November 2026, mid-morning.
THURSDAY_MORNING = datetime(2026, 11, 19, 10, tzinfo=MADRID)

_THREE_PERIODS = {
    CONF_NAME: "Three periods",
    CONF_PLAN_DAILY_CHARGE: 1.47,
    CONF_PLAN_EXPORT_PRICE: 0.04,
    CONF_PLAN_HOLIDAYS: "calendar.public_holidays",
    CONF_BANDS: [
        {
            CONF_BAND_DAYS: "weekdays",
            CONF_BAND_START: 8,
            CONF_BAND_END: 22,
            CONF_BAND_IMPORT_PRICE: 0.245,
            CONF_BAND_EXPORT_PRICE: 0.08,
        },
        {
            CONF_BAND_DAYS: "weekdays",
            CONF_BAND_START: 22,
            CONF_BAND_END: 8,
            CONF_BAND_IMPORT_PRICE: 0.098,
        },
        {
            CONF_BAND_DAYS: "rest_days",
            CONF_BAND_START: 0,
            CONF_BAND_END: 24,
            CONF_BAND_IMPORT_PRICE: 0.098,
        },
    ],
}
_FLAT = {
    CONF_NAME: "Flat",
    CONF_PLAN_DAILY_CHARGE: 0.9,
    CONF_PLAN_EXPORT_PRICE: 0.05,
    CONF_BANDS: [
        {
            CONF_BAND_DAYS: "every_day",
            CONF_BAND_START: 0,
            CONF_BAND_END: 24,
            CONF_BAND_IMPORT_PRICE: 0.18,
        }
    ],
}
_MARKET = {
    CONF_NAME: "Market tracker",
    CONF_PLAN_DAILY_CHARGE: 0.25,
    CONF_PLAN_EXPORT_PRICE: 0.04,
    CONF_PLAN_IMPORT_PRICE_ENTITY: "sensor.market_price",
    CONF_PLAN_IMPORT_PRICE_ADD: 0.03,
}
_CAPPED = {
    **_FLAT,
    CONF_NAME: "Capped export",
    CONF_PLAN_EXPORT_ALLOWANCE: 8,
    CONF_PLAN_EXPORT_PRICE_AFTER: 0.01,
}


def _house(
    *periods: tuple[str, str | None],
    plans: dict[str, dict[str, Any]],
    provides: bool = True,
) -> MockConfigEntry:
    """Typed plans by subentry id, and the current plan's periods on them."""
    current: dict[str, Any] = {
        CONF_NAME: "Your current plan",
        CONF_PLAN_FOLLOWS: True,
        CONF_PLAN_DAILY_CHARGE: 1.0,
        CONF_PLAN_PERIODS: [
            {CONF_PERIOD_PLAN: plan} | ({CONF_PERIOD_FROM: day} if day else {})
            for plan, day in periods
        ],
        **({CONF_PLAN_PROVIDES_PRICES: True} if provides else {}),
    }
    subentries: list[ConfigSubentryData] = [
        ConfigSubentryDataWithId(
            subentry_id=plan_id,
            subentry_type=SUBENTRY_TYPE_PLAN,
            title=plan[CONF_NAME],
            data=plan,
            unique_id=None,
        )
        for plan_id, plan in plans.items()
    ]
    subentries.append(
        ConfigSubentryDataWithId(
            subentry_id="current",
            subentry_type=SUBENTRY_TYPE_PLAN,
            title=current[CONF_NAME],
            data=current,
            unique_id=None,
        )
    )
    return MockConfigEntry(
        domain=DOMAIN,
        version=8,
        data={CONF_CURRENCY: "EUR"},
        subentries_data=subentries,
    )


async def _set_up(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, entry: MockConfigEntry
) -> None:
    await hass.config.async_set_time_zone("Europe/Madrid")
    freezer.move_to(THURSDAY_MORNING)
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def _at(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, moment: datetime
) -> None:
    freezer.move_to(moment)
    async_fire_time_changed(hass, moment)
    await hass.async_block_till_done()


def _entity(hass: HomeAssistant, entry: MockConfigEntry, key: str) -> str | None:
    return er.async_get(hass).async_get_entity_id(
        "sensor", DOMAIN, f"{entry.entry_id}_current_plan_{key}"
    )


def _price(hass: HomeAssistant, entry: MockConfigEntry, key: str) -> str:
    entity_id = _entity(hass, entry, key)
    assert entity_id is not None
    state = hass.states.get(entity_id)
    assert state is not None
    return state.state


def _calendar(hass: HomeAssistant, holidays: list[date]) -> None:
    """A calendar answering `calendar.get_events` with these all-day holidays."""

    async def get_events(call: ServiceCall) -> ServiceResponse:
        asked = call.data["entity_id"]
        entity_ids = [asked] if isinstance(asked, str) else asked
        return {
            entity_id: {
                "events": [
                    {
                        "start": day.isoformat(),
                        "end": (day + timedelta(days=1)).isoformat(),
                        "summary": "Public holiday",
                    }
                    for day in holidays
                ]
            }
            for entity_id in entity_ids
        }

    hass.services.async_register(
        "calendar", "get_events", get_events, supports_response=SupportsResponse.ONLY
    )


async def test_periods_alone_add_no_price_sensors(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - the plans been on, as every upgraded household has, not ticked
    entry = _house(("three", None), plans={"three": _THREE_PERIODS}, provides=False)

    # When
    await _set_up(hass, freezer, entry)

    # Then - the household has its own price sensors, and nothing is added
    assert _entity(hass, entry, "import_price") is None
    assert _entity(hass, entry, "export_price") is None


async def test_the_import_price_follows_the_plan_s_bands_through_the_day(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - on Three periods, no holiday today
    _calendar(hass, [])
    entry = _house(("three", None), plans={"three": _THREE_PERIODS})
    await _set_up(hass, freezer, entry)

    # Then - the weekday peak now
    assert float(_price(hass, entry, "import_price")) == pytest.approx(0.245)

    # When - the band ends at 22:00
    await _at(hass, freezer, datetime(2026, 11, 19, 22, tzinfo=MADRID))

    # Then
    assert float(_price(hass, entry, "import_price")) == pytest.approx(0.098)


async def test_the_export_price_is_the_band_s_own_or_else_the_plan_s(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given
    _calendar(hass, [])
    entry = _house(("three", None), plans={"three": _THREE_PERIODS})
    await _set_up(hass, freezer, entry)

    # Then - the peak pays its own
    assert float(_price(hass, entry, "export_price")) == pytest.approx(0.08)

    # When - overnight, which pays the plan's
    await _at(hass, freezer, datetime(2026, 11, 19, 23, tzinfo=MADRID))

    # Then
    assert float(_price(hass, entry, "export_price")) == pytest.approx(0.04)


async def test_the_next_period_changes_the_prices_at_midnight_and_not_before(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - switching from Three periods to Flat on Friday the 20th
    _calendar(hass, [])
    entry = _house(
        ("three", None),
        ("flat", "2026-11-20"),
        plans={"three": _THREE_PERIODS, "flat": _FLAT},
    )
    await _set_up(hass, freezer, entry)

    # When - the last minute of the old plan
    await _at(hass, freezer, datetime(2026, 11, 19, 23, 59, tzinfo=MADRID))

    # Then - still Three periods' night price
    assert float(_price(hass, entry, "import_price")) == pytest.approx(0.098)

    # When - midnight
    await _at(hass, freezer, datetime(2026, 11, 20, 0, 0, 1, tzinfo=MADRID))

    # Then - Flat's, and its export price
    assert float(_price(hass, entry, "import_price")) == pytest.approx(0.18)
    assert float(_price(hass, entry, "export_price")) == pytest.approx(0.05)


async def test_a_public_holiday_is_priced_as_the_plan_prices_holidays(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - today, a Thursday, is a public holiday in the plan's calendar
    _calendar(hass, [date(2026, 11, 19)])
    entry = _house(("three", None), plans={"three": _THREE_PERIODS})

    # When
    await _set_up(hass, freezer, entry)

    # Then - the weekend and holiday price, not the weekday peak
    assert float(_price(hass, entry, "import_price")) == pytest.approx(0.098)


async def test_a_market_plan_s_import_price_follows_its_market(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - the market at 0.10, the plan adding 0.03
    hass.states.async_set(
        "sensor.market_price", "0.10", {"unit_of_measurement": "EUR/kWh"}
    )
    entry = _house(("market", None), plans={"market": _MARKET})
    await _set_up(hass, freezer, entry)

    # Then
    assert float(_price(hass, entry, "import_price")) == pytest.approx(0.13)

    # When - the market moves
    hass.states.async_set(
        "sensor.market_price", "0.20", {"unit_of_measurement": "EUR/kWh"}
    )
    await hass.async_block_till_done()

    # Then
    assert float(_price(hass, entry, "import_price")) == pytest.approx(0.23)

    # When - the market goes unavailable
    hass.states.async_set("sensor.market_price", STATE_UNAVAILABLE)
    await hass.async_block_till_done()

    # Then - the last price kept, as a missing price keeps the last; a zero
    # would have been taken as a real price
    assert float(_price(hass, entry, "import_price")) == pytest.approx(0.23)


async def test_before_the_first_period_the_prices_are_unavailable(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - switching to Flat from next week, nothing before it
    entry = _house(("flat", "2026-11-26"), plans={"flat": _FLAT})

    # When
    await _set_up(hass, freezer, entry)

    # Then - no plan feeds them yet
    assert _price(hass, entry, "import_price") == STATE_UNAVAILABLE


async def test_a_plan_with_an_allowance_feeds_no_price(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - on a plan whose export price depends on how much was exported
    entry = _house(("capped", None), plans={"capped": _CAPPED})

    # When
    await _set_up(hass, freezer, entry)

    # Then - no hour's price can say it yet (HEA-309)
    assert _price(hass, entry, "export_price") == STATE_UNAVAILABLE


def _hours(hass: HomeAssistant, entry: MockConfigEntry, key: str, day: str) -> Any:  # noqa: ANN401 - an attribute as published
    """A price sensor's list of hourly prices for `raw_today` or `raw_tomorrow`."""
    entity_id = _entity(hass, entry, key)
    assert entity_id is not None
    state = hass.states.get(entity_id)
    assert state is not None
    return state.attributes.get(day)


def _by_hour(listed: list[dict[str, Any]]) -> list[tuple[str, float]]:
    return [(entry["hour"], round(entry["price"], 5)) for entry in listed]


def _prices_on(
    hass: HomeAssistant, entry: MockConfigEntry, key: str, day: str
) -> set[float]:
    """The prices a day's list holds, each once."""
    return {price for _, price in _by_hour(_hours(hass, entry, key, day))}


async def test_today_s_and_tomorrow_s_prices_are_published_hour_by_hour(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - on Three periods on a Thursday, no holidays (HEA-327)
    _calendar(hass, [])
    entry = _house(("three", None), plans={"three": _THREE_PERIODS})

    # When
    await _set_up(hass, freezer, entry)

    # Then - every local hour of today at its band's price, as Predbat reads a
    # forecast: night to 08:00, the peak to 22:00, night again
    today = _by_hour(_hours(hass, entry, "import_price", "raw_today"))
    assert today == [
        (
            datetime(2026, 11, 19, hour, tzinfo=MADRID).isoformat(),
            0.245 if 8 <= hour < 22 else 0.098,
        )
        for hour in range(24)
    ]
    # ...and tomorrow, a Friday, the same
    tomorrow = _by_hour(_hours(hass, entry, "import_price", "raw_tomorrow"))
    assert tomorrow[0] == (datetime(2026, 11, 20, 0, tzinfo=MADRID).isoformat(), 0.098)
    assert tomorrow[10] == (
        datetime(2026, 11, 20, 10, tzinfo=MADRID).isoformat(),
        0.245,
    )
    assert len(tomorrow) == 24


async def test_tomorrow_is_priced_by_the_plan_in_force_tomorrow(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - switching from Three periods to Flat on Friday the 20th
    _calendar(hass, [])
    entry = _house(
        ("three", None),
        ("flat", "2026-11-20"),
        plans={"three": _THREE_PERIODS, "flat": _FLAT},
    )

    # When
    await _set_up(hass, freezer, entry)

    # Then - today on Three periods, tomorrow on Flat from midnight, so a
    # battery planner sees the switch before it happens
    assert _by_hour(_hours(hass, entry, "import_price", "raw_today"))[12][1] == 0.245
    assert _prices_on(hass, entry, "import_price", "raw_tomorrow") == {0.18}
    assert _prices_on(hass, entry, "export_price", "raw_tomorrow") == {0.05}


async def test_the_export_list_pays_each_band_s_own_or_else_the_plan_s(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given
    _calendar(hass, [])
    entry = _house(("three", None), plans={"three": _THREE_PERIODS})

    # When
    await _set_up(hass, freezer, entry)

    # Then - the peak's own 0.08, the plan's 0.04 overnight
    today = _by_hour(_hours(hass, entry, "export_price", "raw_today"))
    assert [price for _, price in today] == [
        0.08 if 8 <= hour < 22 else 0.04 for hour in range(24)
    ]


async def test_a_holiday_tomorrow_is_priced_as_the_plan_prices_holidays(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - Friday the 20th is a public holiday
    _calendar(hass, [date(2026, 11, 20)])
    entry = _house(("three", None), plans={"three": _THREE_PERIODS})

    # When
    await _set_up(hass, freezer, entry)

    # Then - today has its peak, tomorrow is all at the holiday price
    assert _by_hour(_hours(hass, entry, "import_price", "raw_today"))[12][1] == 0.245
    assert _prices_on(hass, entry, "import_price", "raw_tomorrow") == {0.098}


async def test_a_holiday_is_priced_as_one_once_a_calendar_late_at_start_up_loads(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - today is a public holiday, but at start-up the plan's calendar is
    # not loaded yet, so the day is priced as the Thursday it is (HEA-343)
    entry = _house(("three", None), plans={"three": _THREE_PERIODS})
    await _set_up(hass, freezer, entry)
    assert float(_price(hass, entry, "import_price")) == pytest.approx(0.245)

    # When - the calendar loads, a few seconds later
    _calendar(hass, [date(2026, 11, 19)])
    hass.states.async_set("calendar.public_holidays", "on")
    await hass.async_block_till_done()

    # Then - the holiday price at once, for now and the rest of the day
    assert float(_price(hass, entry, "import_price")) == pytest.approx(0.098)
    assert _prices_on(hass, entry, "import_price", "raw_today") == {0.098}


async def test_a_calendar_that_could_not_answer_is_asked_again_at_the_hour(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - tomorrow is a public holiday, asked about at start-up while the
    # calendar could not answer; it answers later without its state changing
    entry = _house(("three", None), plans={"three": _THREE_PERIODS})
    await _set_up(hass, freezer, entry)
    assert 0.245 in _prices_on(hass, entry, "import_price", "raw_tomorrow")
    _calendar(hass, [date(2026, 11, 20)])

    # When - the next hour
    await _at(hass, freezer, datetime(2026, 11, 19, 11, tzinfo=MADRID))

    # Then - tomorrow is all at the holiday price
    assert _prices_on(hass, entry, "import_price", "raw_tomorrow") == {0.098}


async def test_a_day_with_a_clock_change_lists_each_of_its_hours(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - the evening before the clocks go back, on Sunday 25 October 2026
    _calendar(hass, [])
    entry = _house(("flat", None), plans={"flat": _FLAT})
    await hass.config.async_set_time_zone("Europe/Madrid")
    freezer.move_to(datetime(2026, 10, 24, 20, tzinfo=MADRID))
    entry.add_to_hass(hass)

    # When
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    # Then - tomorrow has 25 hours, 02:00 twice, each listed once
    tomorrow = _hours(hass, entry, "import_price", "raw_tomorrow")
    assert len(tomorrow) == 25
    assert len({entry["hour"] for entry in tomorrow}) == 25


async def test_a_market_plan_publishes_no_list_rather_than_a_guess(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a plan following a market price, whose hours ahead are not known
    hass.states.async_set(
        "sensor.market_price", "0.10", {"unit_of_measurement": "EUR/kWh"}
    )
    entry = _house(("market", None), plans={"market": _MARKET})

    # When
    await _set_up(hass, freezer, entry)

    # Then - the price now, and no list for import; export, typed on the plan,
    # still has its own
    assert _hours(hass, entry, "import_price", "raw_today") is None
    assert _hours(hass, entry, "import_price", "raw_tomorrow") is None
    assert _prices_on(hass, entry, "export_price", "raw_today") == {0.04}


async def test_a_plan_with_an_allowance_publishes_no_list(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - on a plan whose price depends on how much was used
    entry = _house(("capped", None), plans={"capped": _CAPPED})

    # When
    await _set_up(hass, freezer, entry)

    # Then - no hour's price can be said ahead (HEA-309)
    assert _hours(hass, entry, "export_price", "raw_today") is None


@pytest.mark.usefixtures("recorder_mock")
async def test_the_lists_are_not_kept_in_the_recorded_history(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a household on Three periods, its price recorded once a minute
    _calendar(hass, [])
    entry = _house(("three", None), plans={"three": _THREE_PERIODS})

    # When
    await _set_up(hass, freezer, entry)
    await async_wait_recording_done(hass)

    # Then - the price is in the history, the two lists are not: two days of
    # hours, every hour, would swell the database for nothing
    entity_id = _entity(hass, entry, "import_price")
    assert entity_id is not None
    recorded = await get_instance(hass).async_add_executor_job(
        history.get_significant_states,
        hass,
        THURSDAY_MORNING - timedelta(minutes=1),
        None,
        [entity_id],
    )
    last = recorded[entity_id][-1]
    assert isinstance(last, State)
    attributes = last.attributes
    assert "raw_today" not in attributes
    assert "raw_tomorrow" not in attributes


async def test_the_lists_move_on_a_day_at_midnight(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - switching to Flat on Friday the 20th
    _calendar(hass, [])
    entry = _house(
        ("three", None),
        ("flat", "2026-11-20"),
        plans={"three": _THREE_PERIODS, "flat": _FLAT},
    )
    await _set_up(hass, freezer, entry)

    # When - midnight
    await _at(hass, freezer, datetime(2026, 11, 20, 0, 0, 1, tzinfo=MADRID))

    # Then - Friday is today now, and Saturday tomorrow
    today = _hours(hass, entry, "import_price", "raw_today")
    assert today[0]["hour"] == datetime(2026, 11, 20, 0, tzinfo=MADRID).isoformat()
    assert {entry["price"] for entry in today} == {0.18}
    tomorrow = _hours(hass, entry, "import_price", "raw_tomorrow")
    assert tomorrow[0]["hour"] == datetime(2026, 11, 21, 0, tzinfo=MADRID).isoformat()


async def test_editing_the_plan_fed_from_changes_the_price_without_a_reload(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - on Flat at 0.18
    entry = _house(("flat", None), plans={"flat": _FLAT})
    await _set_up(hass, freezer, entry)

    # When - its price edited
    flat = entry.subentries["flat"]
    hass.config_entries.async_update_subentry(
        entry,
        flat,
        data={
            **flat.data,
            CONF_BANDS: [
                {
                    CONF_BAND_DAYS: "every_day",
                    CONF_BAND_START: 0,
                    CONF_BAND_END: 24,
                    CONF_BAND_IMPORT_PRICE: 0.2,
                }
            ],
        },
    )
    await hass.async_block_till_done()

    # Then - the new price at once
    assert float(_price(hass, entry, "import_price")) == pytest.approx(0.2)


async def test_unticking_removes_the_price_sensors(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - provided
    entry = _house(("flat", None), plans={"flat": _FLAT})
    await _set_up(hass, freezer, entry)
    assert _entity(hass, entry, "import_price") is not None

    # When - unticked
    current = entry.subentries["current"]
    hass.config_entries.async_update_subentry(
        entry,
        current,
        data={
            key: value
            for key, value in current.data.items()
            if key != CONF_PLAN_PROVIDES_PRICES
        },
    )
    await hass.async_block_till_done()

    # Then - gone, not left behind unavailable
    assert _entity(hass, entry, "import_price") is None
    assert _entity(hass, entry, "export_price") is None
    assert _entity(hass, entry, "export_compensation") is None


async def test_the_prices_are_recorded_as_a_price_per_kwh_in_the_currency(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given
    entry = _house(("flat", None), plans={"flat": _FLAT})

    # When
    await _set_up(hass, freezer, entry)

    # Then - a mean per hour in the statistics, as the Energy Dashboard reads a
    # price
    entity_id = _entity(hass, entry, "import_price")
    assert entity_id is not None
    state = hass.states.get(entity_id)
    assert state is not None
    assert state.attributes["unit_of_measurement"] == "EUR/kWh"
    assert state.attributes["state_class"] == "measurement"


# The daily charge, as a cost and a meter the Energy Dashboard can carry


def _number(hass: HomeAssistant, entry: MockConfigEntry, key: str) -> float:
    return float(_price(hass, entry, key))


async def test_the_daily_charge_builds_up_hour_by_hour(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - on Flat, 0.90 a day, provided from 10:00
    entry = _house(("flat", None), plans={"flat": _FLAT})
    await _set_up(hass, freezer, entry)
    assert _number(hass, entry, "daily_charge_cost") == pytest.approx(0)

    # When - midnight
    await _at(hass, freezer, datetime(2026, 11, 20, 0, tzinfo=MADRID))

    # Then - the 14 hours charged, and the rate in force shown
    assert _number(hass, entry, "daily_charge_cost") == pytest.approx(0.9 * 14 / 24)
    state = hass.states.get(str(_entity(hass, entry, "daily_charge_cost")))
    assert state is not None
    assert state.attributes["daily_charge"] == pytest.approx(0.9)


async def test_a_daily_charge_below_zero_takes_the_cost_down_by_the_hour(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a plan whose energy-tax credit outweighs its standing charge, at
    # -0.62 a day, provided from 10:00 (issue 73)
    credited = {**_FLAT, CONF_PLAN_DAILY_CHARGE: -0.62}
    entry = _house(("credited", None), plans={"credited": credited})
    await _set_up(hass, freezer, entry)

    # When - midnight
    await _at(hass, freezer, datetime(2026, 11, 20, 0, tzinfo=MADRID))

    # Then - 14 hours credited, so the Energy Dashboard shows the credit
    assert _number(hass, entry, "daily_charge_cost") == pytest.approx(-0.62 * 14 / 24)
    state = hass.states.get(str(_entity(hass, entry, "daily_charge_cost")))
    assert state is not None
    assert state.attributes["daily_charge"] == pytest.approx(-0.62)


async def test_a_switch_charges_each_plan_for_its_own_day_exactly(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - Three periods at 1.47 a day until Flat at 0.90 from the 20th
    _calendar(hass, [])
    entry = _house(
        ("three", None),
        ("flat", "2026-11-20"),
        plans={"three": _THREE_PERIODS, "flat": _FLAT},
    )
    await _set_up(hass, freezer, entry)

    # When - midnight, then the next midnight
    await _at(hass, freezer, datetime(2026, 11, 20, 0, tzinfo=MADRID))
    before = _number(hass, entry, "daily_charge_cost")
    await _at(hass, freezer, datetime(2026, 11, 21, 0, tzinfo=MADRID))

    # Then - the 19th's last 14 hours at 1.47, and the whole 20th at 0.90
    assert before == pytest.approx(1.47 * 14 / 24)
    assert _number(hass, entry, "daily_charge_cost") - before == pytest.approx(0.9)


async def test_a_23_hour_day_charges_one_day_s_charge(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - provided from the start of 29 March 2026, when the clocks go
    # forward and the day has 23 hours
    await hass.config.async_set_time_zone("Europe/Madrid")
    entry = _house(("flat", None), plans={"flat": _FLAT})
    freezer.move_to(datetime(2026, 3, 29, 0, tzinfo=MADRID))
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    # When - the next midnight
    await _at(hass, freezer, datetime(2026, 3, 30, 0, tzinfo=MADRID))

    # Then - exactly one day's charge
    assert _number(hass, entry, "daily_charge_cost") == pytest.approx(0.9)


async def test_a_restart_carries_the_daily_charge_on_and_catches_up(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - 5.00 charged until midnight, and Home Assistant back at 06:00
    entry = _house(("flat", None), plans={"flat": _FLAT})
    unique = f"{entry.entry_id}_current_plan_daily_charge_cost"
    er.async_get(hass).async_get_or_create(
        "sensor", DOMAIN, unique, suggested_object_id="daily_charge_cost"
    )
    mock_restore_cache(
        hass,
        [
            State(
                "sensor.daily_charge_cost",
                "5.0",
                {"accrued_until": datetime(2026, 11, 19, 0, tzinfo=MADRID).isoformat()},
            )
        ],
    )
    await hass.config.async_set_time_zone("Europe/Madrid")
    freezer.move_to(datetime(2026, 11, 19, 6, tzinfo=MADRID))
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    # Then - never back to zero, and the six hours missed charged
    assert _number(hass, entry, "daily_charge_cost") == pytest.approx(5 + 0.9 / 4)


async def test_the_daily_charge_meter_rises_a_thousandth_of_a_kwh_a_day(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given
    entry = _house(("flat", None), plans={"flat": _FLAT})
    await _set_up(hass, freezer, entry)

    # When - a day later
    await _at(hass, freezer, datetime(2026, 11, 20, 10, tzinfo=MADRID))

    # Then - next to nothing in the grid totals, recorded as energy that only
    # ever rises
    assert _number(hass, entry, "daily_charge_meter") == pytest.approx(0.001)
    state = hass.states.get(str(_entity(hass, entry, "daily_charge_meter")))
    assert state is not None
    assert state.attributes["unit_of_measurement"] == "kWh"
    assert state.attributes["state_class"] == "total_increasing"
    assert state.attributes["device_class"] == "energy"


async def test_the_daily_charge_cost_is_money_that_only_rises(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given
    entry = _house(("flat", None), plans={"flat": _FLAT})

    # When
    await _set_up(hass, freezer, entry)

    # Then - a running total in the currency, never reset, so no last_reset
    state = hass.states.get(str(_entity(hass, entry, "daily_charge_cost")))
    assert state is not None
    assert state.attributes["unit_of_measurement"] == "EUR"
    assert state.attributes["state_class"] == "total"
    assert state.attributes["device_class"] == "monetary"
    assert "last_reset" not in state.attributes


# What export has been paid, for the Energy Dashboard's compensation (HEA-331)

_IMPORTED = "sensor.grid_import"
_EXPORTED = "sensor.grid_export"
_MONTHLY_CAP = {**_FLAT, CONF_NAME: "Flat, capped", CONF_PLAN_EXPORT_CAP: "monthly"}


def _metered(entry: MockConfigEntry) -> MockConfigEntry:
    """The same house with a grid meter, importing and exporting."""
    return MockConfigEntry(
        domain=DOMAIN,
        version=entry.version,
        data=dict(entry.data),
        subentries_data=[
            *(
                ConfigSubentryDataWithId(
                    subentry_id=subentry_id,
                    subentry_type=subentry.subentry_type,
                    title=subentry.title,
                    data=dict(subentry.data),
                    unique_id=None,
                )
                for subentry_id, subentry in entry.subentries.items()
            ),
            ConfigSubentryDataWithId(
                subentry_id="grid",
                subentry_type=SUBENTRY_TYPE_GRID,
                title="Grid",
                data={
                    CONF_NAME: "Grid",
                    CONF_GRID_IMPORT_ENTITY: _IMPORTED,
                    CONF_GRID_EXPORT_ENTITY: _EXPORTED,
                    CONF_FIXED_PRICE: 0.18,
                },
                unique_id=None,
            ),
        ],
    )


def _meters(hass: HomeAssistant, imported: str, exported: str) -> None:
    for entity_id, value in ((_IMPORTED, imported), (_EXPORTED, exported)):
        hass.states.async_set(
            entity_id,
            value,
            {"unit_of_measurement": "kWh", "state_class": "total_increasing"},
        )


def _meters_before_set_up(hass: HomeAssistant, freezer: FrozenDateTimeFactory) -> None:
    """Import at 100 and export at 50, read at the moment the house is set up."""
    freezer.move_to(THURSDAY_MORNING)
    _meters(hass, "100", "50")


async def _metered_at(
    hass: HomeAssistant,
    freezer: FrozenDateTimeFactory,
    moment: datetime,
    imported: str,
    exported: str,
) -> None:
    await _at(hass, freezer, moment)
    _meters(hass, imported, exported)
    await hass.async_block_till_done()


async def test_export_compensation_is_money_that_can_go_down(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given
    _meters_before_set_up(hass, freezer)
    entry = _metered(_house(("flat", None), plans={"flat": _FLAT}))

    # When
    await _set_up(hass, freezer, entry)

    # Then - a running total in the currency, as the Energy Dashboard takes a
    # compensation, recorded as a total so a fall is never read as a reset
    state = hass.states.get(str(_entity(hass, entry, "export_compensation")))
    assert state is not None
    assert float(state.state) == pytest.approx(0)
    assert state.attributes["unit_of_measurement"] == "EUR"
    assert state.attributes["state_class"] == "total"
    assert state.attributes["device_class"] == "monetary"


async def test_a_plan_without_a_cap_pays_each_kwh_exported_at_its_price(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - on Flat, paying 0.05 a kWh exported, with no cap
    _meters_before_set_up(hass, freezer)
    entry = _metered(_house(("flat", None), plans={"flat": _FLAT}))
    await _set_up(hass, freezer, entry)

    # When - 10 kWh exported
    await _metered_at(hass, freezer, THURSDAY_MORNING + timedelta(hours=2), "100", "60")

    # Then
    assert _number(hass, entry, "export_compensation") == pytest.approx(0.5)


async def test_a_monthly_cap_pays_export_as_far_as_the_months_import_cost(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - Flat capped each month: import at 0.18, export at 0.05
    _meters_before_set_up(hass, freezer)
    entry = _metered(_house(("capped", None), plans={"capped": _MONTHLY_CAP}))
    await _set_up(hass, freezer, entry)

    # When - 10 kWh exported (0.50), then 2 kWh imported (0.36)
    await _metered_at(hass, freezer, THURSDAY_MORNING + timedelta(hours=2), "100", "60")
    exported_only = _number(hass, entry, "export_compensation")
    await _metered_at(hass, freezer, THURSDAY_MORNING + timedelta(hours=4), "102", "60")

    # Then - nothing paid until there was energy to offset, then that energy
    assert exported_only == pytest.approx(0)
    assert _number(hass, entry, "export_compensation") == pytest.approx(0.36)


async def test_nothing_is_paid_before_the_first_plan_begins(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - Flat only from tomorrow
    _meters_before_set_up(hass, freezer)
    entry = _metered(_house(("flat", "2026-11-20"), plans={"flat": _FLAT}))
    await _set_up(hass, freezer, entry)

    # When - 10 kWh exported today
    await _metered_at(hass, freezer, THURSDAY_MORNING + timedelta(hours=2), "100", "60")

    # Then - no plan paid for it
    assert _number(hass, entry, "export_compensation") == pytest.approx(0)


async def test_a_restart_carries_the_total_on_and_counts_what_was_missed(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - 0.50 paid by the restart, the export meter then at 60
    _meters_before_set_up(hass, freezer)
    entry = _metered(_house(("flat", None), plans={"flat": _FLAT}))
    await _set_up(hass, freezer, entry)
    await _metered_at(hass, freezer, THURSDAY_MORNING + timedelta(hours=2), "100", "60")
    entity_id = str(_entity(hass, entry, "export_compensation"))
    stored = await _stored_extra_data(hass, entity_id)
    await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()

    # When - back up with the meter at 64, 4 kWh exported while it was down
    mock_restore_cache_with_extra_data(hass, [(State(entity_id, "0.5"), stored)])
    await _metered_at(hass, freezer, THURSDAY_MORNING + timedelta(hours=3), "100", "64")
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    # Then - never back to zero, and the 4 kWh paid at 0.05
    assert _number(hass, entry, "export_compensation") == pytest.approx(0.7)


async def _stored_extra_data(hass: HomeAssistant, entity_id: str) -> dict[str, Any]:
    """What the entity would hand Home Assistant to keep across a restart."""
    entity = hass.data["entity_components"]["sensor"].get_entity(entity_id)
    assert entity is not None
    extra = entity.extra_restore_state_data
    assert extra is not None
    return dict(extra.as_dict())
