"""A bill checked against what was charged for its dates (ADR-0049).

A household enters what its bill shows: each price period's kWh and amount
before percentage taxes, the fixed charges, the percentage taxes and the total.
The totals either side of the taxes are added up from those parts, and the
printed total only has to agree with them. What was charged for the same dates
is each hour as the current plan priced it, placed in one of the bill's periods
by the clock, with the daily charges and the export.

One tax factor, the bill's total after percentage taxes over its total before
them, brings every amount on the bill to the prices a household's sensors hold.
It is exact where one rate applies to everything, and close where taxes fall on
different parts of a bill, provided a tax charged per kWh is entered with the
energy, a fixed credit with the fixed charges, and export with neither.

Energy agrees within 3%, as two meters usually do. Prices and daily charges
agree within 1%: each side divides its own money by its own kWh, so the meters'
disagreement cancels out. Nothing is corrected here; the check only says what
disagrees.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from collections.abc import Iterable, Mapping
    from datetime import date

# Two meters on one supply usually agree within this.
ENERGY_TOLERANCE = Decimal("0.03")
# The tax factor alone lands within 0.1% of a bill's exact arithmetic, so a
# price this far out is a price that is wrong.
PRICE_TOLERANCE = Decimal("0.01")
# How far each figure printed on a bill can be from its exact value.
_PRINTED = Decimal("0.005")
# Two prices this close are the same price: a sensor's recorded mean can differ
# from the price it held by float rounding.
_SAME_PRICE = Decimal("0.0001")
# More changes than this in one bill is a price that moves, such as a market
# price, rather than one that was put right on a day.
_MOST_CHANGES = 3


class Verdict(StrEnum):
    """How what was charged compares with the bill."""

    AGREES = "agrees"
    HEA_LOW = "hea_low"
    HEA_HIGH = "hea_high"


@dataclass(frozen=True)
class BillLine:
    """One price period as the bill prints it: its amount before percentage taxes.

    Any tax or levy charged per kWh is in `amount`. `kwh` is `None` where the
    bill gives no energy for the period.
    """

    name: str
    amount: Decimal
    kwh: Decimal | None = None


class BillDoesNotAddUpError(ValueError):
    """A bill whose parts do not come to its printed total: a figure mistyped."""

    def __init__(self, parts: Decimal, total: Decimal) -> None:
        """Keep what the parts came to beside the total, to find the mistake by."""
        super().__init__(
            f"A bill's parts add up to {parts}, not its printed total, {total}"
        )
        self.parts = parts
        self.total = total


@dataclass(frozen=True)
class Bill:
    """What a bill shows, as a household enters it.

    `fixed` is every fixed charge before percentage taxes, a fixed credit taken
    off it, so it can be below zero. `taxes` is what its percentage taxes came
    to, and `total` the bill's total with them, export left out of both.
    `export_credit` is what the export during the bill's days earned, wherever
    it is printed, and `export_kwh` the energy it paid for where the bill gives
    it.
    """

    days: Decimal
    lines: tuple[BillLine, ...]
    fixed: Decimal
    taxes: Decimal
    total: Decimal
    export_credit: Decimal | None = None
    export_kwh: Decimal | None = None

    def __post_init__(self) -> None:
        """Refuse a bill that cannot be checked, or whose parts miss its total."""
        if self.days <= 0:
            msg = f"A bill covers at least part of a day, not {self.days}"
            raise ValueError(msg)
        if self.before_tax <= 0:
            msg = f"A bill's total before tax is above zero, not {self.before_tax}"
            raise ValueError(msg)
        if abs(self.after_tax - self.total) > _PRINTED * (len(self.lines) + 2):
            raise BillDoesNotAddUpError(self.after_tax, self.total)

    @property
    def before_tax(self) -> Decimal:
        """The bill's energy and fixed charges, before its percentage taxes."""
        return sum((line.amount for line in self.lines), self.fixed)

    @property
    def after_tax(self) -> Decimal:
        """The bill's energy and fixed charges with its percentage taxes."""
        return self.before_tax + self.taxes

    @property
    def tax_factor(self) -> Decimal:
        """What every amount on the bill is multiplied by to include its taxes."""
        return self.after_tax / self.before_tax


