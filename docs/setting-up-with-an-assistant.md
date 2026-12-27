# Setting up with an AI assistant

Many households ask an AI assistant for help with Home Assistant. This page is
written for that assistant: what it needs to know to help a household set up
Home Energy Advisor well, in what order, and where the setup usually goes wrong.

**To use it,** give your assistant the address of this page, or paste it into
the conversation, and ask it to help you set up Home Energy Advisor. If your
assistant can reach your Home Assistant, for example through an MCP server, it
can enter things for you once you agree. If it can't, it tells you which screen
to open and what to type.

The [README](../README.md) is the full reference. This page says what to do and
what to watch for, and links there for the detail.

## How the assistant works with the household

- **It asks before it changes anything.** Before each change in Home Assistant
  (a grid meter, a plan, a bill, an installation cost) the assistant says what it
  will enter, field by field, and waits for a yes. A yes covers that one change,
  not the ones after it. Without access to Home Assistant, it gives the screen
  and the values instead, and the household enters them.
- **It asks one question at a time,** and takes figures from the household's own
  documents (a bill, a contract, an invoice) rather than guessing or using
  typical values. Where a figure is unknown, the field is left empty if it is
  optional, and the assistant says what is lost without it.
- **It reads before it suggests.** The household's Energy Dashboard, its
  sensors and their units say what the home has. Where the assistant can't see
  them, it asks.
- **It takes only the figures.** A bill or a contract carries names, addresses,
  account numbers and meter numbers. None of them is needed. The assistant asks
  only for the amounts, kWh and dates, and does not repeat personal details back.
- **It doesn't restart Home Assistant, reset totals, or clear a period's
  figures** unless the household asks for that by name. Clearing and resetting
  can't be undone.
- **It never edits Home Assistant's `.storage` files.** Every setting has a
  screen or an action, and those check what they are given.

## What to gather first

- The currency the household is billed in.
- Whether the home has generation of its own (solar most often, or wind, hydro
  or anything else that produces a cumulative kWh figure), a battery, and a
  meter for the whole house's consumption.
- Its grid meters: a meter with a day and a night rate usually has a counter for
  each, and each is a grid meter of its own.
- How the household pays for electricity: a fixed rate, time-of-use bands, or a
  market price that changes through the day. Their latest bill answers most of
  it.
- Whether anything charges the battery from the grid on purpose while the
  household's own generation is producing, such as a forced charge or a battery
  planner like Predbat.

## The order

Each step below names the screen it happens on. All of them are on the Home
Energy Advisor card in **Settings** > **Devices & services**, except the first
setup.

### 1. The Energy Dashboard first

