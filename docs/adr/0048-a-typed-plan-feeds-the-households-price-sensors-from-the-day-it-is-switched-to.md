# ADR-0048: A typed plan feeds the household's price sensors from the day it is switched to

## Status

Accepted

HEA-307. Builds on ADR-0042 (the current plan is priced at the prices Paid is
priced at): this integration can now provide those prices. Leaves ADR-0042
standing for a household whose prices come from elsewhere.

## Context

Under ADR-0042 the prices have one home, the household's own price sensors, and
the current plan follows their recorded history. But the household builds those
sensors by hand and keeps them in step with its plan: a template per band, a
daily charge built as a grid source of its own, all rewritten on the day it
changes plan, while a typed copy of the same plan sits beside them in this
integration.

The daily charge is the hardest. The Energy Dashboard has none, so households
enter it as a pretend grid source whose meter ticks and whose price makes the
right euros. Working on the reference home's (HEA-308) met every trap: a meter
rising 1 a day adds 1 kWh a day to the grid totals; an Integration helper over a
price "per day" gives a unit of "EUR/dayd"; a meter reset by an automation at
midnight also reset on every restart, because the automation compared a UTC date
with a local one.

And a typed daily charge, or a fixed price, keeps no history: changing it changes
every period compared (ADR-0042, option 1).

## Decision

**A typed plan can feed one set of price sensors this integration provides,
from the start of a day the household chooses. The sensors follow its bands by
themselves, and their recorded statistics keep every past price across every
switch.**

1. **One set of sensors, following the plan the household is on.** Not a set per
   plan. A switch changes which typed plan feeds them:
   - **Import price** (per kWh, recorded as a mean): the price of the band in
     force, changing at every band boundary, on the plan's days, and on holidays
     from the plan's calendar. A plan at a market price follows its market sensor
     with the plan's adjustments.
   - **Export price** (per kWh, recorded as a mean): the export price of the price
     in force, the plan's own, or its market's.
   - **Daily charge cost** (money, a running total): the plan's daily charge
     accumulated as it is charged. The rate in force is shown on it.
   - **Daily charge meter** (energy, a running total): 0.001 kWh a day, never
     resetting, so the Energy Dashboard can carry the daily charge as a grid
     source of its own while adding next to nothing to the grid totals.

2. **History splits exactly at a switch.** Every value changes at 00:00 local on
   the day of the switch, and not a moment before or after. Every hour before it
   is recorded at the old plan's prices and daily charge, every hour from it at
   the new plan's, so a period across the switch is charged each plan for its own
   days, as the bills were. Tested: a switch at midnight leaves the day before
   costing exactly the old daily charge and the day of the switch exactly the new
   one, and the import price's recorded means either side of midnight at each
   plan's band. Checked live on the reference home at its first switch.

3. **The household points its prices at them once.** Its grid meters' price and
   the Energy Dashboard's import and export prices take the price sensors, and the
   Energy Dashboard gains one grid source: the meter, with the cost as its cost
   statistic. The current plan then follows them as ADR-0042 says, its daily
   charge following that source's recorded cost. This integration says what to
   point where; it never edits the Energy Dashboard itself, which stays the
   household's (ADR-0030).

4. **Carrying the history in.** Opting in would otherwise leave every period
   before it without prices, since the current plan reads the new sensors'
   history. So when it opts in, the household chooses the sensors and the
   standing-charge source it used before, and their recorded history is written
   behind the new ones: each hour's mean price for the price sensors, each hour's
   cost for the daily charge, joined to the live rows without a step. The steps
   are rehearsed first on the reference home's own data (HEA-308), on helpers
   nothing uses.

5. **A switch takes effect from the start of a day the household chooses**,
   today or later, never backdated: what was charged before is recorded, and is
   not rewritten. A switch waiting for its day shows on the plan and can be
   cancelled. Each switch is kept, so the plans the household has been on can be
   told.

6. **Plans the household has been on are badged, and nothing is hidden.** "Your
   plan since 24 Nov", "Your plan until 23 Nov": the old plan stays a comparison
   row, answering what staying would have cost.

7. **A plan can be archived** from its own form: left out of the table and the
   `compare_plans` action, the card saying in one line how many are not shown,
   and brought back by clearing it. The plan feeding the sensors cannot be
   archived.

