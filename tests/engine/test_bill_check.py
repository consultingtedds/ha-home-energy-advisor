"""A bill checked against what was charged for its dates (ADR-0049).

The bill gives each price period's kWh and amount before percentage taxes, its
fixed charges, its percentage taxes and its total. What was charged is each
hour as the current plan priced it, placed in a period by the clock, with the
daily charges and the export. One tax factor, the bill's total after its taxes
over its total before them, brings the bill's amounts to the prices a
household's sensors hold.

Energy agrees within 3%, the meters' usual disagreement; prices and daily
charges within 1%, as each side divides its own money by its own kWh. The bills
here are invented, with the shapes bills are printed in.
"""

from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal

import pytest

from custom_components.home_energy_advisor.engine.bill_check import (
    Bill,
    BillDoesNotAddUpError,
    BillLine,
    Charged,
    ChargedHour,
    PriceChange,
    Verdict,
    check_bill,
)

FIRST_DAY = date(2026, 3, 1)
DAYS = 30

# A three-period bill as Spain prints it: each period's energy before tax, then
# power, the social bonus and meter rental as fixed charges, then two taxes on
# different parts of the bill, printed together, and the total.
THREE_PERIODS = Bill(
    days=Decimal(DAYS),
    lines=(
        BillLine("Punta", Decimal("7.43"), Decimal("38.50")),
        BillLine("Llano", Decimal("7.71"), Decimal("61.20")),
        BillLine("Valle", Decimal("19.12"), Decimal("248.30")),
    ),
    fixed=Decimal("34.90"),
    taxes=Decimal("18.70"),
    total=Decimal("87.86"),
)
FACTOR = Decimal("87.86") / Decimal("69.16")

# A household's grid meter reading the supplier's 1.5% low: well within what
# two meters disagree by.
METER = Decimal("0.985")


def _price_on_bill(line: BillLine) -> Decimal:
    """What the bill charged a kWh in a period, after tax."""
    assert line.kwh is not None
    return line.amount * FACTOR / line.kwh


def _hours(
    period: str | None, kwh: Decimal, price: Decimal, days: int = DAYS
) -> list[ChargedHour]:
    """A period's energy as charged: an even share each day, at one price."""
    return [
        ChargedHour(FIRST_DAY + timedelta(days=day), period, kwh / days, price)
        for day in range(days)
    ]


def _charged_as_billed(
    bill: Bill, meter: Decimal = METER, prices: dict[str, Decimal] | None = None
) -> Charged:
    """What a set-up whose prices match the bill charged, its meter as given."""
    hours = [
        hour
        for line in bill.lines
        for hour in _hours(
            line.name,
            (line.kwh or Decimal(0)) * meter,
            (prices or {}).get(line.name, _price_on_bill(line)),
        )
    ]
    return Charged(
        hours=tuple(hours),
        daily_charges=bill.fixed * FACTOR,
        export_kwh=Decimal(0),
        export_credit=Decimal(0),
    )


def test_the_tax_factor_is_the_bill_s_total_after_tax_over_before() -> None:
    # Given a bill whose taxes come to 18.70 on 69.16 before them
    # When it is checked
    check = check_bill(THREE_PERIODS, _charged_as_billed(THREE_PERIODS))

    # Then every amount on it is brought to after tax by the same ratio
    assert check.tax_factor == Decimal("87.86") / Decimal("69.16")


def test_the_totals_either_side_of_the_taxes_are_added_up_from_the_parts() -> None:
    # Given a bill of 34.26 in energy, 34.90 in fixed charges and 18.70 in taxes
    # When / Then its totals are those parts added up, nothing entered twice
    assert THREE_PERIODS.before_tax == Decimal("69.16")
    assert THREE_PERIODS.after_tax == Decimal("87.86")


