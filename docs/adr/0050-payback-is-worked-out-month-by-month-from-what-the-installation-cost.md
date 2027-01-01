# ADR-0050: Payback is worked out month by month from what the installation cost

## Status

Accepted

HEA-242. Builds on ADR-0047 (the installation saving is returned by an action,
not kept as a sensor) and HEA-306 (the plan a household would be on without its
installation).

## Context

A household with panels or a battery wants to know whether the installation has
paid for itself, and when it will. Discussion 58 asked for it, and the reference
home needs it: its panels and battery were bought at different times, with a
grant towards one and a yearly property tax reduction for some years.

Since HEA-306 the plan comparison says what the installation saved over any
period: the plan the household would be on without it, buying everything from
the grid, less what the current plan actually cost. That is the saving payback
needs. The plan was to build payback in BatteryLedger, a community integration
that already reads that figure. Its maintainer did not take up the offer of the
changes it lacked, so payback is built here.

Most installations are older than the statistics Home Assistant keeps, and
backfilling figures never computed was cancelled (Epic 7).

## Decision

**Payback compares what the installation cost with what it has recovered. The
costs are entered as entries of their own, the saving is the plan comparison's,
worked out a month at a time, and the answer is given on demand, as the plan
comparison's is.**

1. **What the installation cost is a list, not a figure.** Each entry is a
   subentry of its own, like a plan or a bill, of one of four kinds:
   - **a cost**, on the day it was paid;
   - **a grant**, which lowers what was spent on the day it was paid, rather
     than counting as recovered, so recovered stays what the installation
     itself saved;
   - **a yearly rebate**, an amount a year for some years, which counts as
     recovered in full on each payment's day, as the household's own records
     show it;
   - **what was recovered up to a day**, at most one, from the household's own
     records, for the years before the statistics reach.

   A battery bought after the panels are paid for starts the climb again.

2. **The saving is the plan comparison's, a month at a time.** From the day
   after any typed amount, or from the first cost, to today. A month is the
   largest statistics read a household with years of history can safely make
   (HEA-310), and each month is a point on the card's chart.

3. **A month that cannot be worked out says why.** It is not counted as
   saving nothing. The reasons are no plan marked as the one without the
   installation, no statistics for the month, or a plan that could not be
   priced.

4. **The projection waits for a year.** It goes by the last twelve whole
   months' saving, as a rate a day, with the rebate payments still to come on
   their days. A summer alone would promise payback far too soon. It is not
   made where any of those months could not be worked out, and beyond fifty
   years it says the installation is not on course to pay for itself. It is
   labelled as an estimate from the household's own figures, which knows
   nothing of price changes, wear or repairs to come.

5. **Answered on demand, not kept in a sensor.** The saving is recomputed from
   inputs that change after the fact, as ADR-0047 found, so a sensor's history
   would go stale. The card asks over a websocket command.

### Rejected

- **Building payback in BatteryLedger.** Offered on 26 November and not taken
  up. Waiting on a project HEA does not control would leave the reference home
  without it.
- **One total cost.** It cannot follow an installation that grows, and a
  second battery bought later would read as paid for already.
- **A grant counted as recovered.** The totals come out the same, but recovered
  would stop being what the installation earned, and households and installers
  quote cost net of grants.
- **A rebate spread through each year.** It is smoother, but the figure on any
  day would match nothing the household was paid.
- **Every month read in one go.** A home with years of statistics froze Home
  Assistant once (HEA-310).

## Consequences

- A household enters costs where it enters plans and bills, and the payback
  card appears on the summary once one exists.
- Each card load reads the statistics month by month back to the first cost. A
  home with many years of history waits longer for the card than for the
  others. If that proves slow, finished months can be kept between loads,
  cleared whenever the entry changes.
- Without a plan marked as the one without the installation, nothing is saved
  and the card asks for it.
- No entry is read by the accounting, so adding or correcting one reloads
  nothing.

## Amendment, 2026-12-16: the current plan measures it unless another is marked

From HEA-341. Marking a plan as the one without the installation asked every
household with generation or a battery to keep a plan they are not on up to
date. Few would, and a plan typed once and left reads further from any real
price each year, until its saving means nothing.

The saving is now measured against the current plan, buying everything from
the grid, where no plan is marked. The current plan follows the prices the
household actually pays, so the measure stays current with no upkeep. It leaves
out what choosing a plan that suits the installation saved, which is why
marking another plan is still offered. A marked plan, archived or not, still
measures it.

This applies to the plan comparison's installation saving (HEA-306) and to
payback alike, so the two never disagree. Each says which plan it measured
against, and whether it was the current one. Payback now asks for a plan only
where the home has no current plan at all.

## Amendment, 2027-01-01: the projection is a line, and is shown to the month

From HEA-351. The engine returns the projection as a line from today's recovered
total to the day it reaches what was spent, with a step at each rebate payment
still to come. The projected day is that line's last, so the chart and the date
cannot disagree. Spent is held level beyond today, because a cost still to come
is one nobody has entered.

The card names the month rather than the day, since a day claims more than an
estimate can know. It counts the years from the first cost, which is where
payback has always started, so a battery bought later lengthens the wait rather
than restarting the count. When there is no date, it leads with the share
recovered and says why.

## Amendment, 2027-01-01: finished months are kept between loads

From HEA-353. Payback took 8 to 10 seconds on the reference home at every load,
for 31 months, and a repeat was no faster than the first. Each month that
passed would have added about a third of a second.

A finished month's saving is now kept in memory. A month is finished once it
has been over for a day and Home Assistant has dropped its 5-minute statistics,
because its figure can move slightly when they go. A month with no answer is
never kept, so it is answered as soon as its history arrives. The months are
worked out a few minutes after a start, so the first load rarely waits for them.

A kept month is given only while what it came from is as it was:

- **The plans, the meters and the prices followed**, and what is read from
  states rather than statistics: each price's unit, each daily charge's figure,
  and whether each holiday calendar can answer. Those are not all known while
  Home Assistant starts, and a month priced without them must not be kept as if
  they had been. Any of them changing works every month out again. A device, a
  bill or an installation cost changes none of them.
- **Each meter's running total as the month opened and closed**, read at every
  load. A correction in Developer Tools moves them, so it still shows at once.
- **The statistics this integration writes itself.** Clearing a period,
  resetting the totals and carrying history in each forget every month, once
  the recorder has written what was queued.

Three changes leave all of those as they were, and show only after a restart: a
price's recorded history rewritten by something else, a past holiday added to
the calendar, and energy moved from one hour to another of the same month.

Keeping the months on disk was rejected. They would survive a restart, but so
would anything those checks missed, and every release that prices differently
would have to remember to drop them.