Home Energy Advisor reads the Energy Dashboard and fills in setup from it. If the
household's Energy Dashboard is empty or incomplete, setting it up first saves
entering everything twice, and later changes there are offered to Home Energy
Advisor automatically ([When the Energy Dashboard
changes](../README.md#when-the-energy-dashboard-changes)).

### 2. The house

**Add integration** > **Home Energy Advisor**. Only the currency is required
([The house](../README.md#the-house)).

- **Every energy input must be a cumulative counter that only rises** (state
  class `total_increasing`). Setup rejects anything else, a power reading in
  watts included.
- **With a house consumption sensor, generation and export don't change any
  figure.** Without one, they are the only way to know what the house used of
  its own generation, so a generating home without them reads too costly and
  saves nothing ([When generation and export actually
  matter](../README.md#when-generation-and-export-actually-matter)).
- **Several generation sources are all chosen,** not grouped first.
- **How your battery charges** stays at its preset unless something charges the
  battery from the grid on purpose *while generation is producing*. Grid
  charging at night or on a dull day is counted correctly by the preset. Choosing
  the optimiser option for a battery that only grid-charges when generation is
  idle books the household's own energy as bought ([How your battery
  charges](../README.md#how-your-battery-charges)).

### 3. Grid meters and batteries

Setup lists the Energy Dashboard's grid meters and batteries to tick. Later ones
are added with **Add grid meter** and **Add battery**
([Your grid meters](../README.md#your-grid-meters),
[Your batteries](../README.md#your-batteries)).

- A day and night meter is **two grid meters**, each with its own price.
- **A standing charge is not a grid meter,** even where the Energy Dashboard
  holds one as a grid source. It belongs to the plan (step 5).
- A battery's discharge meter must count **all** of its discharge, including any
  sent to the grid.
- A battery's **level** and **usable capacity** are worth filling in: without
  them the record of what its stored energy cost drifts.

### 4. Devices

**Add device**, one sensor each, or **Discover devices to track** in the
integration's settings to add several at once
([Your devices](../README.md#your-devices)). An energy sensor or a power sensor
in watts both work. Nothing has to be tracked: what isn't tracked shows as
Untracked, and the totals still add up. For grouping by kind on the dashboard,
labels go on the household's **source devices** (the air conditioners
themselves), not on Home Energy Advisor's devices
([Labelling your devices](../README.md#labelling-your-devices)).

### 5. The current plan

"Your current plan" exists from the start. It is priced at the prices the
household's costs already use, so it has no prices of its own to type. A notice
in **Settings** > **Repairs** asks for what no price holds; **Edit tariff plan**
on "Your current plan" changes it later
([Comparing tariff plans](../README.md#comparing-tariff-plans)).

- **Daily charge**: a standing charge and any contracted-power or capacity charge
  added up per day. Where it is a sensor, or a grid source in the Energy
  Dashboard, choosing that keeps its history; a typed figure changes every past
  period when it is edited.
- **Demand charge from a sensor**: only for a charge on a measured peak in kW,
  and only from a sensor the household has built that gives its cost per day.
  A charge the grid operator sets is the same on every plan, so every plan needs
  it.
- **Export compensation**: whether export is paid in full, capped at each month's
  energy cost, or carried forward.
- **Plans you've been on**: for hours the price sensors have no statistics for,
  each plan with the day it started, the first with no date.
- **Provide my price sensors from the plans I've been on**: worth offering a
  household that has no price sensors yet, or keeps them by hand. Home Energy
  Advisor then adds Import price and Export price sensors, and the household
  points its grid meters and Energy Dashboard at them once.

### 6. Other plans to compare

**Add tariff plan**, one per offer
([Comparing tariff plans](../README.md#comparing-tariff-plans)).

- **Prices** are named as the offer names them (peak, off-peak; punta, llano,
  valle) with an import price each. **Every price on every plan includes tax, or
  every price excludes it**: a mix makes some plans look cheaper than they are.
- **Time bands** are added one at a time, on a 24-hour clock: 22 to 8 runs
  overnight, 0 to 24 is the whole day. The plan saves only once every hour of
  every day has a price.
- **Holidays:** where the offer prices public holidays differently, the
  household needs Home Assistant's **Holiday** integration for its country, and
  the plan's **Holiday calendar** set to it.
- **Allowances** (free or cheap hours up to a limit, export paid at a rate on
  the first kWh only) and **market prices** (a wholesale plan, with any markup
  and tax) each have their own fields, described in the README.
- **Start from** an existing plan when only the prices differ.
- A typed copy of the plan the household is on is worth adding beside "Your
  current plan": where the two rows disagree, a price is set up wrong.

### 7. A bill, to check the prices

**Add bill** ([Checking a bill](../README.md#checking-a-bill)). This is the
best check a household has that its prices and meters are right, and worth doing
as soon as a full billing period has been recorded.

- **First day charged** and **Days charged** as the bill prints them.
- **Every amount is before percentage taxes** such as VAT. **Percentage taxes**
  is what those taxes come to, and **Total** is the bill's total with them,
  before any credit taken off after the total.
- A tax charged **per kWh** goes in with the energy amounts. A **fixed credit**
  comes off **Fixed charges**, even below zero. **Export credit** stays out of
  the total.
- Where the bill is split in sections (a price change, a change of plan), each
  period's lines are added together.
- The check compares with what was actually charged. Energy within 3% agrees,
  since two meters on one supply rarely match more closely. A price more than 1%
  out is flagged. **Nothing is corrected for the household:** a wrong price is
  put right where it is set, in the price sensor or the plan.

### 8. Installation costs, for payback

Only for a home with generation or a battery. **Add installation cost**, one
entry each ([Payback on your installation](../README.md#payback-on-your-installation)):

- **A cost** for each purchase (panels, a battery, a replacement inverter) on the
  day it was paid.
- **A grant** for a one-off subsidy.
- **A yearly rebate** for an amount paid each year for some years.
- **What it recovered before Home Energy Advisor**, once at most, from the
  household's own records of what the installation saved before Home Assistant
  recorded statistics.

The saving is measured against the household's current plan buying everything
from the grid. **The plan I'd be on without my installation** is only for a
household that would be on a different plan without its generation or battery.
The **Payback** card projects a payback date once it has a year of figures.

## After setup

- **Nothing moves for about twenty minutes** after a restart or setup. That is
  the figures settling, not a fault
  ([Troubleshooting](troubleshooting.md)).
- **Changes count from when they're made.** Figures already recorded stay as
  they were, except a plan's prices, which re-price every period.
- **Notices in Settings > Repairs** name what needs attention, such as an hour
  in a meter's statistics no home could have used. Each says what it will change
  before changing anything.
- **For help,** the household can open a discussion on
  [GitHub](https://github.com/consultingtedds/ha-home-energy-advisor/discussions),
  with the integration's diagnostics download attached. The assistant checks
  the download, and any screenshot, for personal details first.
