"""Payback: what an installation cost, against what it has recovered (HEA-242).

An installation grows: panels on one day, a battery later, perhaps a grant
towards either. Spent is every cost to date less every grant, each on its own
day. Recovered is three things added together: what the household typed as
recovered up to a day before the statistics reach, what the installation saved
in each month since (worked out elsewhere, against the plan the household
would be on without it), and each yearly rebate payment, in full on its day.

The outlook projects the last twelve whole months' saving forward, with the
rebate payments still to come on their days, to the day recovered reaches
spent. Twelve whole months, because a summer alone would promise payback far
too soon. It is arithmetic on the household's own figures, nothing more: it
knows nothing of tariff changes, wear, or repairs to come.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, timedelta
from decimal import ROUND_CEILING, Decimal
from enum import StrEnum
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from collections.abc import Iterable, Sequence

_YEAR = 12
# Further off than this, a projected day says only that the installation is not
# on course to pay for itself.
_LONGEST_PROJECTION_DAYS = 50 * 365


@dataclass(frozen=True)
class Spending:
    """A cost, or a grant towards one, on the day it was paid."""

    day: date
    amount: Decimal


@dataclass(frozen=True)
class Rebate:
    """An amount paid each year, for some years, from its first payment's day."""

    first_day: date
    amount: Decimal
    years: int


@dataclass(frozen=True)
class TypedRecovery:
    """What the household says the installation saved up to and including a day.

    For the years before the statistics reach. Rebates entered on their own are
    not part of it.
    """

    day: date
    amount: Decimal


@dataclass(frozen=True)
class Installation:
    """Everything a household entered about what its installation cost."""

    costs: tuple[Spending, ...] = ()
    grants: tuple[Spending, ...] = ()
    rebates: tuple[Rebate, ...] = ()
    recovered: TypedRecovery | None = None

    @property
    def start(self) -> date | None:
        """The first cost's day, when there was first something to recover."""
        return min((cost.day for cost in self.costs), default=None)

    @property
    def saving_from(self) -> date | None:
        """The first day whose saving is worked out rather than typed."""
        if self.start is None:
            return None
        if self.recovered is None:
            return self.start
        return max(self.start, self.recovered.day + timedelta(days=1))


@dataclass(frozen=True)
class MonthSaving:
    """What the installation saved from one day to another, both included.

    `saved` is `None` where it could not be worked out, such as a month with
    no statistics.
    """

    first_day: date
    last_day: date
    saved: Decimal | None


class Outlook(StrEnum):
    """Where the installation stands on paying for itself."""

    PAID_BACK = "paid_back"
    PROJECTED = "projected"
    NOT_ON_COURSE = "not_on_course"
    TOO_SOON = "too_soon"
    UNPRICED = "unpriced"


@dataclass(frozen=True)
class Payback:
    """Spent against recovered, each as a total and a line through time.

    `payback_day` is the day recovered reached spent where it has, or the day
    it is projected to. `projection_from` is the first day a projection can be
    made, while there is not yet a year to go by. `unpriced` names the months
    whose saving could not be worked out, by their first day.
    """

    spent: Decimal
    typed: Decimal
    saved: Decimal
    rebates_paid: Decimal
    spent_line: tuple[tuple[date, Decimal], ...]
    recovered_line: tuple[tuple[date, Decimal], ...]
    outlook: Outlook
    payback_day: date | None = None
    projection_from: date | None = None
    unpriced: tuple[date, ...] = field(default=())

    @property
    def recovered(self) -> Decimal:
        """Everything recovered to date."""
        return self.typed + self.saved + self.rebates_paid


def saving_windows(installation: Installation, today: date) -> list[tuple[date, date]]:
    """Each month whose saving is worked out, from its first day to its last.

    From the first day not typed as recovered, up to today; the first and last
    months as far as those days reach.
    """
    first = installation.saving_from
    if first is None or first > today:
        return []
    windows = []
    start = first
    while start <= today:
        following = _first_of_next_month(start)
        windows.append((start, min(today, following - timedelta(days=1))))
        start = following
    return windows


def rebate_payments(rebate: Rebate) -> list[tuple[date, Decimal]]:
    """Each payment of a rebate: its day and its amount."""
    return [
        (_years_after(rebate.first_day, year), rebate.amount)
        for year in range(rebate.years)
    ]


def payback(
    installation: Installation, savings: Sequence[MonthSaving], today: date
) -> Payback:
    """Where the installation stands today, from what was saved each month."""
    spent_events = _spent_events(installation, today)
    recovered_events = _recovered_events(installation, savings, today)
    spent_line = _running(spent_events)
    recovered_line = _running(recovered_events)
    spent = spent_line[-1][1] if spent_line else Decimal(0)
    recovered = recovered_line[-1][1] if recovered_line else Decimal(0)
    typed = installation.recovered.amount if installation.recovered else Decimal(0)
    saved = sum((m.saved for m in savings if m.saved is not None), Decimal(0))
    unpriced = tuple(m.first_day for m in savings if m.saved is None)
    outlook, day, projection_from = _outlook(
        installation, savings, today, spent - recovered, (spent_line, recovered_line)
    )
    return Payback(
        spent=spent,
        typed=typed,
        saved=saved,
        rebates_paid=recovered - typed - saved,
        spent_line=spent_line,
        recovered_line=recovered_line,
        outlook=outlook,
        payback_day=day,
        projection_from=projection_from,
        unpriced=unpriced,
    )