def test_a_bill_whose_parts_do_not_add_up_to_its_total_is_refused() -> None:
    # Given a bill typed with one figure wrong: its parts come to 87.86
    # When it is made
    with pytest.raises(BillDoesNotAddUpError) as refused:
        Bill(
            days=Decimal(DAYS),
            lines=THREE_PERIODS.lines,
            fixed=Decimal("34.90"),
            taxes=Decimal("18.70"),
            total=Decimal("89.86"),
        )

    # Then it is refused, saying what the parts came to beside the total, so the
    # mistake can be found rather than checked with a factor that is off
    assert refused.value.parts == Decimal("87.86")
    assert refused.value.total == Decimal("89.86")


def test_a_total_rounded_to_the_cent_still_adds_up() -> None:
    # Given a bill whose total is its parts rounded to the cent
    # When it is made
    bill = Bill(
        days=Decimal(DAYS),
        lines=(BillLine("Punta", Decimal("7.434"), Decimal("38.50")),),
        fixed=Decimal("34.90"),
        taxes=Decimal("11.45"),
        total=Decimal("53.78"),
    )

    # Then it stands: a printed total is rounded, and that is no typing mistake
    assert bill.total == Decimal("53.78")


def test_a_set_up_matching_the_bill_agrees_on_every_period() -> None:
    # Given a set-up whose prices are the bill's, its meter 1.5% low
    charged = _charged_as_billed(THREE_PERIODS)

    # When the bill is checked
    check = check_bill(THREE_PERIODS, charged)

    # Then every period's energy is within meter accuracy and its price agrees
    assert [period.name for period in check.periods] == ["Punta", "Llano", "Valle"]
    for period in check.periods:
        assert period.energy is not None
        assert period.energy.verdict is Verdict.AGREES
        assert period.energy.difference == pytest.approx(Decimal("-0.015"), abs=1e-9)
        assert period.price is not None
        assert period.price.verdict is Verdict.AGREES
        assert period.price.difference == pytest.approx(Decimal(0), abs=1e-9)
    assert check.daily.verdict is Verdict.AGREES
    assert check.price_changes == ()


def test_a_price_five_percent_low_is_flagged_while_the_energy_agrees() -> None:
    # Given a set-up charging Punta 5% below the bill, as a price sensor missing
    # the electricity tax does
    punta = THREE_PERIODS.lines[0]
    charged = _charged_as_billed(
        THREE_PERIODS, prices={"Punta": _price_on_bill(punta) * Decimal("0.95")}
    )

    # When the bill is checked
    check = check_bill(THREE_PERIODS, charged)

    # Then Punta's price is flagged as low, and its energy still agrees
    flagged = check.periods[0]
    assert flagged.price is not None
    assert flagged.price.verdict is Verdict.HEA_LOW
    assert flagged.price.difference == pytest.approx(Decimal("-0.05"), abs=1e-9)
    assert flagged.energy is not None
    assert flagged.energy.verdict is Verdict.AGREES
    assert [p.price.verdict for p in check.periods[1:] if p.price] == [
        Verdict.AGREES,
        Verdict.AGREES,
    ]


def test_a_meter_reading_four_percent_high_is_beyond_meter_accuracy() -> None:
    # Given a meter reading 4% more than the supplier's, at the bill's prices
    charged = _charged_as_billed(THREE_PERIODS, meter=Decimal("1.04"))

    # When the bill is checked
    check = check_bill(THREE_PERIODS, charged)

    # Then the energy is flagged high on every period, and no price is, because
    # each side divides its own money by its own kWh
    assert {p.energy.verdict for p in check.periods} == {Verdict.HEA_HIGH}
    assert {p.price.verdict for p in check.periods if p.price} == {Verdict.AGREES}


def test_the_daily_charges_are_compared_per_day_after_tax() -> None:
    # Given a set-up whose daily charge runs 12% below the bill's fixed charges
    charged = _charged_as_billed(THREE_PERIODS)
    low = Charged(
        hours=charged.hours,
        daily_charges=THREE_PERIODS.fixed * FACTOR * Decimal("0.88"),
        export_kwh=Decimal(0),
        export_credit=Decimal(0),
    )

    # When the bill is checked
    check = check_bill(THREE_PERIODS, low)

    # Then the daily charge is flagged low, each side's per day
    assert check.daily.verdict is Verdict.HEA_LOW
    assert check.daily.bill == THREE_PERIODS.fixed * FACTOR / DAYS
    assert check.daily.difference == pytest.approx(Decimal("-0.12"), abs=1e-9)


