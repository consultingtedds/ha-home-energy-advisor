# The dashboard

Home Energy Advisor ships its own Lovelace cards, and the integration serves
them. There is no HACS resource to add, no file to copy, and no device to name:
every card reads the tracked-device list from the integration, so adding or
removing a device changes what you see without you editing anything.

## Getting it

Three routes, depending on how much of your dashboard you want it to be.

### A dashboard of its own

**Settings → Dashboards → Add dashboard → Home Energy Advisor**, under
*Community dashboards*. The title, icon and url are filled in; press **Create**.

That gives you every card, laid out over your own devices on three tabs:

- **Summary**: the totals, cost over time, where the cost went, and, where they
  apply, self-sufficiency and what your installation earned.
- **Devices**: the table of what each device cost, the chart of it, and where
  each device's energy came from.
- **Tariffs**: the plan comparison, once you have entered a tariff plan.

The period you pick stays picked as you move between tabs. The dashboard is
generated each time the page loads rather than saved, so a device you add next
month appears without you touching it, and an upgrade brings the current layout
with it.

If you later want to change something, use Home Assistant's own **Take control**
(⋮ → Edit dashboard → ⋮ → Take control). That converts the generated layout into
ordinary cards which are then yours: rearrange, delete, mix with anything else.
Nothing is lost and nothing is locked.

### A page inside a dashboard you already have

Add a view, open **⋮ → Edit in YAML** on it, and replace its contents with:

```yaml
strategy:
  type: custom:hea
```

The same cards as the dashboard's three tabs, generated in the same way, on one
page inside your dashboard, since a single page cannot hold tabs of its own.
Home Assistant has no picker for view strategies yet, which is the only reason
this one needs YAML at all.

### Individual cards, anywhere

Every card is in the card picker under **Home Energy Advisor**. Add whichever
ones you want to any view you already have. Nothing needs configuring: a card
with no options shows every tracked device for whatever period the page's date
picker is set to.

Two of them are worth adding together with the rest:

