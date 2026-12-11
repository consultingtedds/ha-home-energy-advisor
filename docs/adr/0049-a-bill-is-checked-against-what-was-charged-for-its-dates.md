# ADR-0049: A bill is checked against what was charged for its dates

## Status

Accepted

HEA-298 (HEA-334, HEA-335, HEA-336). Builds on ADR-0042 (the current plan is
priced at what the household pays) and ADR-0048's 2026-11-22 amendment (the
plans the household has been on).

## Context

Every figure this integration shows is priced from the household's own prices,
so a wrong price is wrong everywhere and nothing says so. The reference home's
first prices were set from its supplier's website: the import price left out
the electricity tax, about 5% low on every period, and the standing charge ran
about 12% low. Both were found by hand, seven weeks after the first bill that
would have shown them. The bill is the one figure a household can trust.

A manual check has been possible since HEA-300: set the period to a bill's
dates and read the current plan's bill line by line. Done by hand against three
of the reference home's bills it needed tax arithmetic a household would not do
unaided, and it showed four things:

- **Meters disagree a little.** The household's grid meter read the bill's
  import within 2%, and its periods scattered by up to 2.4% either way, though
  the set-up was right.
- **Bills print prices before tax, sensors usually hold them after.** The two
  Spanish taxes fall on different parts of the bill.
- **A typed plan can agree with a bill while the figures do not.** The plan
  typed from the bill matched it to 0.1%, while the current plan, which follows
  the recorded prices, was 17% low for the month the prices were fixed in.
- **Export is often not on the bill it was exported in.** The reference home's
  bill credits the previous month's export, after tax.

Bills differ by country. Spain has one regulated layout for every supplier
(Resolución de 28 de abril de 2021). The UK and Australia add one rate of VAT or
GST to everything, and Australia leaves the feed-in credit out of it. Germany
and the Netherlands charge an energy tax per kWh, the Netherlands credits a
fixed yearly sum against it, and both send one real bill a year, with estimated
payments in between. US bills mix percentage taxes with per-kWh riders.

## Decision

**A household enters a bill, and it is checked against what this integration
charged for the same dates: the current plan's recorded prices, hour by hour.
Nothing is changed: the check says what disagrees, and the household fixes it
where it lives.**

1. **What a bill holds.** Its dates, of any length up to a year. Each price
   period's kWh and amount, the kWh optional, as some bills give none. The fixed
   charges. Its totals before and after percentage taxes. Optionally its
   export: the credit, from whichever bill pays it, and the kWh if given.

2. **Against what was charged, not a typed plan.** The check prices the bill's
   dates as the current plan does (ADR-0042): each hour at its recorded price,
   the daily charge as the current plan has it. Checking a typed plan would
   have passed the reference home's bill while every figure was wrong.

3. **Hours fall into the bill's periods by the clock.** Each hour is placed by
   the band the plan the household was on that day gives it (ADR-0048's
   2026-11-22 amendment), whatever its recorded price. The current plan's bill
   names its lines by matching prices to bands (HEA-330); a check cannot,
   because a wrong price matches no band. Where no plan with bands covers the
   dates, or the bill gives no kWh per period, the check compares the totals
   only.

4. **One tax factor, from the bill's own totals.** Total after percentage taxes
   divided by total before them, applied to every amount on the bill. On the
   reference home's three bills it lands within 0.1% of the exact arithmetic,
   with two taxes on different bases. It is exact where one rate applies to
   everything. It holds anywhere if three kinds of line go where they belong:
   - a tax or levy charged per kWh with the energy amounts;
   - a fixed credit, such as a yearly energy-tax credit, with the fixed charges,
     as an amount below zero (HEA-333);
   - an export credit in neither total, as it is checked on its own.

   Spread across the whole bill instead, a per-kWh tax would put the energy
   prices about 5% low and the fixed charges about 11% high, as large as the
   errors the check exists to find.

5. **What is compared, and how closely.**
   - **Energy:** each period's kWh, the bill against the household's grid
     meter. Within 3% it is meter accuracy, and said so.
   - **Prices:** each period's amount after the factor, per kWh, against what
     was charged per kWh for the same hours. The daily charges, per day, the
     same way. Beyond 1% the price is flagged, high or low. Each side divides
     its own money by its own kWh, so the meters' disagreement cancels out, and
     the factor's 0.1% leaves room to catch a 5% error.
   - **Price changes:** each day during the bill on which a period's recorded
     price changed. Both sides compare averages over the same hours, so a change
     part-way through needs no splitting, and a check that disagrees can say
     when the prices were put right.
   - **Totals**, and **export** where it was entered: its kWh and its price per
     kWh, apart.

6. **A bill is kept**, as a plan is (HEA-335). Its check is worked out again
   from the recorded data whenever it is shown, so a price fixed since shows on
   reopening only where the recorded prices changed.

### Rejected

- **Each tax entered with its rate and what it applies to.** Exact, but it asks
  for a model of each country's taxes, and the blended factor is already within
  0.1% of it.
- **Checking a plan the household chooses.** A typed plan has one price for the
  whole bill, so a correct bill straddling a price change would read as wrong,
  and a plan matching the bill says nothing about what was charged.
- **Placing hours by matching their price to a band.** A wrong price matches no
  band, so the hours the check most needs would be the ones it lost.
- **Splitting a bill at each price change.** Bills do not split their periods
  at a change, so neither side could be compared part by part.
- **Correcting a price from the bill.** A bill's figures are averages over its
  hours, and a household's prices live in its own sensors or plans, which are
  the household's to change.

## Consequences

- A household finds a wrong price on its first bill, rather than by chance.
- A bill is a new kind of entry under the integration. Its form is HEA-335, and
  the card's view of past bills HEA-336.
- The tolerances are first guesses from one home's bills. Revisit them, and the
  factor, when households report bills it reads wrongly.
- Built for the reference home's bill first; other countries' layouts are met
  as households report them.

## Addendum 2026-12-11: what a bill holds

Entering the reference home's first bill showed the totals before and after tax
asked for the same money twice: the total before tax is only the fixed charges
and the periods added up. So a bill now holds its **percentage taxes** and its
**total** in their place (HEA-335). The totals either side of the taxes are
added up from the parts, and the tax factor in point 4 is unchanged: the total
after tax over the total before it. The printed total is required, as the check
on the figures typed: where the parts miss it by more than rounding, the bill is
refused with both sums shown.

The export credit in point 1 is what the export during the bill's days earned,
wherever it is printed. A credit balance being spent, printed after a bill's
total, is not an export credit for any one bill's days, and is left out.