def test_the_daily_charges_are_compared_over_the_days_that_were_charged() -> None:
    # Given a set-up matching the bill whose data missed one of the bill's days,
    # so it charged 29 days of the bill's 30
    charged = _charged_as_billed(THREE_PERIODS)
    short = Charged(
        hours=charged.hours,
        daily_charges=THREE_PERIODS.fixed * FACTOR / DAYS * 29,
        export_kwh=Decimal(0),
        export_credit=Decimal(0),
        days=Decimal(29),
    )

    # When the bill is checked
    check = check_bill(THREE_PERIODS, short)

    # Then the daily charge agrees: each side's per day is over its own days, so
    # a missing day is not read as a daily charge that is low
    assert check.daily.verdict is Verdict.AGREES
    assert check.daily.charged == pytest.approx(
        THREE_PERIODS.fixed * FACTOR / DAYS, abs=1e-20
    )


def test_a_fixed_credit_below_zero_is_compared_like_any_fixed_charge() -> None:
    # Given a bill whose yearly energy-tax credit outweighs its fixed charges,
    # entered as fixed charges below zero, and a set-up charging the same
    bill = Bill(
        days=Decimal(DAYS),
        lines=(BillLine("Normal", Decimal("85.20"), Decimal("310.00")),),
        fixed=Decimal("-19.40"),
        taxes=Decimal("13.82"),
        total=Decimal("79.62"),
    )
    charged = Charged(
        hours=tuple(_hours("Normal", Decimal("306.00"), _price_on(bill, 0))),
        daily_charges=bill.fixed * bill.tax_factor,
        export_kwh=Decimal(0),
        export_credit=Decimal(0),
    )

    # When the bill is checked
    check = check_bill(bill, charged)

    # Then the credit agrees as a daily charge below zero
    assert check.daily.verdict is Verdict.AGREES
    assert check.daily.bill < 0


def _price_on(bill: Bill, index: int) -> Decimal:
    """What `bill` charged a kWh on its line `index`, after its own tax."""
    line = bill.lines[index]
    assert line.kwh is not None
    return line.amount * bill.tax_factor / line.kwh


def test_a_bill_without_kwh_per_period_is_checked_on_its_totals() -> None:
    # Given a single-rate bill giving one amount and no kWh, with one rate of VAT
    bill = Bill(
        days=Decimal(DAYS),
        lines=(BillLine("Unit rate", Decimal("82.40")),),
        fixed=Decimal("15.30"),
        taxes=Decimal("4.89"),
        total=Decimal("102.59"),
    )
    charged = Charged(
        hours=tuple(_hours(None, Decimal("330.00"), Decimal("0.2622"))),
        daily_charges=Decimal("15.30") * bill.tax_factor,
        export_kwh=Decimal(0),
        export_credit=Decimal(0),
    )

    # When the bill is checked
    check = check_bill(bill, charged)

    # Then nothing is said per period or per kWh, and the totals are compared
    assert check.periods == ()
    assert check.energy is None
    assert check.price is None
    assert check.daily.verdict is Verdict.AGREES
    assert check.total.bill == Decimal("102.59")
    assert check.total.charged == (
        Decimal("330.00") * Decimal("0.2622") + Decimal("15.30") * bill.tax_factor
    )


def test_hours_in_no_period_are_checked_on_the_whole_bill_s_price() -> None:
    # Given a bill with kWh per period, and hours no plan with bands placed
    hours = [
        hour
        for line in THREE_PERIODS.lines
        for hour in _hours(None, (line.kwh or Decimal(0)), _price_on_bill(line))
    ]
    charged = Charged(
        hours=tuple(hours),
        daily_charges=THREE_PERIODS.fixed * FACTOR,
        export_kwh=Decimal(0),
        export_credit=Decimal(0),
    )

    # When the bill is checked
    check = check_bill(THREE_PERIODS, charged)

    # Then nothing is said per period, and the bill's average price agrees
    assert check.periods == ()
    assert check.energy is not None
    assert check.energy.verdict is Verdict.AGREES
    assert check.price is not None
    assert check.price.verdict is Verdict.AGREES
    assert check.price.bill == (
        sum((line.amount for line in THREE_PERIODS.lines), Decimal(0))
        * FACTOR
        / Decimal("348.00")
    )


