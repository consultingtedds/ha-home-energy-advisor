"""Payback: what an installation cost, against what it has recovered (HEA-242).

Spent is every cost to date less every grant, each on its own day. Recovered is
what the household typed as recovered before the statistics reach, what the
installation saved each month since, and each yearly rebate payment on its day.
A projection needs twelve whole months of saving to go by, so that a summer
alone never promises payback too soon. The installations here are invented.
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal

from custom_components.home_energy_advisor.engine.payback import (
    Installation,
    MonthSaving,
    Outlook,
    Rebate,
    Spending,
    TypedRecovery,
    payback,
    rebate_payments,
    saving_windows,
)

PANELS = Spending(date(2025, 3, 10), Decimal("6200.00"))
BATTERY = Spending(date(2026, 4, 2), Decimal("4800.00"))
REGIONAL_GRANT = Spending(date(2025, 5, 20), Decimal("1500.00"))
# A property tax reduction: half the yearly tax, for three years.
TAX_REBATE = Rebate(date(2025, 9, 1), Decimal("180.00"), years=3)
BEFORE_TRACKING = TypedRecovery(date(2026, 6, 30), Decimal("910.00"))


def _months(first: date, last: date, saved: Decimal | None) -> list[MonthSaving]:
    """Each month from `first` to `last`, every one saving the same."""
    months = []
    year, month = first.year, first.month
    while (year, month) <= (last.year, last.month):
        start = max(first, date(year, month, 1))
        following = date(year + month // 12, month % 12 + 1, 1)
        end = min(last, date.fromordinal(following.toordinal() - 1))
        months.append(MonthSaving(start, end, saved))
        year, month = following.year, following.month
    return months


# When the saving is worked out


def test_saving_starts_on_the_first_costs_day() -> None:
    # Given - panels, then a battery a year later
    installation = Installation(costs=(BATTERY, PANELS))

    # When
    windows = saving_windows(installation, date(2025, 5, 14))

    # Then - month by month from the panels, today's month up to today
    assert windows == [
        (date(2025, 3, 10), date(2025, 3, 31)),
        (date(2025, 4, 1), date(2025, 4, 30)),
        (date(2025, 5, 1), date(2025, 5, 14)),
    ]


def test_saving_starts_the_day_after_what_was_typed_as_recovered() -> None:
    # Given - the saving before 30 June typed in
    installation = Installation(costs=(PANELS,), recovered=BEFORE_TRACKING)

    # When
    windows = saving_windows(installation, date(2026, 8, 3))

    # Then
    assert windows == [
        (date(2026, 7, 1), date(2026, 7, 31)),
        (date(2026, 8, 1), date(2026, 8, 3)),
    ]


def test_a_grant_alone_starts_nothing() -> None:
    # Given - a grant entered before the cost it paid towards
    installation = Installation(grants=(REGIONAL_GRANT,))

    # When / Then
    assert saving_windows(installation, date(2026, 1, 1)) == []


def test_nothing_is_worked_out_before_the_installation_was_bought() -> None:
    # Given - a battery entered ahead of its installation day
    installation = Installation(costs=(BATTERY,))

    # When / Then
    assert saving_windows(installation, date(2026, 3, 20)) == []


# Rebate payments


def test_each_years_rebate_is_paid_on_its_anniversary() -> None:
    # When / Then
    assert rebate_payments(TAX_REBATE) == [
        (date(2025, 9, 1), Decimal("180.00")),
        (date(2026, 9, 1), Decimal("180.00")),
        (date(2027, 9, 1), Decimal("180.00")),
    ]


def test_a_rebate_from_29_february_is_paid_on_28_february_after() -> None:
    # Given
    leap = Rebate(date(2028, 2, 29), Decimal("95.00"), years=2)

    # When / Then
    assert rebate_payments(leap) == [
        (date(2028, 2, 29), Decimal("95.00")),
        (date(2029, 2, 28), Decimal("95.00")),
    ]


# Spent and recovered


def test_spent_is_the_costs_to_date_less_the_grants() -> None:
    # Given - the battery not yet bought
    installation = Installation(costs=(PANELS, BATTERY), grants=(REGIONAL_GRANT,))
    today = date(2026, 1, 15)

    # When
    result = payback(installation, [], today)

    # Then
    assert result.spent == Decimal("4700.00")
    assert result.spent_line == (
        (date(2025, 3, 10), Decimal("6200.00")),
        (date(2025, 5, 20), Decimal("4700.00")),
    )


def test_recovered_adds_the_typed_amount_the_savings_and_rebates_paid() -> None:
    # Given - two months saved after the typed amount, one rebate paid
    installation = Installation(
        costs=(PANELS,),
        rebates=(TAX_REBATE,),
        recovered=BEFORE_TRACKING,
    )
    today = date(2026, 8, 20)
    savings = [
        MonthSaving(date(2026, 7, 1), date(2026, 7, 31), Decimal("96.40")),
        MonthSaving(date(2026, 8, 1), date(2026, 8, 20), Decimal("61.15")),
    ]

    # When
    result = payback(installation, savings, today)

    # Then - the 2026 rebate is not paid until September
    assert result.typed == Decimal("910.00")
    assert result.saved == Decimal("157.55")
    assert result.rebates_paid == Decimal("180.00")
    assert result.recovered == Decimal("1247.55")
    assert result.recovered_line == (
        (date(2025, 9, 1), Decimal("180.00")),
        (date(2026, 6, 30), Decimal("1090.00")),
        (date(2026, 7, 31), Decimal("1186.40")),
        (date(2026, 8, 20), Decimal("1247.55")),
    )


def test_a_month_that_could_not_be_worked_out_is_named_not_counted() -> None:
    # Given - March's saving could not be worked out
    installation = Installation(costs=(PANELS,))
    savings = [
        MonthSaving(date(2025, 3, 10), date(2025, 3, 31), None),
        MonthSaving(date(2025, 4, 1), date(2025, 4, 30), Decimal("88.00")),
    ]

    # When
    result = payback(installation, savings, date(2025, 4, 30))

    # Then
    assert result.saved == Decimal("88.00")
    assert result.unpriced == (date(2025, 3, 10),)


# The outlook


def test_a_year_is_needed_before_projecting() -> None:
    # Given - saving worked out from 10 March 2025
    installation = Installation(costs=(PANELS,))
    today = date(2025, 11, 5)
    savings = _months(date(2025, 3, 10), today, Decimal("60.00"))

    # When
    result = payback(installation, savings, today)

    # Then - March is part of a month, so the year runs April to March
    assert result.outlook is Outlook.TOO_SOON
    assert result.projection_from == date(2026, 4, 1)


def test_the_date_follows_the_last_twelve_months_saving() -> None:
    # Given - 4700 spent, 12 whole months saving 100.00 each
    installation = Installation(costs=(PANELS,), grants=(REGIONAL_GRANT,))
    today = date(2026, 4, 1)
    savings = _months(date(2025, 3, 10), today, Decimal("100.00"))

    # When
    result = payback(installation, savings, today)

    # Then - 14 months begun, 1400 recovered; 3300 left at 1200 over the
    # 365 days from April to March is 1004 days
    assert result.recovered == Decimal("1400.00")
    assert result.outlook is Outlook.PROJECTED
    assert result.payback_day == date(2028, 12, 30)


def test_rebates_still_to_come_bring_the_date_forward() -> None:
    # Given - the same, with a rebate's two remaining payments
    installation = Installation(
        costs=(PANELS,), grants=(REGIONAL_GRANT,), rebates=(TAX_REBATE,)
    )
    today = date(2026, 4, 1)
    savings = _months(date(2025, 3, 10), today, Decimal("100.00"))

    # When
    result = payback(installation, savings, today)

    # Then - 1580 recovered with September's payment. Of the 3120 left,
    # the two payments to come pay 360 on their days, and saving the rest
    # runs 322 days past the last of them
    assert result.recovered == Decimal("1580.00")
    assert result.payback_day == date(2028, 7, 19)


def test_the_projected_line_climbs_from_today_to_the_day_it_pays_back() -> None:
    # Given - 4700 spent and 1400 recovered, with no rebate to come
    installation = Installation(costs=(PANELS,), grants=(REGIONAL_GRANT,))
    today = date(2026, 4, 1)
    savings = _months(date(2025, 3, 10), today, Decimal("100.00"))

    # When
    result = payback(installation, savings, today)

    # Then
    assert result.projected_line == (
        (date(2026, 4, 1), Decimal("1400.00")),
        (date(2028, 12, 30), Decimal("4700.00")),
    )


def test_the_projected_line_steps_up_at_each_rebate_to_come() -> None:
    # Given - 1580 recovered, and 180.00 to come in September 2026 and 2027
    installation = Installation(
        costs=(PANELS,), grants=(REGIONAL_GRANT,), rebates=(TAX_REBATE,)
    )
    today = date(2026, 4, 1)
    savings = _months(date(2025, 3, 10), today, Decimal("100.00"))

    # When
    result = payback(installation, savings, today)

    # Then - 1200 over 365 days is 503.01 in the 153 days to September, and
    # 1200 in the year after it
    line = [(day, round(total, 2)) for day, total in result.projected_line]
    assert line == [
        (date(2026, 4, 1), Decimal("1580.00")),
        (date(2026, 9, 1), Decimal("2083.01")),
        (date(2026, 9, 1), Decimal("2263.01")),
        (date(2027, 9, 1), Decimal("3463.01")),
        (date(2027, 9, 1), Decimal("3643.01")),
        (date(2028, 7, 19), Decimal("4700.00")),
    ]


def test_the_projected_line_can_end_on_a_rebate() -> None:
    # Given - a year that saved nothing, and rebates that cover the cost alone
    installation = Installation(
        costs=(Spending(date(2025, 3, 10), Decimal("500.00")),),
        rebates=(TAX_REBATE,),
    )
    today = date(2026, 4, 1)
    savings = _months(date(2025, 3, 10), today, Decimal("0.00"))

    # When
    result = payback(installation, savings, today)

    # Then - the third payment takes 360.00 past the 500.00 spent
    assert result.outlook is Outlook.PROJECTED
    assert result.payback_day == date(2027, 9, 1)
    assert result.projected_line == (
        (date(2026, 4, 1), Decimal("180.00")),
        (date(2026, 9, 1), Decimal("180.00")),
        (date(2026, 9, 1), Decimal("360.00")),
        (date(2027, 9, 1), Decimal("360.00")),
        (date(2027, 9, 1), Decimal("540.00")),
    )


def test_a_month_not_worked_out_in_the_year_holds_the_projection() -> None:
    # Given - one month of the last twelve could not be worked out
    installation = Installation(costs=(PANELS,))
    today = date(2026, 4, 10)
    savings = _months(date(2025, 3, 10), today, Decimal("100.00"))
    savings[5] = MonthSaving(savings[5].first_day, savings[5].last_day, None)

    # When
    result = payback(installation, savings, today)

    # Then
    assert result.outlook is Outlook.UNPRICED


def test_an_installation_saving_nothing_is_not_on_course() -> None:
    # Given - a year that saved nothing
    installation = Installation(costs=(PANELS,))
    today = date(2026, 4, 1)
    savings = _months(date(2025, 3, 10), today, Decimal("0.00"))

    # When
    result = payback(installation, savings, today)

    # Then
    assert result.outlook is Outlook.NOT_ON_COURSE
    assert result.payback_day is None
    assert result.projected_line == ()


def test_paid_back_names_the_day_recovered_reached_spent() -> None:
    # Given - 1150 recovered before tracking, against a 1200 cost
    installation = Installation(
        costs=(Spending(date(2020, 6, 1), Decimal("1200.00")),),
        recovered=TypedRecovery(date(2026, 6, 30), Decimal("1150.00")),
    )
    today = date(2026, 8, 12)
    savings = [
        MonthSaving(date(2026, 7, 1), date(2026, 7, 31), Decimal("40.00")),
        MonthSaving(date(2026, 8, 1), date(2026, 8, 12), Decimal("15.00")),
    ]

    # When
    result = payback(installation, savings, today)

    # Then
    assert result.outlook is Outlook.PAID_BACK
    assert result.payback_day == date(2026, 8, 12)


def test_a_new_battery_starts_the_climb_again() -> None:
    # Given - panels paid back by the typed amount, then a battery bought
    installation = Installation(
        costs=(PANELS, BATTERY),
        recovered=TypedRecovery(date(2026, 3, 31), Decimal("6300.00")),
    )
    today = date(2026, 4, 20)
    savings = [
        MonthSaving(date(2026, 4, 1), date(2026, 4, 20), Decimal("70.00")),
    ]

    # When
    result = payback(installation, savings, today)

    # Then - 11000 spent, 6370 recovered, and no year to project from
    assert result.spent == Decimal("11000.00")
    assert result.recovered == Decimal("6370.00")
    assert result.outlook is Outlook.TOO_SOON
    assert result.projection_from == date(2027, 4, 1)