def _spent_events(
    installation: Installation, today: date
) -> list[tuple[date, Decimal]]:
    """Each cost and grant paid by today, a grant taking away."""
    return [
        *((cost.day, cost.amount) for cost in installation.costs if cost.day <= today),
        *(
            (grant.day, -grant.amount)
            for grant in installation.grants
            if grant.day <= today
        ),
    ]


def _recovered_events(
    installation: Installation, savings: Sequence[MonthSaving], today: date
) -> list[tuple[date, Decimal]]:
    """What was typed, each month's saving at its end, and each rebate paid."""
    typed = installation.recovered
    return [
        *([(typed.day, typed.amount)] if typed else []),
        *((m.last_day, m.saved) for m in savings if m.saved is not None),
        *(
            payment
            for payment in _payments(installation.rebates)
            if payment[0] <= today
        ),
    ]


def _payments(rebates: Iterable[Rebate]) -> list[tuple[date, Decimal]]:
    return [payment for rebate in rebates for payment in rebate_payments(rebate)]


def _running(
    events: Iterable[tuple[date, Decimal]],
) -> tuple[tuple[date, Decimal], ...]:
    """The running total after each day something happened, one point a day."""
    totals: dict[date, Decimal] = {}
    running = Decimal(0)
    for day, amount in sorted(events, key=lambda event: event[0]):
        running += amount
        totals[day] = running
    return tuple(totals.items())


def _outlook(
    installation: Installation,
    savings: Sequence[MonthSaving],
    today: date,
    remaining: Decimal,
    lines: tuple[tuple[tuple[date, Decimal], ...], tuple[tuple[date, Decimal], ...]],
) -> tuple[Outlook, date | None, date | None]:
    """The outlook, its day, and the day a projection becomes possible."""
    if remaining <= 0 and lines[0]:
        return Outlook.PAID_BACK, _day_reached(*lines), None
    year = _last_whole_year(savings, today)
    if year is None:
        return Outlook.TOO_SOON, None, _projection_from(installation)
    if any(m.saved is None for m in year):
        return Outlook.UNPRICED, None, None
    days = sum((m.last_day - m.first_day).days + 1 for m in year)
    rate = sum((m.saved or Decimal(0) for m in year), Decimal(0)) / days
    future = [p for p in _payments(installation.rebates) if p[0] > today]
    day = _projected_day(remaining, rate, today, future)
    if day is None:
        return Outlook.NOT_ON_COURSE, None, None
    return Outlook.PROJECTED, day, None


def _day_reached(
    spent_line: Sequence[tuple[date, Decimal]],
    recovered_line: Sequence[tuple[date, Decimal]],
) -> date | None:
    """The last day recovered caught up with spent, having been behind it."""
    spent_at = dict(spent_line)
    recovered_at = dict(recovered_line)
    spent = recovered = Decimal(0)
    reached: date | None = None
    behind = False
    for day in sorted(spent_at.keys() | recovered_at.keys()):
        spent = spent_at.get(day, spent)
        recovered = recovered_at.get(day, recovered)
        if recovered < spent:
            behind = True
        elif behind:
            reached, behind = day, False
    return reached


def _last_whole_year(
    savings: Sequence[MonthSaving], today: date
) -> list[MonthSaving] | None:
    """The twelve whole calendar months before today's, where all were worked out.

    `None` where the saving does not yet reach back over all twelve.
    """
    first = _first_of_month(today)
    for _ in range(_YEAR):
        first = _first_of_month(first - timedelta(days=1))
    year = [
        m
        for m in savings
        if m.first_day >= first and m.last_day < _first_of_month(today)
    ]
    if not year or year[0].first_day != first or len(year) < _YEAR:
        return None
    return year


def _projection_from(installation: Installation) -> date | None:
    """The day after the first twelve whole months of worked-out saving."""
    first = installation.saving_from
    if first is None:
        return None
    if first.day != 1:
        first = _first_of_next_month(first)
    return _years_after(first, 1)


def _projected_day(
    remaining: Decimal,
    rate: Decimal,
    today: date,
    payments: Sequence[tuple[date, Decimal]],
) -> date | None:
    """The day saving at `rate` a day, and the payments to come, cover `remaining`."""
    since = today
    for day, amount in sorted(payments):
        reached = _day_saved(remaining, rate, since)
        if reached is not None and reached <= day:
            return reached
        remaining -= rate * (day - since).days + amount
        since = day
        if remaining <= 0:
            return day
    return _day_saved(remaining, rate, since)


def _day_saved(remaining: Decimal, rate: Decimal, since: date) -> date | None:
    """The day saving at `rate` a day from `since` covers `remaining`."""
    if rate <= 0:
        return None
    days = int((remaining / rate).to_integral_value(rounding=ROUND_CEILING))
    if days > _LONGEST_PROJECTION_DAYS:
        return None
    return since + timedelta(days=days)


def _first_of_month(day: date) -> date:
    return day.replace(day=1)


def _first_of_next_month(day: date) -> date:
    return (day.replace(day=28) + timedelta(days=4)).replace(day=1)


def _years_after(day: date, years: int) -> date:
    """The same day `years` later, 28 February for a 29th in a common year."""
    try:
        return day.replace(year=day.year + years)
    except ValueError:
        return day.replace(year=day.year + years, day=28)
