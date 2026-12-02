"""What the current plan's export has been paid, as a running total (HEA-331).

The Energy Dashboard credits export by a price per kWh, or by an entity tracking
the total compensation. A plan that caps export at each month's energy cost
cannot be told by a price, so its compensation is kept as a running total: each
billing month pays its export credit up to its energy cost so far, the carried
excess too on a plan that carries it, and the month settles when the next
begins.
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal

from custom_components.home_energy_advisor.engine.export_compensation import (
    CompensatedPlan,
    ExportCompensation,
)
from custom_components.home_energy_advisor.engine.plan_pricing import ExportCap

APRIL = date(2026, 4, 10)
MAY = date(2026, 5, 10)


def on(cap: ExportCap, *, billing_day: int = 1) -> CompensatedPlan:
    """The plan "flat", on since always, capped as `cap` says."""
    return CompensatedPlan("flat", None, cap, billing_day)


def test_a_plan_without_a_cap_pays_every_kwh_exported() -> None:
    # Given
    compensation = ExportCompensation()

    # When - 5.00 earned in a month whose energy cost 2.00
    compensation.add(on(ExportCap.NONE), APRIL, energy=Decimal(2), earned=Decimal(5))

    # Then
    assert compensation.total == Decimal(5)


def test_a_monthly_cap_pays_export_as_far_as_the_months_energy_cost_so_far() -> None:
    # Given - a capped month exporting 3.00 before anything is imported
    compensation = ExportCompensation()
    plan = on(ExportCap.MONTHLY)
    compensation.add(plan, APRIL, earned=Decimal(3))
    first = compensation.total

    # When - 2.00 of import follows
    compensation.add(plan, APRIL, energy=Decimal(2))

    # Then - nothing paid until there was energy to offset, then that energy
    assert first == Decimal(0)
    assert compensation.total == Decimal(2)


def test_a_monthly_cap_loses_the_excess_when_the_next_month_begins() -> None:
    # Given - April paid 2.00 of its 3.00
    compensation = ExportCompensation()
    plan = on(ExportCap.MONTHLY)
    compensation.add(plan, APRIL, energy=Decimal(2), earned=Decimal(3))

    # When - May earns 1.00 against 5.00 of energy
    compensation.add(plan, MAY, energy=Decimal(5), earned=Decimal(1))

    # Then - April's 1.00 over its cap is gone
    assert compensation.total == Decimal(3)


def test_a_carried_cap_pays_the_excess_against_the_next_months_energy() -> None:
    # Given - April paid 2.00 of its 5.00, carrying 3.00
    compensation = ExportCompensation()
    plan = on(ExportCap.CARRIED)
    compensation.add(plan, APRIL, energy=Decimal(2), earned=Decimal(5))

    # When - May imports 6.00 and exports nothing
    compensation.add(plan, MAY, energy=Decimal(6))

    # Then - the 3.00 carried is paid in May
    assert compensation.total == Decimal(5)


def test_a_carried_cap_pays_the_carried_excess_as_the_months_energy_allows() -> None:
    # Given - 3.00 carried into May
    compensation = ExportCompensation()
    plan = on(ExportCap.CARRIED)
    compensation.add(plan, APRIL, energy=Decimal(2), earned=Decimal(5))

    # When - May has imported only 1.00 so far
    compensation.add(plan, MAY, energy=Decimal(1))

    # Then - 1.00 of the carried 3.00 is paid, the rest still carried
    assert compensation.total == Decimal(3)


def test_a_month_runs_from_the_plans_billing_day() -> None:
    # Given - billed from the 15th: 2.00 of import on 14 April
    compensation = ExportCompensation()
    plan = on(ExportCap.MONTHLY, billing_day=15)
    compensation.add(plan, date(2026, 4, 14), energy=Decimal(2))

    # When - 3.00 exported on the 15th
    compensation.add(plan, date(2026, 4, 15), earned=Decimal(3))

    # Then - a new billing month, with no energy yet to offset
    assert compensation.total == Decimal(0)


def test_a_switch_starts_a_new_month_and_carries_nothing_over() -> None:
    # Given - 3.00 carried on the old plan by 10 April
    compensation = ExportCompensation()
    compensation.add(on(ExportCap.CARRIED), APRIL, energy=Decimal(2), earned=Decimal(5))
    switched = CompensatedPlan("new", date(2026, 4, 20), ExportCap.CARRIED)

    # When - the new plan's first day imports 6.00
    compensation.add(switched, date(2026, 4, 20), energy=Decimal(6))

    # Then - the old plan's month settled at 2.00, and its carried 3.00 is not
    # the new supplier's to pay
    assert compensation.total == Decimal(2)


def test_a_switch_starts_the_new_plans_month_on_the_day_it_starts() -> None:
    # Given - a new plan from 20 April, billed from the 1st, 2.00 of import on
    # the 20th
    compensation = ExportCompensation()
    switched = CompensatedPlan("new", date(2026, 4, 20), ExportCap.MONTHLY)
    compensation.add(switched, date(2026, 4, 20), energy=Decimal(2))

    # When - 3.00 exported on the 25th, the same part-month
    compensation.add(switched, date(2026, 4, 25), earned=Decimal(3))

    # Then
    assert compensation.total == Decimal(2)


def test_importing_at_a_negative_price_takes_the_total_down() -> None:
    # Given - 2.00 paid against 2.00 of energy
    compensation = ExportCompensation()
    plan = on(ExportCap.MONTHLY)
    compensation.add(plan, APRIL, energy=Decimal(2), earned=Decimal(5))

    # When - an hour the market pays 1.00 to import
    compensation.add(plan, APRIL, energy=Decimal(-1))

    # Then - the month's cap is lower, and the total says so
    assert compensation.total == Decimal(1)


def test_exporting_at_a_negative_price_takes_the_total_down() -> None:
    # Given
    compensation = ExportCompensation()
    plan = on(ExportCap.NONE)
    compensation.add(plan, APRIL, earned=Decimal(5))

    # When - an hour the market charges 1.00 to export
    compensation.add(plan, APRIL, earned=Decimal(-1))

    # Then
    assert compensation.total == Decimal(4)


def test_a_restored_total_carries_on_where_it_stood() -> None:
    # Given - 3.00 carried into May, and May begun, written and read back
    before = ExportCompensation()
    plan = on(ExportCap.CARRIED)
    before.add(plan, APRIL, energy=Decimal(2), earned=Decimal(5))
    before.add(plan, MAY, energy=Decimal(1))
    after = ExportCompensation()

    # When
    after.restore(before.persisted_state())
    after.add(plan, MAY, energy=Decimal(1))

    # Then - the same as if it had never stopped
    assert after.total == Decimal(4)