@dataclass(frozen=True)
class ChargedHour:
    """One interval as it was charged: its local day, its period, energy and price.

    `period` is the bill period the clock places it in, by the plan the
    household was on that day, or `None` where no plan with bands did.
    """

    day: date
    period: str | None
    kwh: Decimal
    price: Decimal


@dataclass(frozen=True)
class Charged:
    """What was charged for a bill's dates: its hours, daily charges and export.

    `days` is how many of the bill's days were charged, where hours with no data
    were left out; `None` where every day was.
    """

    hours: tuple[ChargedHour, ...]
    daily_charges: Decimal
    export_kwh: Decimal
    export_credit: Decimal
    days: Decimal | None = None

    @property
    def kwh(self) -> Decimal:
        """The energy imported in its hours."""
        return sum((hour.kwh for hour in self.hours), Decimal(0))

    @property
    def energy(self) -> Decimal:
        """What its hours' energy cost."""
        return sum((hour.kwh * hour.price for hour in self.hours), Decimal(0))


@dataclass(frozen=True)
class Comparison:
    """One figure from the bill beside the same figure as it was charged."""

    bill: Decimal
    charged: Decimal
    tolerance: Decimal

    @property
    def difference(self) -> Decimal | None:
        """How far the charged figure is from the bill's, as a share of the bill's.

        `None` where the bill's is zero, as no share of it can be given.
        """
        if not self.bill:
            return None
        return (self.charged - self.bill) / abs(self.bill)

    @property
    def verdict(self) -> Verdict:
        """Agreeing within the tolerance, or which way it is out."""
        difference = self.difference
        if difference is None:
            gap = self.charged
        elif abs(difference) <= self.tolerance:
            return Verdict.AGREES
        else:
            gap = difference
        if not gap:
            return Verdict.AGREES
        return Verdict.HEA_LOW if gap < 0 else Verdict.HEA_HIGH


@dataclass(frozen=True)
class PeriodCheck:
    """One of the bill's periods: its energy, and its price where both give one."""

    name: str
    energy: Comparison
    price: Comparison | None


@dataclass(frozen=True)
class PriceChange:
    """A day on which a period's charged price changed, during the bill."""

    day: date
    period: str | None


@dataclass(frozen=True)
class BillCheck:
    """How a bill compares with what was charged for its dates.

    `periods` is empty where the bill gives no kWh for a period or no plan with
    bands placed the hours, and the bill is then compared on its totals.
    `energy` and `price` are the whole bill's, where it gives its kWh. The
    export comparisons are `None` where the bill gives nothing to compare.
    """

    tax_factor: Decimal
    periods: tuple[PeriodCheck, ...]
    energy: Comparison | None
    price: Comparison | None
    daily: Comparison
    total: Comparison
    export_credit: Comparison | None
    export_energy: Comparison | None
    export_price: Comparison | None
    price_changes: tuple[PriceChange, ...]


def check_bill(bill: Bill, charged: Charged) -> BillCheck:
    """Compare a bill with what was charged for its dates."""
    return BillCheck(
        tax_factor=bill.tax_factor,
        periods=_period_checks(bill, charged),
        energy=_energy(bill, charged),
        price=_price(bill, charged),
        daily=_daily(bill, charged),
        total=_total(bill, charged),
        export_credit=_export_credit(bill, charged),
        export_energy=_export_energy(bill, charged),
        export_price=_export_price(bill, charged),
        price_changes=_price_changes(charged.hours),
    )


def _period_checks(bill: Bill, charged: Charged) -> tuple[PeriodCheck, ...]:
    """Each of the bill's periods, where both the bill and the clock give them."""
    if any(line.kwh is None for line in bill.lines) or any(
        hour.period is None for hour in charged.hours
    ):
        return ()
    by_period = _by_period(charged.hours)
    return tuple(
        _period_check(line, by_period.get(line.name, (Decimal(0), Decimal(0))), bill)
        for line in bill.lines
    )