def test_a_recorded_price_change_during_the_bill_is_named_by_its_day() -> None:
    # Given Valle charged 5% low for the first 25 days and at the bill's price
    # from the 26th, as a price fixed part-way through the bill is
    charged = _charged_as_billed(THREE_PERIODS)
    valle = _price_on_bill(THREE_PERIODS.lines[2])
    fixed_on = FIRST_DAY + timedelta(days=25)
    hours = tuple(
        hour
        if hour.period != "Valle" or hour.day >= fixed_on
        else ChargedHour(hour.day, hour.period, hour.kwh, valle * Decimal("0.95"))
        for hour in charged.hours
    )

    # When the bill is checked
    check = check_bill(
        THREE_PERIODS,
        Charged(hours, charged.daily_charges, Decimal(0), Decimal(0)),
    )

    # Then the day the price changed is named, and Valle's average is low
    assert check.price_changes == (PriceChange(fixed_on, "Valle"),)
    valle_check = check.periods[2]
    assert valle_check.price is not None
    assert valle_check.price.verdict is Verdict.HEA_LOW


def test_a_price_that_moves_through_the_bill_names_no_changes() -> None:
    # Given a market price, different every day of the bill
    line = BillLine("Market", Decimal("72.00"), Decimal("320.00"))
    bill = Bill(
        days=Decimal(DAYS),
        lines=(line,),
        fixed=Decimal("12.00"),
        taxes=Decimal("17.64"),
        total=Decimal("101.64"),
    )
    hours = tuple(
        ChargedHour(
            FIRST_DAY + timedelta(days=day),
            "Market",
            Decimal("320.00") / DAYS,
            Decimal("0.2178") + Decimal("0.01") * (day % 5 - 2),
        )
        for day in range(DAYS)
    )

    # When the bill is checked
    check = check_bill(bill, Charged(hours, Decimal("14.52"), Decimal(0), Decimal(0)))

    # Then no change is named: a price that moves all the time has no day it
    # was put right on
    assert check.price_changes == ()


def test_the_total_is_compared_with_the_energy_and_daily_charges_charged() -> None:
    # Given a set-up matching the bill, its meter 1.5% low
    charged = _charged_as_billed(THREE_PERIODS)

    # When the bill is checked
    check = check_bill(THREE_PERIODS, charged)

    # Then the total after tax is compared with energy and daily charges, export
    # apart, and agrees within meter accuracy
    energy = sum((hour.kwh * hour.price for hour in charged.hours), Decimal(0))
    assert check.total.bill == Decimal("87.86")
    assert check.total.charged == energy + charged.daily_charges
    assert check.total.verdict is Verdict.AGREES


def test_export_is_compared_by_its_kwh_and_its_price_apart() -> None:
    # Given a bill crediting 359.00 kWh at 5 c untaxed, and a meter reading
    # export 4.5% high at the same price
    bill = Bill(
        days=Decimal(DAYS),
        lines=THREE_PERIODS.lines,
        fixed=THREE_PERIODS.fixed,
        taxes=THREE_PERIODS.taxes,
        total=THREE_PERIODS.total,
        export_credit=Decimal("17.95"),
        export_kwh=Decimal("359.00"),
    )
    charged = _charged_as_billed(bill)
    exported = Decimal("359.00") * Decimal("1.045")
    with_export = Charged(
        charged.hours, charged.daily_charges, exported, exported * Decimal("0.05")
    )

    # When the bill is checked
    check = check_bill(bill, with_export)

    # Then its energy is flagged high and its price agrees
    assert check.export_energy is not None
    assert check.export_energy.verdict is Verdict.HEA_HIGH
    assert check.export_price is not None
    assert check.export_price.verdict is Verdict.AGREES
    assert check.export_credit is not None
    assert check.export_credit.verdict is Verdict.HEA_HIGH