8. **A plan with an allowance cannot be switched to yet.** Its price depends on
   how much has been used, not on the clock, which these sensors cannot follow;
   the switch says so. The comparison still prices it exactly. Following usage
   live is HEA-309.

### Rejected

- **A set of sensors per plan.** A switch would mean repointing the Energy
  Dashboard, and history would be split across plans. Revisit if a real need
  appears, with that history cost.
- **Switching immediately only.** A switch due overnight would wait for someone to
  press it, and the hours before would be priced at the old plan.
- **Backdating a switch.** It would rewrite statistics already recorded and
  already shown.
- **Editing the Energy Dashboard on the household's behalf.** It is the
  household's, and a wrong guess would price its real meters wrongly.
- **A daily charge sensor in money per day only**, leaving the meter and the cost
  to each household: every household would meet HEA-308's traps.
- **Archiving from the card.** A card cannot open the plan's settings robustly
  (HEA-295).

## Consequences

- A household that switches through this integration keeps one set of sensors for
  good, and changing plan is one choice made ahead of time.
- A typed daily charge fed through the sensors is recorded as it is charged, so
  ADR-0042's gap (option 1) closes for every plan switched to.
- Four entities are added, created only when the household opts in.
- The reference home moves once, from its old standing charge and price sensors
  straight to these, carrying the history. The helpers built for HEA-308 are a
  rehearsal only, and are deleted afterwards.

## Amendment, 2026-11-22: one list of the plans the household has been on

From HEA-307, after HEA-311 (1.7.1) and GitHub discussions 58 and 63. The
decision above stands. Point 5's record of each switch becomes the one list of
which plan the household was on from which day, and it also prices the history
of a household that never uses these sensors.

- **One list of periods**, each a typed plan and the day it started, held by the
  current plan. The first has no start: it covers everything before the next. A
  switch made here adds a period from its day; a household gives past periods by
  hand. The badges (point 6), which plan feeds the sensors today, and the
  history below all read this list. There is never a second one.
- **Past periods fill gaps only.** Where the current plan's price sensors, ours
  or the household's own, have no statistics for an hour (ADR-0043's 2026-11-21
  amendment), that hour is priced at the plan of the period it falls in, on its
  local day, with that plan's holidays. Where the sensors have statistics, they
  win: that is what was charged. The sensors themselves are never backdated
  (point 5 stands).
- **Only a plan priced by the clock** can be a period's plan, as before. A period
  whose plan cannot price an hour, or no longer exists, leaves the current plan
  unpriced for that hour, naming its sensor.
- **It replaces Price history from.** 1.7.1's one plan becomes the first period,
  on the next start, so nothing is entered twice.
- **Whatever feeds the prices.** A household that keeps its own sensors, or uses
  another integration's, gives the same list; nothing here assumes this
  integration's sensors.
- **Built first,** before the sensors, as it is useful to every household and
  everything else in this decision reads it.

## Amendment, 2026-12-02: a fifth sensor, what export has been paid

From HEA-331. The decision above stands; point 1's set gains one sensor.

A plan capping export at each month's energy cost (ADR-0040) cannot be told to
the Energy Dashboard by the export price: whether a kWh is paid depends on what
the rest of the month imports. So the Energy Dashboard credited export the bill
would not pay.

- **Export compensation** (money, a total): what the plan in force has paid for
  export, for the Energy Dashboard's "entity tracking the total compensation".
  Each move of the household's grid meters is priced at the import or export
  price sensor above and added to the billing month, which pays export as the
  plan's cap allows, by the rule the comparison caps a month by.
- **For every plan**, capped or not, so a switch never means pointing the Energy
  Dashboard elsewhere, as point 1 keeps one set of sensors for the same reason.
- **A switch starts a new billing month** on the day of the switch, and nothing
  carried on the old plan passes to the new one.
- **It can go down.** An hour the market pays to import lowers the month's cap,
  and one it charges to export lowers the credit. A household losing money is
  shown it, rather than the fall being held back and paid off later.
- **It carries on across a restart**, with the month in progress and where each
  meter stood, so what the meters moved meanwhile is counted in one step at the
  price in force when it is back.
- The export price sensor is unchanged: a battery planner reads it (HEA-327).