def _by_period(
    hours: Iterable[ChargedHour],
) -> Mapping[str | None, tuple[Decimal, Decimal]]:
    """Each period's energy and what it cost, as charged."""
    kwh: dict[str | None, Decimal] = defaultdict(Decimal)
    cost: dict[str | None, Decimal] = defaultdict(Decimal)
    for hour in hours:
        kwh[hour.period] += hour.kwh
        cost[hour.period] += hour.kwh * hour.price
    return {period: (kwh[period], cost[period]) for period in kwh}


def _period_check(
    line: BillLine, charged: tuple[Decimal, Decimal], bill: Bill
) -> PeriodCheck:
    kwh, cost = charged
    billed = line.kwh or Decimal(0)
    price = (
        Comparison(line.amount * bill.tax_factor / billed, cost / kwh, PRICE_TOLERANCE)
        if billed and kwh
        else None
    )
    return PeriodCheck(line.name, Comparison(billed, kwh, ENERGY_TOLERANCE), price)


def _billed_kwh(bill: Bill) -> Decimal | None:
    """The bill's energy, where it gives every period's."""
    if any(line.kwh is None for line in bill.lines):
        return None
    return sum((line.kwh or Decimal(0) for line in bill.lines), Decimal(0))


def _energy(bill: Bill, charged: Charged) -> Comparison | None:
    billed = _billed_kwh(bill)
    if billed is None:
        return None
    return Comparison(billed, charged.kwh, ENERGY_TOLERANCE)


def _price(bill: Bill, charged: Charged) -> Comparison | None:
    """The whole bill's energy price per kWh, after tax."""
    billed = _billed_kwh(bill)
    kwh = charged.kwh
    if not billed or not kwh:
        return None
    amount = sum((line.amount for line in bill.lines), Decimal(0))
    return Comparison(
        amount * bill.tax_factor / billed, charged.energy / kwh, PRICE_TOLERANCE
    )


def _daily(bill: Bill, charged: Charged) -> Comparison:
    """The fixed charges per day, after tax, each side's over its own days."""
    days = charged.days or bill.days
    return Comparison(
        bill.fixed * bill.tax_factor / bill.days,
        charged.daily_charges / days,
        PRICE_TOLERANCE,
    )


def _total(bill: Bill, charged: Charged) -> Comparison:
    """The bill's printed total, export apart, against energy and daily charges."""
    return Comparison(
        bill.total, charged.energy + charged.daily_charges, ENERGY_TOLERANCE
    )


def _export_credit(bill: Bill, charged: Charged) -> Comparison | None:
    if bill.export_credit is None:
        return None
    return Comparison(bill.export_credit, charged.export_credit, ENERGY_TOLERANCE)


def _export_energy(bill: Bill, charged: Charged) -> Comparison | None:
    if bill.export_kwh is None:
        return None
    return Comparison(bill.export_kwh, charged.export_kwh, ENERGY_TOLERANCE)


def _export_price(bill: Bill, charged: Charged) -> Comparison | None:
    """What a kWh exported was paid, where both sides give the energy."""
    if not bill.export_kwh or bill.export_credit is None or not charged.export_kwh:
        return None
    return Comparison(
        bill.export_credit / bill.export_kwh,
        charged.export_credit / charged.export_kwh,
        PRICE_TOLERANCE,
    )


def _price_changes(hours: Iterable[ChargedHour]) -> tuple[PriceChange, ...]:
    """Each day a period's price changed, leaving out a price that moves all along."""
    changes: dict[str | None, list[PriceChange]] = defaultdict(list)
    last: dict[str | None, Decimal] = {}
    for hour in sorted(hours, key=lambda hour: hour.day):
        before = last.get(hour.period)
        if before is not None and abs(hour.price - before) > _SAME_PRICE:
            changes[hour.period].append(PriceChange(hour.day, hour.period))
        last[hour.period] = hour.price
    named = {
        change
        for found in changes.values()
        if len(found) <= _MOST_CHANGES
        for change in found
    }
    return tuple(sorted(named, key=lambda change: (change.day, change.period or "")))
