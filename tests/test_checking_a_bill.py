"""A bill checked against what Home Energy Advisor charged for its dates (ADR-0049).

What was charged is read as the current plan prices it: each hour kept at its
recorded price, placed in a period by the clock of the plan the household was
on, with its daily charges. A recorded price that is wrong is still placed by
the clock, so the check can say which period it is wrong in.
"""

from __future__ import annotations

from dataclasses import replace
from datetime import timedelta
from decimal import Decimal
from typing import TYPE_CHECKING

import pytest
from pytest_homeassistant_custom_component.components.recorder.common import (
    async_wait_recording_done,
)
from tests.known_homes import SPANISH_TIME_OF_USE, KnownHome, entry_of, record

from custom_components.home_energy_advisor.bill_check import (
    Unchecked,
    async_check_bill,
)
from custom_components.home_energy_advisor.const import CONF_PLAN_DAILY_CHARGE
from custom_components.home_energy_advisor.engine.bill_check import (
    Bill,
    BillLine,
    Verdict,
)

if TYPE_CHECKING:
    from homeassistant.core import HomeAssistant
    from pytest_homeassistant_custom_component.common import MockConfigEntry

pytestmark = pytest.mark.usefixtures("recorder_mock")

# The bill's one rate of VAT, which the household's prices include.
VAT = Decimal("1.10")
PEAK = Decimal("0.245")
OFF_PEAK = Decimal("0.098")
DAILY = Decimal("1.47")

# The recorded day as the supplier billed it: 1.5 kWh at peak (12:00 and
# 20:00), 1.0 kWh off-peak (07:00), each line and the fixed charges before VAT.
# The periods are named after the plan's bands, which here go by their prices.
DAY_BILL = Bill(
    days=Decimal(1),
    lines=(
        BillLine("0.245", Decimal("1.5") * PEAK / VAT, Decimal("1.5")),
        BillLine("0.098", Decimal("1.0") * OFF_PEAK / VAT, Decimal("1.0")),
    ),
    fixed=DAILY / VAT,
    taxes=(Decimal("1.5") * PEAK + OFF_PEAK + DAILY) * (1 - 1 / VAT),
    total=Decimal("1.5") * PEAK + OFF_PEAK + DAILY,
)


async def _set_up(hass: HomeAssistant, home: KnownHome) -> MockConfigEntry:
    await record(hass, home)
    await async_wait_recording_done(hass)
    entry = entry_of(home)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def test_a_bill_matching_what_was_charged_agrees_period_by_period(
    hass: HomeAssistant,
) -> None:
    # Given a home whose recorded prices are its bill's
    entry = await _set_up(hass, SPANISH_TIME_OF_USE)
    day = SPANISH_TIME_OF_USE.day

    # When its bill for the recorded day is checked
    result = await async_check_bill(hass, entry, day, day + timedelta(days=1), DAY_BILL)

    # Then each period, the daily charge and the total agree
    assert result.unchecked is None
    check = result.check
    assert check is not None
    assert [period.name for period in check.periods] == ["0.245", "0.098"]
    for period in check.periods:
        assert period.energy.verdict is Verdict.AGREES
        assert period.price is not None
        assert period.price.verdict is Verdict.AGREES
    assert check.daily.verdict is Verdict.AGREES
    assert check.total.verdict is Verdict.AGREES
    assert result.left_out == ()


async def test_a_recorded_price_that_is_wrong_is_placed_by_the_clock(
    hass: HomeAssistant,
) -> None:
    # Given a home whose price sensor recorded its peak 10% below the bill's
    low_peak = float(PEAK) * 0.9
    home = replace(
        SPANISH_TIME_OF_USE,
        prices={
            **SPANISH_TIME_OF_USE.prices,
            "sensor.time_of_use_price": {
                hour: low_peak if 8 <= hour < 22 else float(OFF_PEAK)
                for hour in range(24)
            },
        },
    )
    entry = await _set_up(hass, home)

    # When its bill is checked
    result = await async_check_bill(
        hass, entry, home.day, home.day + timedelta(days=1), DAY_BILL
    )

    # Then the peak hours are still the peak period's, its price is flagged
    # low, and off-peak agrees
    check = result.check
    assert check is not None
    peak, off_peak = check.periods
    assert peak.energy.verdict is Verdict.AGREES
    assert peak.price is not None
    assert peak.price.verdict is Verdict.HEA_LOW
    assert off_peak.price is not None
    assert off_peak.price.verdict is Verdict.AGREES


async def test_a_household_without_a_current_plan_cannot_check_a_bill(
    hass: HomeAssistant,
) -> None:
    # Given a home whose current plan has gone
    entry = await _set_up(hass, SPANISH_TIME_OF_USE)
    hass.config_entries.async_remove_subentry(entry, "current")
    day = SPANISH_TIME_OF_USE.day

    # When a bill is checked
    result = await async_check_bill(hass, entry, day, day + timedelta(days=1), DAY_BILL)

    # Then it says why, rather than checking against nothing
    assert result.unchecked is Unchecked.NO_CURRENT_PLAN
    assert result.check is None


async def test_a_current_plan_without_its_daily_charge_cannot_check_a_bill(
    hass: HomeAssistant,
) -> None:
    # Given a home whose current plan has not been given its daily charge yet
    home = replace(
        SPANISH_TIME_OF_USE,
        current={
            key: value
            for key, value in SPANISH_TIME_OF_USE.current.items()
            if key != CONF_PLAN_DAILY_CHARGE
        },
    )
    entry = await _set_up(hass, home)

    # When a bill is checked
    result = await async_check_bill(
        hass, entry, home.day, home.day + timedelta(days=1), DAY_BILL
    )

    # Then it says why: every bill's fixed charges would read as charged nothing
    assert result.unchecked is Unchecked.NO_DAILY_CHARGE
    assert result.check is None