- an **Energy date selection** card (Home Assistant's own) sets the period every
  HEA card on the page reads. Without one they fall back to the last 30 days.
- **Home Energy Advisor: Filter** narrows the whole page to a room, a floor, a
  label or a single device.

### If your dashboards are YAML files

None of the above applies: a dashboard defined by a file is edited as a file.
Add the cards, or the `strategy:` block above, to that file by hand.
[`dashboard-template.yaml`](dashboard-template.yaml) is a complete working
example to copy from.

## The cards

Every option is optional. Left alone, each card shows all tracked devices for
the page's selected period.

The pictures below come from a demo household, invented for the purpose. None
of the devices or figures belongs to anybody.

**If your only source is the grid**, with no solar, wind or other generation
and no battery, the cards show what was paid and leave out what cannot apply:
Would have paid could only repeat it and Saved could only be nought. The
generated dashboard also leaves out Energy sources and Self-sufficiency, since
every kWh came from the grid. Add generation or a battery and all of it comes
back, with nothing to change.

### Totals

![The totals card: what was paid, what it would have cost at grid price, and the saving](images/card-totals.png)

Paid, Would have paid, and Saved for the period. No options beyond the two
every card takes.

### Devices

![The device table: each device with its energy, cost, what it would have cost, its saving and an effective rate](images/card-devices.png)

Every device as a row, with energy, money, and the rate per kWh it worked out
at. The coloured edge, and the colour of each Paid figure, compare what was
paid with what the grid would have charged; hover or tap a coloured Paid
figure for the comparison in words. Would have paid and Could have earned are
in grey, because neither is money anyone paid.

`sort_by`: `actual_cost` (default), `cost_at_grid_price`, `cost_savings`,
`energy_used`

`hide_columns`: a list of any of `energy`, `change`, `range`,
`would_have_paid`, `saved`, `could_have_earned`, `rate`, for a narrower table
beside other cards. Device and Paid are always shown, and the others keep their
order. A hidden range moves behind Paid: tap a Paid figure to see it. Hiding a
column does not change the colours or the totals, which still come from every
figure. In the card's settings this is **Columns to hide**.

```yaml
type: custom:hea-devices-card
hide_columns:
  - range
  - would_have_paid
  - saved
  - could_have_earned
```

### Device costs

![A bar per device, dearest first, with the grid-price comparison drawn behind each bar](images/card-device-costs.png)

The same figures as a chart, dearest first. A device that cost more than grid
price draws below the axis.

`layout`: `auto` (default), `horizontal`, `vertical`

### Cost over time

![A bar for each hour of the period, showing what was paid against what it would have cost](images/card-cost-over-time.png)

The period broken into its own intervals, so you can see *when* the money went
rather than only how much.

### Energy sources

![A stacked bar per device showing how much of its energy came from the grid, from generation and from the battery](images/card-sources.png)

Where each device's energy came from: the grid, your own generation, or the
battery.

`sort_by`: `energy_used` (default), `energy_from_grid`,
`energy_from_generation`, `energy_from_battery`

### Cost distribution

![A flow diagram from the household through each floor and room to each device](images/card-distribution.png)

The total broken down by floor, then room, then device. Floors and rooms come
from Home Assistant's areas, via the source sensor you chose for each device.

A device you have nested inside another in the Energy Dashboard - an appliance
on a clamped circuit - is drawn under that circuit, wherever it stands, as Home
Assistant's own energy flow card draws it. The circuit shows everything on it,
and its own Untracked share is what is on it that nothing else measures.

`metric`: `cost` (default), `energy`; `layout`: `auto`, `horizontal`,
`vertical`; `group_by_floor`, `group_by_area`: both `true` by default. Turn both
off to see only what each device ran through.

### Self-sufficiency

![The self-sufficiency card, showing the share of the house that ran on its own generation](images/card-self-sufficiency.png)

What share of the house ran on your own electricity rather than the grid's.
Solar your battery stored and gave back later counts as your own, and the
headline says so beneath it. Battery energy charged from the grid does not, and
is shown on its own as **From battery (grid)**.

### What your installation earned

![What the installation earned: the generation, the battery and the exports, each with its share of the total](images/card-installation.png)

What your own generation, your battery and your exports earned over the period,
and their total:

- **Generation saved**: what the energy you generated and used yourself would
  have cost from the grid.
- **Battery saved**: what using stored energy saved over buying it when you used
  it, less what the battery lost along the way. It can be negative, if the
  battery lost more than it saved.
- **Exports earned**: what your Energy Dashboard records your exports as having
  earned, at the export price set there. Shown only if it has one.

These are for the whole home, measured against your current tariff, so the
filter does not narrow this card. It appears on the generated dashboard only if
you have generation or a battery. No options beyond the two every card takes.

### Payback

![Spent, recovered and still to recover, with a chart of spent and recovered over the installation's life](images/card-payback.png)

What your installation cost, against what it has recovered, over its whole
life:

- **Spent**: every cost to date, less every grant.
- **Recovered**: what it saved, worked out from your statistics, with what you
  entered as recovered before them and any rebates paid, each shown beneath.
- **Still to recover**, or, once it has paid for itself, how far it has gone
  beyond what it cost.

Below them, where it stands. Once it has paid for itself, the day it did. Until
then, after 12 whole months of saving, the day it is projected to, at the last
12 months' rate with rebates still to come on their days. That is an estimate
from your own figures, and knows nothing of price changes, wear or repairs to
come. Before there is a year to go by, the card says when there will be.

The chart draws spent and recovered as two lines, each stepping on the day
something changed it. A battery bought after the panels have paid for
themselves shows as a step that starts the climb again.

What it saved is the plan comparison's: your current plan buying everything
from the grid, less what it cost, or, where you have ticked a plan as the one
you would be on without your installation, that plan buying everything from the
grid. The card says which. A month with no statistics is named rather than
counted as saving nothing.

The page's period does not change this card. It appears on the generated
dashboard's summary, after what your installation earned, once you have entered
a cost. Costs are entered from the integration, with **Add installation cost**;
the card only shows them. No options beyond the two every card takes.

### Compare tariff plans

![Four plans side by side, each with its import cost, daily charges, export income, total, its cost buying everything from the grid, and its difference from the current plan](images/card-plans.png)

What each tariff plan you have entered would have cost over the period, cheapest
first, as a table, beside **your current plan**. Your current plan is kept for
you and priced at the prices your costs are worked out at, each grid meter's and
your Energy Dashboard's export price, so it shows what you were actually charged,
across a change of plan too. For each plan:

- **What you pay and what you earn**: its import cost, with the average it came
  to per kWh beneath, its daily charges, and its export income. A home that only
  buys from the grid has nothing to export, so the export column is left out.
  Where a plan has a demand or capacity charge from a sensor, a **Demand
  charges** column shows it, blank for a plan without one and "No reading" where
  its sensor read nothing.
- **Its total**, and **the difference from your current plan**, as "€8.65
  cheaper" or "€2.55 dearer". What you pay is in red and what you earn in green,
  with no minus on a charge, as on a bill; a total in your favour says "€3.90 in
  credit". Until your current plan has its daily charge, it says "Not given yet"
  there and the differences are held, with a line pointing to the notice in
  **Settings** > **Repairs** that asks for it.
- **Buying everything from the grid**, where you have generation or a battery:
  what the plan would have cost with neither, and what your installation saves
  you on it. A demand charge is counted here too, so the saving leaves out what
  the installation saved by lowering your peak, and a note says so.

Where you have generation or a battery, a line above the table says what your
installation saved you over the period: your current plan buying everything
from the grid, less what you paid. Ticking another plan as **The plan I'd be on
without my installation** measures it against that plan instead, and the line
names it.

The plans you've been on carry a badge, such as "Your plan since 20 Nov" or
"Your plan until 19 Nov". A plan ticked **Archived** in its settings is left out
of the table, and the card says how many are hidden.

The average import rate is coloured from red at the plan's dearest price to green
at its cheapest, on the same scale as the device table's verdicts, so the greener
it is, the more of your import fell in the plan's cheap hours. Select a plan to
open its bill beneath it: the daily charges, each price with the kWh it charged
and what they cost, the import cost, the export, and the total, each matching its
column above. Set the period to a bill's dates to check your current plan against
it.

Every plan is priced the same way, at the electricity your meters recorded hour
by hour, and over the same hours: a stretch a price sensor or the grid meters
have no data for is left out of every plan, and a line above the table says which
and why, naming once every source that recorded nothing over the same hours. A
price sensor only your current plan follows is the exception: each hour of its
gaps is priced at the plan you were on that day, from **Plans you've been on**,
and a note beneath the table names them. So
your current plan's total is not Paid, which leaves daily charges out and is
worked out device by device, though both use the same prices. On a phone the table
keeps each plan's total and difference, and the bill still opens. The README's
*Comparing tariff plans* says how to enter a plan and what the comparison
assumes.

For the whole home, so the filter does not narrow this card. It appears on the
generated dashboard once you have entered a plan to compare, on a Tariffs tab of
its own: your current plan alone has nothing to be compared with. No
options beyond the two every card takes.

### Bills checked

![One bill checked: each figure's difference from the bill, the daily charges flagged](images/card-bills.png)

Every bill you have entered, checked against what Home Energy Advisor charged for
its dates, side by side: a column for each bill, newest first, headed by its
dates, and a row for each figure the bill gives. Each price period has its energy
and its price, followed by the daily charges, the total and any export. Reading
along a row shows whether a figure has stayed close bill after bill.

Each cell is how far what was charged is from the bill, such as "-0.6%". Hover
over or tap it to see both figures. A figure further out than a meter's accuracy
explains (3% for energy and totals), or more than 1% out for a price or the daily
charges, is marked **!** and shown in the warning colour. A figure a bill does not give is a dash.
Under the table, each bill's notes name it by its dates: a day Home Energy
Advisor's recorded price changed, hours left out because there was no data, or
why a bill could not be checked at all.

Each bill is checked afresh every time the page opens, so after you fix a price
or a meter the card shows the new result. Bills are added and changed from the
integration, with **Add bill**; the card only shows them.

The page's period does not change this card: each bill has its own dates. It
appears on the generated dashboard's Tariffs tab once you have entered a bill,
even with no plan to compare. No options beyond the two every card takes.

### Filter

![The filter control, a dropdown offering rooms, floors, labels and individual devices](images/card-filter.png)

Narrows every card on the page to a room, a floor, a label, or a single device.
One filter drives the whole page.

Two options every card accepts:

- `title` replaces the card's heading. Leave it out and the card names itself in
  your own language; set it to an empty string for no heading at all.
- `devices` limits the card to a list of device keys. Leave it out for all of
  them, which is almost always what you want, since the page filter is a better
  way to narrow things.

## The sensors behind it

Each tracked device exposes its figures as sensors named after the device; the
[README](../README.md#the-sensors-you-get) lists every one. The four the cards
lean on most:

| Sensor | Unit | Meaning |
| --- | --- | --- |
| `<device> Energy Used` | kWh | Energy the device used |
| `<device> Actual Cost` | currency | What it actually cost, after your own generation and battery |
| `<device> Cost at Grid Price` | currency | What it would have cost bought off the meter as used |
| `<device> Cost Savings` | currency | The difference between the two |

The cards say **Paid**, **Would have paid** and **Saved** for the three money
figures. The sensors keep the longer names because an entity name has to stand
alone in a template where a column heading does not (ADR-0018).

The remainder pseudo-device, **Untracked Energy Devices**, carries the same set
and is what makes the shares add up to your whole bill. The whole home carries
it too, as running totals.

Every one of these figures is recorded in Home Assistant's long-term
statistics, so any card that reads statistics can show a period of it without
these cards. For today's cost on a dashboard of your own, use Home Assistant's
**Statistic** card on `Whole Home Actual Cost` with the statistic type
**Change** and the period **Today**. The same works for any device or figure,
and for this week, this month or this year.

Period totals as sensors of their own are available too, for automations and
templates: turn on **Cycle totals** in the integration's options. They are off
unless you turn them on, cover `Energy Used`, `Actual Cost` and `Cost at Grid
Price` for each device and for Untracked, and add three helpers per device for
each cycle. The whole home has none, because its figure for any period is the
sum of the others and is already in the statistics.

Three more sensors name no device: `Unreconciled Energy`, and the whole-home
`Lowest Possible Cost` and `Highest Possible Cost`.

## What the figures do not know

The cards say this where it matters rather than hiding it here, but in one
place:

- **The cost range is a bound, not an error bar.** A meter that reports every 30
  to 90 minutes used its energy somewhere inside that span, and nothing in the
  data says where, so the cost is knowable only to a range. What is shown is the
  widest those readings allow, which is not a typical error (ADR-0016).

  On a wide screen Cost by device shows it as a **Paid (min-max)** column beside
  Paid. On a phone, where there is no room for it, it moves behind Paid: tap a
  **Paid** figure and the range appears beside it. To have one or the other
  everywhere, set **Show the cost range as** to **Its own column** or **A
  rollover on Paid** in the card's settings; **Automatic** is the default.

  **Paid is always what you paid.** If you export, a **Could have earned**
  column appears beside Saved: what the generation each device used could have
  earned had you exported it instead. It is money you did not receive, not money
  you paid, so it is never added into Paid - and on every row, Would have paid
  less Paid is the Saved beside it (ADR-0029). On a phone the column is left
  out to keep the table narrow, and the note under the table says so.

  The range covers only where the energy can actually have been. A slice where
  your house used almost nothing cannot have supplied a whole kilowatt-hour, so
  it is not priced as though it had.
- **Saved can be negative, and that is real.** Battery energy stored when
  electricity was expensive and used when it was cheap costs more than buying at
  the time. It is shown as a loss rather than floored at zero (ADR-0003).
- **Saved does not subtract the export you gave up.** Using your own generation
  instead of selling it costs you the export it would have earned, and Saved
  compares against the grid price rather than against that. The amount is
  published separately as **Forgone Export**, and Cost by device shows it in its
  own **Could have earned** column - so the comparison is available even though
  Saved does not make it for you.
- **Today's cost catches up rather than going backwards.** Energy your devices
  report before the house meter has accounted for it is held until its real
  price is known, so a figure read mid-hour can sit slightly low and rise later.
  It never falls (ADR-0006).
- **Unreconciled Energy should read zero.** It counts energy published that your
  house meter never accounted for. Any other reading is worth looking at, which
  is exactly what makes zero the useful default (ADR-0015).
- **Untracked Energy Devices is not a device.** It is everything the house used
  that no tracked device claimed, derived per interval rather than measured.