def test_an_export_credit_without_kwh_is_compared_as_a_credit() -> None:
    # Given a bill showing only the credit used for export
    bill = Bill(
        days=Decimal(DAYS),
        lines=THREE_PERIODS.lines,
        fixed=THREE_PERIODS.fixed,
        taxes=THREE_PERIODS.taxes,
        total=THREE_PERIODS.total,
        export_credit=Decimal("17.95"),
    )
    charged = _charged_as_billed(bill)
    with_export = Charged(
        charged.hours, charged.daily_charges, Decimal("362.00"), Decimal("18.10")
    )

    # When the bill is checked
    check = check_bill(bill, with_export)

    # Then the credit is compared, and nothing is said per kWh
    assert check.export_credit is not None
    assert check.export_credit.verdict is Verdict.AGREES
    assert check.export_energy is None
    assert check.export_price is None


def test_a_bill_without_export_says_nothing_of_it() -> None:
    # Given a bill with no export on it
    # When it is checked
    check = check_bill(THREE_PERIODS, _charged_as_billed(THREE_PERIODS))

    # Then export is not compared
    assert check.export_credit is None
    assert check.export_energy is None
    assert check.export_price is None


def test_a_period_the_bill_charged_nothing_in_agrees_only_with_nothing() -> None:
    # Given a bill whose Punta used nothing, and hours charged in it all the same
    bill = Bill(
        days=Decimal(DAYS),
        lines=(
            BillLine("Punta", Decimal(0), Decimal(0)),
            BillLine("Valle", Decimal("19.12"), Decimal("248.30")),
        ),
        fixed=Decimal("34.90"),
        taxes=Decimal("14.60"),
        total=Decimal("68.62"),
    )
    hours = (
        *_hours("Punta", Decimal("2.00"), Decimal("0.24")),
        *_hours("Valle", Decimal("245.00"), _price_on(bill, 1)),
    )

    # When the bill is checked
    check = check_bill(
        bill,
        Charged(hours, bill.fixed * bill.tax_factor, Decimal(0), Decimal(0)),
    )

    # Then Punta's energy is flagged high with no proportion to give, and it has
    # no price on the bill to compare
    punta = check.periods[0]
    assert punta.energy is not None
    assert punta.energy.verdict is Verdict.HEA_HIGH
    assert punta.energy.difference is None
    assert punta.price is None


def test_a_period_neither_side_used_anything_in_agrees() -> None:
    # Given a bill whose Punta used nothing, and no hours charged in it
    bill = Bill(
        days=Decimal(DAYS),
        lines=(
            BillLine("Punta", Decimal(0), Decimal(0)),
            BillLine("Valle", Decimal("19.12"), Decimal("248.30")),
        ),
        fixed=Decimal("34.90"),
        taxes=Decimal("14.60"),
        total=Decimal("68.62"),
    )
    hours = tuple(_hours("Valle", Decimal("245.00"), _price_on(bill, 1)))

    # When the bill is checked
    check = check_bill(
        bill,
        Charged(hours, bill.fixed * bill.tax_factor, Decimal(0), Decimal(0)),
    )

    # Then Punta agrees: nothing on the bill, nothing charged
    assert check.periods[0].energy.verdict is Verdict.AGREES


@pytest.mark.parametrize(
    ("days", "fixed", "complaint"),
    [
        (Decimal(0), Decimal("69.16"), "part of a day"),
        (Decimal(DAYS), Decimal(0), "above zero"),
    ],
)
def test_a_bill_no_factor_or_daily_charge_can_come_from_is_refused(
    days: Decimal, fixed: Decimal, complaint: str
) -> None:
    # Given a bill of no days, or with nothing before tax to take a factor from
    # When / Then it is refused
    with pytest.raises(ValueError, match=complaint):
        Bill(days=days, lines=(), fixed=fixed, taxes=Decimal(0), total=fixed)
