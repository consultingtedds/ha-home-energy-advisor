"""A bill checked against what Home Energy Advisor charged for its dates (ADR-0049).

What was charged is read as the plan comparison prices the current plan: each
interval kept at the price it was charged, placed in one of the bill's periods
by the band the plan the household was on gives it by the clock, whatever its
recorded price. A band goes by its named price, or by its price where it has no
name, so bands charging the same price are one period, as a bill prints them.

Where the current plan cannot be priced, the check says why rather than
comparing the bill with nothing.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum
from typing import TYPE_CHECKING

from homeassistant.util import dt as dt_util

from .engine.bill_check import Bill, BillCheck, Charged, ChargedHour, check_bill
from .plan_comparison import CurrentPlanCharges, async_current_plan_charges

if TYPE_CHECKING:
    from datetime import datetime

    from homeassistant.config_entries import ConfigEntry
    from homeassistant.core import HomeAssistant

    from .engine.plan_pricing import Band


class Unchecked(StrEnum):
    """Why a bill could not be checked."""

    NO_CURRENT_PLAN = "no_current_plan"
    NO_PRICE = "no_price"
    NO_DAILY_CHARGE = "no_daily_charge"


@dataclass(frozen=True)
class BillResult:
    """A bill's check, or why there is none, and the stretches left out of it.

    `no_price_entities` names the price sensors with nothing to price some hours
    at, where that is why. `left_out` is each stretch of the bill's dates with no
    data, which was not charged, so a check reading low there is told why.
    """

    check: BillCheck | None
    unchecked: Unchecked | None = None
    no_price_entities: tuple[str, ...] = ()
    left_out: tuple[tuple[datetime, datetime], ...] = ()


async def async_check_bill(
    hass: HomeAssistant,
    entry: ConfigEntry,
    start: datetime,
    end: datetime,
    bill: Bill,
) -> BillResult:
    """Check a bill for the dates from `start` to `end`."""
    charges = await async_current_plan_charges(hass, entry, start, end)
    if charges is None:
        return BillResult(None, Unchecked.NO_CURRENT_PLAN)
    if charges.daily_charge_missing:
        return BillResult(None, Unchecked.NO_DAILY_CHARGE, left_out=charges.left_out)
    if not charges.priced:
        return BillResult(None, Unchecked.NO_PRICE, charges.no_price, charges.left_out)
    return BillResult(check_bill(bill, _charged(charges)), left_out=charges.left_out)


def period_of(band: Band | None) -> str | None:
    """The bill period a band charges in: its named price, or its price."""
    if band is None:
        return None
    return band.name or format(band.import_price.normalize(), "f")


def _charged(charges: CurrentPlanCharges) -> Charged:
    """What was charged, as the engine compares it with a bill."""
    return Charged(
        hours=tuple(
            ChargedHour(
                dt_util.as_local(interval.start).date(),
                period_of(band),
                interval.imported_kwh,
                interval.import_price or Decimal(0),
            )
            for interval, band in charges.intervals
        ),
        daily_charges=charges.daily_charges,
        export_kwh=sum(
            (interval.exported_kwh for interval, _ in charges.intervals), Decimal(0)
        ),
        export_credit=charges.export_credit,
        days=charges.days,
    )
