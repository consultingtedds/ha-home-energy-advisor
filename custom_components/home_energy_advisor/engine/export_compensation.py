"""What the current plan's export has been paid, as a running total (HEA-331).

The Energy Dashboard credits export by a price per kWh or by an entity tracking
the total compensation. A plan capping export at each month's energy cost cannot
be told by a price: whether a kWh is paid depends on what the rest of the month
imports. So the compensation is kept as a running total instead.

Each billing month pays its export credit, and on a carrying plan what earlier
months carried in, up to its energy cost so far, as `cap_month` pays a month in
the comparison. A month settles when the next begins. The total can go down: an
hour the market pays to import lowers the month's cap, and one it charges to
export lowers the credit, and a household losing money is shown it.

A month runs from the plan's billing day, or from the day the plan started if
that is later: a switch begins a new supplier's bill, and nothing carried on the
old plan is the new one's to pay.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import TYPE_CHECKING, Any

from .plan_pricing import ExportCap, billing_month_start, cap_month

if TYPE_CHECKING:
    from collections.abc import Mapping

    from .plan_pricing import CappedMonth


@dataclass(frozen=True)
class CompensatedPlan:
    """The plan export is paid under: which, since when, its cap and billing day.

    `started` is None for a plan the household has been on since before any
    other it gave.
    """

    plan: str
    started: date | None
    cap: ExportCap
    billing_day: int = 1

    def month_of(self, day: date) -> date:
        """The first day of the billing month `day` falls in, on this plan."""
        start = billing_month_start(day, self.billing_day)
        return max(start, self.started) if self.started else start


class ExportCompensation:
    """The running total of what export has been paid, month by month."""

    def __init__(self) -> None:
        """Nothing paid yet."""
        self._settled = Decimal(0)
        self._plan: str | None = None
        self._started: date | None = None
        self._month: date | None = None
        self._cap = ExportCap.NONE
        self._energy = Decimal(0)
        self._earned = Decimal(0)
        self._carried = Decimal(0)

    @property
    def total(self) -> Decimal:
        """Every settled month's pay, and the month in progress's so far."""
        return self._settled + self._this_month().paid

    def add(
        self,
        plan: CompensatedPlan,
        day: date,
        *,
        energy: Decimal = Decimal(0),
        earned: Decimal = Decimal(0),
    ) -> None:
        """Add an import's cost or an export's credit, on `plan`, on local `day`."""
        month = plan.month_of(day)
        same_plan = (plan.plan, plan.started) == (self._plan, self._started)
        if not same_plan or month != self._month:
            settled = self._this_month()
            self._settled += settled.paid
            self._carried = settled.carried if same_plan else Decimal(0)
            self._plan, self._started, self._month = plan.plan, plan.started, month
            self._energy = self._earned = Decimal(0)
        self._cap = plan.cap
        self._energy += energy
        self._earned += earned

    def _this_month(self) -> CappedMonth:
        return cap_month(self._cap, self._earned, self._energy, self._carried)

    def persisted_state(self) -> dict[str, Any]:
        """Everything a restart needs to carry on, as JSON-safe primitives."""
        return {
            "settled": str(self._settled),
            "plan": self._plan,
            "started": self._started.isoformat() if self._started else None,
            "month": self._month.isoformat() if self._month else None,
            "cap": self._cap.value,
            "energy": str(self._energy),
            "earned": str(self._earned),
            "carried": str(self._carried),
        }

    def restore(self, data: Mapping[str, Any]) -> None:
        """Carry on from what `persisted_state` wrote."""
        self._settled = Decimal(data["settled"])
        self._plan = data["plan"]
        self._started = _date(data["started"])
        self._month = _date(data["month"])
        self._cap = ExportCap(data["cap"])
        self._energy = Decimal(data["energy"])
        self._earned = Decimal(data["earned"])
        self._carried = Decimal(data["carried"])


def _date(value: str | None) -> date | None:
    return date.fromisoformat(value) if value else None
