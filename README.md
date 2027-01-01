# Home Energy Advisor

A Home Assistant integration that tells you what each device in your home cost
to run, what it would have cost on grid electricity alone, and how much your own
generation (for example: solar, wind or hydro) and battery saved you.

Home Assistant already shows you where your energy went. This shows you where
your money went.

![The Home Energy Advisor dashboard: cost summary, cost by device and where the energy came from](https://raw.githubusercontent.com/consultingtedds/ha-home-energy-advisor/main/docs/images/dashboard.png)

Having a problem? The
[troubleshooting page](https://github.com/consultingtedds/ha-home-energy-advisor/blob/main/docs/troubleshooting.md)
covers what most often looks wrong, and
[Troubleshooting and help](#troubleshooting-and-help) says where to ask if yours
is not there.

## Why you might want it

You can see on the Energy Dashboard that your house used 34 kWh yesterday. What
you cannot see is that 9 kWh of it was the tumble dryer, that it ran at seven in
the evening when your tariff was at its most expensive, and that moving it to
the middle of the afternoon would have cost you almost nothing, because your own
generation was covering more than the house was drawing.

Home Energy Advisor answers questions like:

- What did the dishwasher cost me this month?
- Which of my devices costs the most to run?
- How much did my own generation actually save me, in money rather than kWh?
- Is the washing machine cheaper overnight on my tariff, or in the middle of the
  day when the panels are producing?

It is most useful if you are on a dynamic or time-of-use tariff, or you generate
some of your own electricity, or both. It still works on a flat rate with no
generation: you get a straightforward per-device cost breakdown, and the savings
figures sit at zero because there is nothing to save against.

## What you need

- Home Assistant 2026.7 or newer.
- **A grid connection**, with your import price per kWh: a sensor, which dynamic
  tariff integrations provide, or on a fixed rate simply the rate itself.
- **A cumulative grid import energy sensor**, in kWh, Wh or any other energy
  unit Home Assistant uses. If you have set up
  the Energy Dashboard you already have one. A meter with a day and a night
  rate usually has one for each, and both can be added, each with its own price.
- **An energy or power sensor for each device you want to track.** Smart plugs,
  clamp meters and many appliances provide one. You do not need to track
  everything, or even most things - whatever you do not track is grouped into a
  single "Untracked" figure so the totals still add up.

Local generation, batteries and a whole-house consumption meter are all
optional. Generation means anything of your own that produces a cumulative kWh
figure - solar, wind, hydro - and several sources can be added together, as can
several batteries.

Off-grid homes are not supported: see
[What it does not do](#what-it-does-not-do).

## Installing

### Through HACS

[![Open your Home Assistant instance and open a repository inside the Home Assistant Community Store.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=consultingtedds&repository=ha-home-energy-advisor&category=integration)

The button opens Home Energy Advisor in HACS on your own Home Assistant. Select
**Download**, then restart Home Assistant.

Or find it yourself: it is in the HACS default store, so in **HACS**, search for
**Home Energy Advisor**, open it and select **Download**, then restart Home
Assistant. No custom repository is needed.

### Testing a pre-release

Before some releases there is a beta, such as `1.1.0b1`, for anyone willing to
try it on their own home first:

1. Go to **Settings** > **Devices & services** > **Entities** and search for
   **Home Energy Advisor pre-release**. It is a HACS switch, and it starts
   disabled: open it, select the cog, turn on **Enabled** and save.
2. Turn the switch on. HACS now offers Home Energy Advisor's betas as updates,
   the same way it offers releases.
3. Install the update and restart Home Assistant, as for any release.

When the release the beta led to comes out, HACS offers it to you as an
ordinary update. Install it, then turn the switch off to go back to releases
only.

**A beta moves forward, not back.** If it changes how the integration stores its
settings, an older release cannot read them, so the way off a beta is the
release that follows it rather than the one before. Tell us on GitHub how it
went, good or bad; that is what the beta is for.

### Without HACS

Download the source code archive from the
[latest release](https://github.com/consultingtedds/ha-home-energy-advisor/releases/latest),
copy the `custom_components/home_energy_advisor` folder from it into your Home
Assistant `config/custom_components` folder, and restart Home Assistant.

Take it from a release rather than from the main branch, which carries work
that has not been released. Upgrading means repeating the copy, which is the
main reason to use HACS instead.

There is nothing to install for the dashboard and cards. They are part of the
integration and Home Assistant serves them from it. No frontend repository, no
Lovelace resource, and nothing copied into `www`.

## Setting it up

Go to **Settings** > **Devices & services** > **Add integration** and search for
**Home Energy Advisor**.

If you use an AI assistant, [Setting up with an AI
assistant](docs/setting-up-with-an-assistant.md) is written for it: give it that
page, and it can walk you through each step below, or enter them once you agree.

### The house

![The house inputs step of the setup, with the currency, generation and house consumption filled in](https://raw.githubusercontent.com/consultingtedds/ha-home-energy-advisor/main/docs/images/setup-house-inputs.png)

The first screen asks about your house as a whole. **None of it is required
beyond the currency.** Every other field is optional, and the accounting adapts
to what you give it. Your grid meters and batteries come next, each on its own.

**The Energy Dashboard is the best place to enter your meters.** Whatever it
holds is filled in for you here, and if you change it there later, Home Energy
Advisor notices and offers you the change - see
[When the Energy Dashboard changes](#when-the-energy-dashboard-changes). What you
save here is still your own: you can choose different meters, and nothing
changes without you saying so.

| Input | Required | What to choose |
| --- | --- | --- |
| Currency | Yes | The currency your cost sensors report in, such as GBP or EUR |
| Local generation energy | No | Cumulative generation of your own, whatever the source |
| House consumption energy | No | Total household consumption, if you measure it directly |
| How your battery charges | Yes, preset | Mainly from spare generation, from the grid while you're generating, or only from your own generation - see below |

Every energy input has to be a cumulative counter that only rises, which is what
Home Assistant calls a `total_increasing` sensor. The setup screen rejects
anything else rather than quietly misreading it: costs are shared out in
proportion, so one wrong house-level input makes every device's figure wrong.

#### When generation and export actually matter

This is the part worth reading twice, because it decides whether two fields - the
generation here and the export meter on your grid meter - do anything at all for
you.

To work out what a unit of electricity cost, Home Energy Advisor has to know how
much of your own generation the house used rather than exported. There are two
ways to get there, and which one applies to you depends on a single input:

- **If you have a house consumption sensor**, generation used at home is
  whatever your house consumed minus what came from the grid and the battery.
  That is a subtraction, and it needs no generation or export figure at all. You
  can fill both fields in and nothing will change: with a house consumption
  sensor configured, a generation meter that goes offline entirely does not move
  a single figure.
- **If you do not have one**, generation and export are the only route: what the
  house used of your own energy is what you generated, less what went into the
  battery, less what went out to the grid. Leave them empty and a generating
  house is accounted as though everything came off the meter, so costs read too
  high and savings read as zero.

If you generate nothing of your own, leave both empty and forget about them.
Nothing is lost.

#### If you have more than one generation source

Choose them all. Plenty of houses have more than one source - two inverter
strings, or solar plus wind - and the generation field takes as many sensors as
you have, the way the Energy Dashboard takes several solar sources. If your
Energy Dashboard already lists them, setup fills them all in for you.

Each one is counted on its own and the results are added, so one of them
resetting never counts the others twice. While any one of them is unavailable,
generation is treated as unknown, exactly as a single generation sensor going
offline is: a part of your generation counted as if it were all of it would be
worse.

If you already combined them with a Group helper, that still works and there is
no need to change it.

#### How your battery charges

Your meters say how much came in from the grid, how much your own generation
made (solar panels, a wind turbine or anything else) and how much went into the
battery, but not where each one went. Usually that doesn't matter. It does in
the few minutes when all three happen together - the battery charging while the
house is also using the grid - and then the answer depends on why the battery
was charging:

- **Mainly from generation the house doesn't need, such as spare solar (most
  batteries).** In those minutes the house and the battery took turns: a kettle
  or an oven came on and the house drew from the grid, and the rest of the time
  the spare generation went into the battery. So the battery holds your own
  energy, and the grid ran the house. This is the preset, and it is also right
  for an inverter set to send generation to the battery first, which EcoFlow
  calls supply priority, and for a battery your generation feeds directly. **It
  still counts grid charging:** a charge at night or on a still or dull
  afternoon, with no generation beside it, is grid energy whatever you choose
  here, and so is anything the battery takes beyond what you generated. A
  battery on a cheap overnight or afternoon rate belongs here too.
- **From the grid while you're generating, by an optimiser or a forced
  charge.** Only if something charges your battery from the grid on purpose
  **while your generation is producing** - a forced charge in sunny hours, an
  app such as Predbat - so the grid energy went into the battery because of that
  charge, and the house kept its own generation. Choosing it for a battery that
  only grid-charges when your generation is idle books your own energy as
  bought: stored generation then reads close to nothing on the self-sufficiency
  card, and its value shows under Generation saved instead of under the battery.
- **Only from your own generation - grid charging is turned off.** The battery
  never takes grid energy at all, even in a moment when its meter runs ahead of
  your generation's.

It decides whether the energy in your battery cost what the grid charged or
nothing, and so what your devices are charged when the battery later runs them.
If you are not sure, leave the preset.

### Your grid meters

Each grid meter is entered on its own, with the same details the Energy
Dashboard holds for a grid source:

| Input | Required | What to choose |
| --- | --- | --- |
| Name | Yes | How the grid meter appears in Home Assistant |
| Grid import energy | Yes | Its cumulative import meter, in an energy unit such as kWh |
| Import price | One of these two | The sensor or Number helper holding its current price per kWh |
| Fixed import price | One of these two | Its price per kWh, if it never changes |
| Grid export energy | No | Its cumulative export meter |

![The grid meters step of the setup, listing a day and a night register from the Energy Dashboard, both ticked](https://raw.githubusercontent.com/consultingtedds/ha-home-energy-advisor/main/docs/images/setup-grid-meters.png)

If your Energy Dashboard has grid meters, setup lists them after the house
screen, each with its price, and you tick the ones to include. Tick none to
enter your own instead. To add one later, select **Add grid meter** on the Home
Energy Advisor card in **Settings** > **Devices & services**; a grid meter in your
Energy Dashboard that is not added yet is filled in for you.

**A meter with a day and a night rate is two grid meters.** Most of them publish
a counter for each rate, and the Energy Dashboard holds each as its own grid
source with its own price. Add both: the energy each one counts is priced at its
own rate, so a device run overnight is charged the night rate. With one counter
and one price, every kWh would be priced the same.

**A standing charge is not a grid meter.** The Energy Dashboard lets you price
a standing charge by declaring it as a grid source, and setup leaves any source
that is not counted in an energy unit out of its list. Home Energy Advisor prices the
energy your devices use, not your bill, so a daily fee has no place in it.

The export price is read from the Energy Dashboard, as before: what you are paid
for exporting is set there once.

### Your batteries

Each battery is entered on its own, with the same details the Energy Dashboard
holds for a battery system:

| Input | Required | What to choose |
| --- | --- | --- |
| Name | Yes | How the battery appears in Home Assistant |
| Battery charge energy | Yes | Cumulative energy charged into it |
| Battery discharge energy | Yes | Cumulative energy discharged from it - **all** of it, including any that went to the grid rather than to the house |
| Battery level | No | How full it is, as a percentage |
| Battery usable capacity | No | What it holds when full, in kWh |
| Battery usable capacity sensor | No | A sensor publishing the usable capacity your battery's own system works out, where it has one |

![The batteries step of the setup, listing the two batteries from the Energy Dashboard, both ticked](https://raw.githubusercontent.com/consultingtedds/ha-home-energy-advisor/main/docs/images/setup-batteries.png)

If your Energy Dashboard has batteries, setup lists them after the house screen,
filled in, and you tick the ones to include. To add one later, select **Add
battery** on the Home Energy Advisor card in **Settings** > **Devices &
services**; a battery in your Energy Dashboard that is not added yet is filled in
for you.

**Two or more batteries are counted as one.** Their meters are added together,
and how full they are is weighted by their capacities, which is how the Energy
Dashboard combines them too. One record is kept of what the energy stored in them
cost, since energy can move between them and the house cannot tell which battery
it came from.

#### Level and capacity, and why they are worth filling in

Battery energy is priced at what it cost to put in, so the integration keeps a
running note of how much is in your batteries and what it cost. It works that
out by watching energy go in and come out - and some energy never comes back
out. A battery gives up a few percent to heat on every round trip, so that note
drifts upwards, and it has no way of noticing.

Telling it how full each battery is, and how much it holds when full, lets it
correct that note against reality. Without them nothing breaks, and the drift
stays what it has always been; with them, what your battery energy is priced at
follows the last few days rather than the last few months. With several
batteries it needs both for every one of them.

The Energy Dashboard can hold both, so if yours lacks them, that is the best
place to add them. Then check the discharge meter as well: if it measures only
what the battery sent to the *house*, anything it sent to the grid is invisible
and adds to the same drift.

### Your devices

![Adding a tracked device, with a name and its energy sensor](https://raw.githubusercontent.com/consultingtedds/ha-home-energy-advisor/main/docs/images/setup-add-device.png)

Once the house is set up, add the devices you want costed. On the Home Energy
Advisor card in **Settings** > **Devices & services**, select **Add device**,
give it a name, and pick the one sensor that measures it.

That sensor can be either:

- **an energy sensor**, a cumulative counter in kWh, Wh, MWh or any other energy
  unit Home Assistant uses - any of them is fine, and a house with a mixture is
  fine, or
- **a power sensor** reading in watts, in which case Home Assistant's own
  Integral helper is created for you to turn it into energy. You do not have to
  set that up or maintain it.

There is also a **Discover devices to track** option in the integration's
settings menu, so you can add several at once. If you have listed devices in
the Energy Dashboard, those come first, already ticked and under the names you
gave them there; any it can't track are named with the reason. Below them are
the other energy and power sensors in your system that are not tracked yet. It
marks the ones that look like they are not really devices - a phone battery, a
generation forecast - because plenty of sensors carry an energy or power unit
without being an appliance.

![The discovery screen listing untracked energy and power sensors](https://raw.githubusercontent.com/consultingtedds/ha-home-energy-advisor/main/docs/images/discover-devices.png)

### Labelling your devices

The dashboard can narrow itself to a room, a floor, a label or a single device.

Rooms and floors need nothing from you. Home Energy Advisor reads the area of
the sensor you chose for each device, so if the air conditioner is in the
Bedroom in Home Assistant, its costs are in the Bedroom here too.

**Labels are the one thing you have to do yourself.** Home Assistant has no idea
that four of your devices are air conditioners and two are heaters, and guessing
from names cannot work in an integration that speaks more than one language. So
if you want to ask what the air conditioning cost this week as a group, put a
label on those devices:

1. **Settings** > **Devices & services** > **Devices**.
2. Select the devices you want to group, and add a label - `Air conditioning`,
   `Heating`, whatever you would ask a question about.

Label the **source devices** - the air conditioners themselves, the ones that
were already in Home Assistant. Home Energy Advisor's own devices are
deliberately left unlabelled and unassigned so that they mirror yours rather
than competing with them.

Until you have labelled something, the label filter has nothing to offer and
sits empty. That is a house with no labels, not a broken filter.

### Comparing tariff plans

If you are choosing between energy plans, Home Energy Advisor can tell you what
each would have cost you. Enter the offers you are weighing up, and the
dashboard prices every one of them against the electricity you actually imported
and exported, for whatever period you pick - last month, last winter, the last
year - beside what your own plan cost.

![The plan comparison: four plans with each one's import cost, daily charges, export income and total, what it would cost buying everything from the grid, and how much cheaper or dearer it is than the current plan](https://raw.githubusercontent.com/consultingtedds/ha-home-energy-advisor/main/docs/images/card-plans.png)

**Your current plan** is kept for you. It has no prices of its own: it is priced
at the prices your costs are already worked out at, each grid meter's price and
your Energy Dashboard's export price, read from their recorded history. So when
you change plan, you update those prices as you would anyway, and your current
plan follows them: across the switch it shows what you were actually charged on
each side, and it can never disagree with the costs Home Energy Advisor shows.

What no price holds, you give it once: its **daily charge** and how it pays for
export. A notice in **Settings** > **Repairs** asks for them, and until then the
card shows no plan's difference from it, since a plan without its daily charge
would look cheaper than it is. Change them later with **Edit tariff plan** on
"Your current plan". The Energy Dashboard has no daily charge of its own, so if
yours charges a standing charge as a grid source of its own, choose that source
rather than typing the figure: the plan then takes what Home Assistant recorded
it costing, day by day. If your supplier's integration publishes the daily
charge as a sensor, choose that sensor instead: each day is charged what it
read, from its statistics where Home Assistant keeps them. A demand or capacity
charge can come from a sensor in the same way, under **Demand charge from a
sensor**. A typed daily charge, or a grid meter or export priced
at a fixed number, has no history: changing it later changes every period the
card compares, the past included. Prices that come from sensors keep their
history.

That history is only there if Home Assistant keeps statistics for the sensor,
which needs the state class `measurement`. For any hours your price sensors have
none, as before a sensor was added or while it had no state class, add the plans
you were on under **Plans you've been on** on "Your current plan", each with the
day it started, and the first with no date: each of those hours is priced at the
plan you were on that day, and the card says which. Without them, your current
plan cannot be priced over those hours, and the card names the sensor. The plan
you had marked as your own before 1.7.0 is added for you, as the first.

You don't have to build those price sensors yourself. Tick **Provide my price
sensors from the plans I've been on** on "Your current plan", and Home Energy
Advisor adds an **Import price** and an **Export price** sensor. Each follows the
plan you're on today: its price for this hour, your public holidays from its
calendar, or its market price as the plan adjusts it. Point your grid meters and
your Energy Dashboard's export price at them once. It also adds a **Daily charge
meter**, rising 0.001 kWh a day, and a **Daily charge cost**, the plan's daily
charge built up hour by hour: add the meter to your Energy Dashboard as a grid
source of its own, with the cost as the entity tracking its total costs, and
choose that source as your current plan's daily charge. Both carry on across a
restart, so the standing charge is never counted twice or lost. Changing plan is
then a plan added under Plans you've been on, with the day it starts: the sensors
switch at midnight that day, and their history keeps every price as it was
charged. A plan
with an allowance gives no price this way yet. Untick the box and the sensors go.
To keep the past with them, run the **Carry in price history** action
(`home_energy_advisor.carry_in_history`) naming the price sensors and standing
charge you used before: their recorded history is written behind the new
sensors, only for hours before the new ones began, and the running cost joins on
without a step. You can aim it at a spare sensor first to see what it writes.
Your own sensors, or another integration's, work just as well: the box is only
there if you want it.

It also adds **Export compensation**: what your plan has paid for export, as a
running total in money. Many plans pay for export only up to what the month's
energy cost, and some carry the rest to the next month. A price per kWh can't
say that, because whether a kWh is paid depends on what you import later in the
month. So if your plan has a cap, point your Energy Dashboard's export at this
instead of the export price, as the entity tracking the total compensation. Each
month runs from the plan's billing day, the 1st for now, and pays as the plan's
cap allows, the same way the card compares plans. A change of plan starts a new
month, with nothing carried over. It counts your grid meters as they move, at
the price in force, and carries on across a restart. On a plan at a market price
it can go down: an hour that pays you to import lowers the month's cap, and one
that charges you to export lowers what export earned. Home Energy Advisor still
values each kWh exported at the export price sensor, so **Could have earned** is
unchanged.

The import and export price sensors also list **today's and tomorrow's prices**,
hour by hour, as the attributes `raw_today` and `raw_tomorrow`: each a list of
`hour` and `price`, the shape day-ahead price feeds such as Energi Data Service
use. A battery planner can read them; for Predbat, name the sensors as
`metric_energidataservice_import` and `metric_energidataservice_export` in its
`apps.yaml`. Each day is priced by the plan you're on that day, so a switch at
midnight is in tomorrow's list before it happens. Only a typed plan can say its
prices ahead: a plan at a market price, or one with an allowance, lists none.
The lists are left out of your recorded history.

Wherever your current plan's prices came from a plan you've been on, its bill on
the card names that plan's prices line by line, as the plan's own bill does,
rather than one line at the average. Across a change of plan in the period,
each line also names its plan. Hours at any other price stay on one line.

Each plan you've been on carries a badge on the card: "Your plan since 20 Nov",
"Your plan until 19 Nov", or "Your plan from 30 Nov" for a switch still to come.
An offer you're no longer weighing can be ticked **Archived** in its settings: it
leaves the table, the card says how many are hidden, and it still prices the days
you were on it. The plan feeding your price sensors can't be archived.

If you have generation or a battery, tick **The plan I'd be on without my
installation** on the plan you'd choose without them. The card then says, above
the table, what your installation saved you over the period: that plan's cost
buying everything from the grid, less what you actually paid. It counts the
saving from being able to choose a plan that suits your installation, which
each plan's own "your installation saves you" can't. Only one plan can be
ticked, and an archived plan still counts.

Add each offer with **Add tariff plan** on the Home Energy Advisor card in
**Settings** > **Devices & services**:

1. **Its details:** a name, its daily charge
   (a standing or contracted-power charge, as a cost per day), what it pays for
   export, and its **prices**: each one named as the offer names it (peak and
   off-peak; punta, llano and valle) with its import price. A price can carry its
   own export price where the plan pays more at the hours it applies. A fixed
   charge for your connection's capacity or contracted power (potencia
   contratada, abonnement) is part of the daily charge: add it up per day.
   A charge on your measured peak in kW, such as a demand or capacity tariff,
   can come from a sensor that gives its cost per day: choose it under
   **Demand charge from a sensor**. Home Energy Advisor doesn't measure the
   peak itself, so the sensor is yours to build, with a template or another
   integration. It is listed on the plan's bill apart from the daily charge. A
   charge your grid operator sets is the same on every plan, so give the sensor
   to each one, "Your current plan" included, or the plans without it will look
   cheaper than they are.
2. **Its time bands, one at a time:** which days (weekdays, weekends and
   holidays, every day, or **Choose days** to tick any of Monday to Sunday and
   public holidays), from which hour to which, and which of the plan's prices it
   charges. Hours run on a 24-hour clock, so 22 to 8 runs overnight and 0 to 24
   is the whole day. A weekend that starts at 22:00 on Friday is a band for
   Friday alone from 22 to 24, at the weekend price.

After each band you see the bands so far and which hours still have no price,
and the plan can be saved once every hour of every day is covered. A price
forgotten until then can still be added: choose **Back to the prices**. Every
plan is compared with your current plan.

**Typing your own plan as well.** A typed copy of the plan you are on is worth
keeping beside your current plan: any difference between the two rows shows
where its typed prices and the prices you are charged disagree. Before 1.7.0 you
marked one typed plan as the one you were on; updating moves that plan's daily
charge and export compensation to your current plan, and keeps the typed plan as
an ordinary one, to keep or delete.

**Export allowances.** Some feed-in offers pay their rate only on the first kWh
exported each day. If the plan's export price works that way, enter how many kWh
as its **export allowance**, and what it pays beyond them (11c Solar: 0.11 on the
first 8 kWh, then 0.04). If a higher evening rate works that way, give that
price its own export allowance (0.10 on the first 15 kWh between 18:00 and
21:00): beyond it, export earns the plan's export price. Allowances start again
each midnight.

**Free hours, up to a limit.** Free or cheap hours with no limit are a price of
0 and a band for those hours, on whichever days the plan gives them. Where they
are free only for the first kWh, give that price an **import allowance**: how
many kWh, whether each day, week (from Monday) or month, and which of the plan's
other prices is charged beyond it, usually the one you would otherwise pay
then (free from 11:00 to 15:00 on the first 24 kWh a day, then Ordinary).

**Export compensation.** Many plans pay for export only up to what the month's
energy cost, and lose the rest. Others carry the rest to the next month. Choose
which under **Export compensation**: a new plan starts as capped at each month's
energy cost, and a plan entered before this was offered stays paid in full.
Daily charges are never offset. Where the cap cut what a plan was paid, the
comparison card says how much export went unpaid, or how much was carried
forward and not yet used.

**Copying a plan.** Most offers keep the bands of a plan you have already entered
and change only the prices. Once you have a plan, **Add tariff plan** asks what to
start from: choose that plan and the copy keeps its prices and bands, so you only
change the name and the figures in its list of prices. A three-period plan is
three prices however many bands it takes. The bands are then shown as usual, and
can still be changed before saving.

**Market prices.** A wholesale plan, such as Amber, Localvolts or Flow Power, has
no schedule to type: its price changes every few minutes. Choose its integration's
price sensor as the plan's **market import price**, and the plan needs no prices
or bands at all. A plan can also take only its feed-in from the market, with
**market export price**, and keep its bands for import. The daily charge is still
typed, as the feeds leave it out. Recent days are priced five minutes at a time,
while Home Assistant still keeps 5-minute statistics (ten days by default), and
older periods at each hour's average price, so a recent figure can move a little
once it is older. The card says which applied. A gap of up to two hours in the
market's prices is priced at the last one; a longer gap, or one in your grid
meters' statistics, is left out of every plan, daily charges included, so every
plan is compared over the same hours. The card names the sensor that recorded
nothing and when, so you can check it in **Developer Tools** > **Statistics**.

**Wholesale prices.** Some price sensors give the wholesale price rather than what
you pay: Nord Pool, EnergyZero and easyEnergy do. A dynamic contract on one adds
energy tax and the supplier's markup, then VAT on all of it. Enter what the plan
adds per kWh before VAT as **added to the market import price**, and the VAT as
**market import price multiplied by** (1.21 for 21%): each interval is then
charged at (market price + added) x multiplier. Feed-in has its own pair, often a
negative fee and no VAT. Two suppliers on the same wholesale price are two plans
choosing the same sensor with their own markups. Amber, PVPC, Tibber and Octopus
give the price you pay already, so need neither.

**Holidays.** Many time-of-use plans price public holidays as weekends, and some
at prices of their own. Add Home Assistant's **Holiday** integration for your
country, and choose its calendar for the plan. A holiday is then priced at the
plan's bands for holidays: weekends and holidays, every day, or bands with public
holidays ticked. A plan none of whose bands includes holidays prices a holiday as
the day of the week it falls on. Check which holidays your plan counts: some
count only national ones, so choose the calendar that matches.

**What the comparison assumes.** Each plan is priced at the energy your meters
recorded, hour by hour, so the figures are exact for what happened. They assume
you would have used energy, and run any battery, the same way on another plan;
on a plan with different cheap hours you might have shifted some of it. Prices
are compared as you enter them, so enter them all with tax or all without.
Daily charges are counted here only: they are never part of any device's cost.

**Each plan's bill.** Select a plan on the card to open its total line by line,
as a bill lists it: the daily charges, then each price with the kWh it charged
and what they cost, the import cost they add up to, what export earned, and the
total. Set the period to your bill's dates and you can check your current plan
against your bill line by line: it is priced at what you were charged. Beside the import cost is the average you paid
per kWh, coloured from red at the plan's dearest price to green at its cheapest:
the greener it is, the more of your import fell in the plan's cheap hours.

**Using the comparison elsewhere.** The `home_energy_advisor.compare_plans`
action returns the same figures as the card, for a script, an automation or
another tool. Give it a start and an end, in your own time zone:

```yaml
action: home_energy_advisor.compare_plans
data:
  start: "2026-11-01 00:00:00"
  end: "2026-12-01 00:00:00"
response_variable: plans
```

`plans.plans` then lists each plan with its `total`, `energy`, `export_credit`,
`daily_charges` and its `breakdown`, line by line. Where you have generation or
a battery, `plans.installation` gives what it saved: the `id` and name of the
plan it is measured against, `without_installation`, what you `paid` and what
was `saved`. That plan is the one ticked as the one you'd be on without your
installation, or your current plan where none is ticked, and `current` says
which. Call it daily from your installation's date to keep a running total.

**An hour no home could use.** A sensor that briefly reads zero, or a template
that misfires, can leave an hour in Home Assistant's statistics recording
hundreds or thousands of kWh. Any hour in which your grid, house, generation or
battery meters recorded more than 100 kWh is left out of every plan, and the
card names it. Energy that arrives late is not a glitch: when a meter's data
stops for a while, everything it counted meanwhile lands in the first hour back,
so that hour is judged against 100 kWh for every hour since the meter's last
row, and the comparison leaves it out with the gap rather than pricing days of
energy as one hour. Once a day Home Energy Advisor also checks the whole history
of those meters and of every meter in your Energy Dashboard, and raises a notice
in **Settings** > **Repairs** for each such hour. It says what was recorded,
what probably happened, and what the hour most likely should have been: worked
out from the five minutes the jump happened in where Home Assistant still keeps
them (ten days by default), otherwise from the same hour on the days either
side. Where a sensor's statistics started again from zero, as when an
integration is set up again, the notice says so and suggests 0, since the energy
across a restart is not known. Open the notice and choose to correct the hour,
or to leave it as it is. Leaving it ignores the notice; **Show ignored repairs**
in the menu of **Settings** > **Repairs** brings it back. Nothing is changed
until you confirm a correction, and the confirmation says exactly what will
change: the sensor's statistics for that hour, which your Energy Dashboard and
every chart read too, while its own readings are left alone. Home Assistant
keeps no undo, so the notice gives the value to set back in **Developer Tools** >
**Statistics** should you want to reverse it.

A glitch on a grid meter is usually priced into your Energy Dashboard's cost or
compensation for the same hour too. That cost gets a notice of its own, found on
its own: a cost hour above what 100 kWh could have cost at the dearest price you
paid that week. So you choose which to correct, the meter, the cost, both or
neither, and either can be fixed by hand instead. The cost's suggestion is the
hour's energy, as it now stands, at that hour's price.

### Checking a bill

Every figure Home Energy Advisor shows is priced from your own prices, so a
price set up wrong is wrong everywhere. Your bill is the one figure you can
trust, and checking one against what Home Energy Advisor charged for the same
days shows whether your prices and meters are right.

Go to **Settings** > **Devices & services** > **Home Energy Advisor** and choose
**Add bill**. Enter its figures as the bill prints them:

- **First day charged** and **Days charged**, as the bill says, such as 30.
- **Fixed charges**: everything not charged per kWh, such as a standing, power
  or meter rental charge.
- **Percentage taxes**: what taxes such as VAT come to.
- **Total**: the bill's total with its taxes. It is there to catch a figure
  typed wrong: the fixed charges, the energy and the taxes must come to it.
  Leave out any credit taken off after the total, such as credit used.
- **Export credit**, optionally, with its kWh if the bill gives them: what the
  export during these days earned. Some bills pay export a month later, so it
  may come from the next bill. Leave it empty where a bill only shows a credit
  balance being used.

Then each price period's kWh and amount. The periods are filled in from the
plans you were on for those days. Where a bill is split into sections, at a
price change or a switch of plan, add each period's lines together.

Take every amount before percentage taxes. Home Energy Advisor works out one tax
factor from the bill's totals before and after its taxes, and applies it to
everything. That is exact
where one rate of tax applies to the whole bill, and close where taxes fall on
different parts of it. Three kinds of line go where they belong for it to hold:

- a tax or levy charged **per kWh** goes in with the energy amounts;
- a **fixed credit**, such as a yearly energy-tax credit, is taken off the fixed
  charges, even if that leaves them below zero;
- an **export credit** stays out of the total, as it is checked on its own.

The last step shows the check, period by period:

- **Energy** within 3% agrees: two meters on one supply usually disagree by
  about that much.
- **Prices** and **daily charges** more than 1% out are flagged, high or low.
  Each side divides its own money by its own kWh, so the meters' disagreement
  doesn't count against a price.
- Any day a period's recorded price changed during the bill is named, so a fix
  part-way through shows when it landed.

The check compares the bill with what your current plan was actually charged,
hour by hour at your recorded prices, not with a plan you typed in. Each hour is
placed in a period by the clock of the plan you were on that day, so a wrong
price still shows up in the period it belongs to. Nothing is changed for you:
put a wrong price right where it is set, in your price sensor or your plan.

Save the bill to keep it. Opening it again works the check out afresh, and lets
you correct its figures. Every bill you've saved is also on the dashboard's
**Tariffs** tab, side by side, so you can see whether a figure stays close bill
after bill.

![A checked bill: energy, price, total and export agree within meter accuracy, and the daily charges are flagged as further out than that](https://raw.githubusercontent.com/consultingtedds/ha-home-energy-advisor/main/docs/images/card-bills.png)

### Payback on your installation

To see whether your panels or battery have paid for themselves, and when they
will, go to **Settings** > **Devices & services** > **Home Energy Advisor** and
choose **Add installation cost**. Enter each one on its own, so payback follows
the installation as it grows:

- **A cost**: what you paid for part of it, such as panels, a battery or a
  replacement inverter, on the day you paid.
- **A grant**: a one-off grant or subsidy, which lowers what was spent.
- **A yearly rebate**: an amount paid each year for some years, such as a
  property tax reduction. Each payment counts on its day.
- **What it recovered before Home Energy Advisor**: what it saved up to a day,
  from your own records, for the time before Home Assistant's statistics. Only
  one of these.

What it saved since is worked out from your statistics, month by month, against
your current plan buying everything from the grid. If you would be on a
different plan without your generation or battery, you can tick it as **The
plan I'd be on without my installation** in its settings, and the saving is
measured against that one instead (see
[Comparing tariff plans](#comparing-tariff-plans)). Leaving it unticked keeps
the measure on the prices you actually pay, with nothing to keep up to date. The
**Payback** card on the dashboard's summary shows spent, recovered and what is
left. After a year it leads with the month it is projected to pay for itself,
and the chart carries on to it, dashed. Until then it leads with how much of the
cost is recovered.

![The payback card: the month it is projected to pay for itself, a bar of how much is recovered, what was spent and recovered, and a chart of the two carried on, dashed, to where they meet, with the battery added later as a step up in spent](https://raw.githubusercontent.com/consultingtedds/ha-home-energy-advisor/main/docs/images/card-payback.png)

### Settings you can change later

Everything on the house screen - the meters, how your battery charges - can be
changed at any time: **Settings** > **Devices & services** > **Home Energy
Advisor** > three-dot menu > **Reconfigure**. Empty a field to remove that input
altogether. Each grid meter and each battery is changed or removed on its own
entry under the integration, with **Edit grid meter** or **Edit battery**. Either
way the change counts from then on; figures already recorded stay as they are.
A tariff plan is edited the same way, with **Edit tariff plan**: its details and
prices are one screen, as for a copy, so a renewal at new prices is one edit. A
price renamed keeps its bands, and a price removed takes its bands with it. Since
a plan only re-prices what was recorded, an edit applies to every period at once.

#### When the Energy Dashboard changes

If the batteries or grid meters in your Energy Dashboard stop matching the ones
entered here - you added one there, gave a battery a level and capacity, or
changed a grid meter's price - a notice appears in **Settings** > **Repairs**
listing both, with two answers:

- **Take the Energy Dashboard's.** They are entered here exactly as if you had
  edited them yourself. A battery with the same meters, or a grid meter with the
  same import meter, keeps its name and its figures.
- **Keep mine.** Nothing changes. You may have chosen different meters here on
  purpose - a lifetime counter rather than a daily one, say - and you are not
  asked again until the Energy Dashboard changes once more.

Nothing changes without one of those answers.

The integration's settings menu also carries:

- **Cycle totals** - daily, monthly, weekly, quarterly and yearly totals as
  their own sensors, off until you ask for them. The dashboard does not need
  them: its cards read long-term statistics and answer any date range without
  them. Turn one on if you want a period figure for an automation, a template or
  a card of your own. Each cycle creates three helpers per device, so a house
  with twenty devices gains about sixty, and turning one off deletes those
  helpers along with the history recorded against them.
- **Per-device cost range** - publishes a lowest and highest possible cost for
  each device, not just for the house. See
  [What the figures cannot know](#what-the-figures-cannot-know).
- **Clear the figures for a period** - clears whole hours of figures that went
  wrong, for every device, the Untracked remainder, the battery and the whole
  home, and shows what it will remove before it does. The period's history is
  cleared and every later period lowered to match, so the dashboard and the
  plan comparison stop counting it. Running money totals, such as cost and
  savings to date, drop by the same amounts. **Running energy totals keep the
  period:** Home Assistant only lets an energy counter go up, so lowering one
  would be read as a meter reset. Their history is still cleared. Daily and
  monthly totals show the change in the hour you clear it. There is also a
  `home_energy_advisor.clear_period` service, which returns the whole home's
  energy, cost and savings removed. Both are for administrators only, and
  neither can be undone.
- **Reset all totals to zero** - starts every figure again and clears the
  history behind them. There is also a `home_energy_advisor.reset_totals`
  service for the same thing. Both are for administrators only, and neither can
  be undone.

  > **A reset done by an earlier build left the money figures wrong across that
  > day.** Energy always came through a reset correctly; the cost figures did
  > not, because Home Assistant recorded the whole previous balance as one large
  > negative on the day of the reset. Any period on the dashboard that
  > *includes* such a day still shows money that is wrong, often inverted, and
  > nothing can repair a day already recorded that way - avoid ranges that
  > straddle it. Resets from this version onwards are clean.

## The dashboard

![The Add dashboard dialog, with Home Energy Advisor listed under community dashboards](https://raw.githubusercontent.com/consultingtedds/ha-home-energy-advisor/main/docs/images/add-dashboard.png)

Go to **Settings** > **Dashboards** > **Add dashboard**, and choose **Home
Energy Advisor** under *Community dashboards*. The title, icon and url are
filled in. Select **Create**.

That gives you every card, laid out over your own devices on three tabs:
**Summary** for the whole home, **Devices** for what each device cost, and
**Tariffs** for the plan comparison once you have entered a plan. The period you
pick stays picked as you move between them. It is built each time the page loads
rather than saved, so a device you add next month appears on its own and an
upgrade brings the current layout with it.

**It is not locked.** If you want to change it, Home Assistant's own **Take
control** (three-dot menu > **Edit dashboard** > three-dot menu > **Take
control**) converts it into ordinary cards that are then yours to rearrange,
delete or mix with anything else.

Two other ways in, if a dashboard of its own is not what you want:

- **A Home Energy Advisor page inside a dashboard you already have.** Add a
  view, open **Edit in YAML** on it, and replace its contents with:

  ```yaml
  strategy:
    type: custom:hea
  ```

  It carries every card on one page, since a page cannot hold tabs. This is
  the one route that needs YAML, only because Home Assistant has no picker for
  view strategies yet.

- **Individual cards.** They are all in the card picker under **Home Energy
  Advisor**, and can go in any view you like. A card with no options set shows
  every tracked device.

If your dashboards are YAML files rather than UI-managed, none of the above
applies, and [`docs/dashboard-template.yaml`](https://github.com/consultingtedds/ha-home-energy-advisor/blob/main/docs/dashboard-template.yaml) is a
complete working page to copy.

### What the cards tell you

The dashboard is one card per question. These are the ones that answer the
questions at the top of this page; [`docs/dashboard.md`](https://github.com/consultingtedds/ha-home-energy-advisor/blob/main/docs/dashboard.md) has
the rest, and every option each of them takes.

**What each device cost, and what it would have cost.**

![The device table: each device with its energy, what was paid, what it would have cost at grid price, the saving, and an effective rate per kWh](https://raw.githubusercontent.com/consultingtedds/ha-home-energy-advisor/main/docs/images/card-devices.png)

Every device, sorted by what it cost. *Would have paid* is the same energy
bought off the meter at the price it was drawn, so the difference is what your
own generation and battery were worth. The coloured edge, and the colour of
what each device paid, tell you at a glance which devices are doing well: the
water heater here runs on a timer at midday and pays about a tenth of grid price,
while the tumble dryer runs in the evening and saves almost nothing.

A device can also cost **more** than the grid would have, and the table says so
rather than hiding it. The car charger above is drawing stored energy that was
put into the battery when electricity was dearer than it is overnight.

**When the money went.**

![The cost over time chart, with a bar for each hour of the day showing what was paid and what it would have cost](https://raw.githubusercontent.com/consultingtedds/ha-home-energy-advisor/main/docs/images/card-cost-over-time.png)

The same period, hour by hour. This is the card that answers whether the washing
machine is cheaper overnight or in the middle of the afternoon, because you can
see the answer rather than work it out.

**How much your own generation actually saved you.**

![The self-sufficiency card, showing the share of energy that came from generation, from the battery and from the grid](https://raw.githubusercontent.com/consultingtedds/ha-home-energy-advisor/main/docs/images/card-self-sufficiency.png)

What share of the energy the house used, in kWh, came from your own electricity
rather than the grid's. A gauge for each source: your own generation first, then,
if you have a battery, how much of that the battery stored first and the energy
it was charged with from the grid, then the grid. Solar your battery stored and gave back later
counts as your own. Battery energy charged from the grid does not. Each gauge
holds for whatever the page is filtered to.

**Where the cost went.**

![The cost distribution card, a flow diagram from the household through each floor and room to each device](https://raw.githubusercontent.com/consultingtedds/ha-home-energy-advisor/main/docs/images/card-distribution.png)

The same total, broken down by floor, then room, then device. Rooms and floors
come from Home Assistant's own areas, so this needs nothing from you beyond
having put your source sensors in rooms. A device nested inside another in the
Energy Dashboard hangs under it, as on Home Assistant's own flow card.

## The sensors you get

Each tracked device gets its own device in Home Assistant, carrying these:

| Sensor | Unit | What it is |
| --- | --- | --- |
| Energy Used | kWh | The energy the device used |
| Actual Cost | your currency | What it cost, given the mix of grid, generation and battery that served it |
| Cost at Grid Price | your currency | What the same energy would have cost bought from the grid at the price at the time |
| Cost Savings | your currency | Cost at Grid Price minus Actual Cost |
| Energy From Grid | kWh | How much of Energy Used came off the meter |
| Energy From Generation | kWh | How much came from your own generation |
| Energy From Battery | kWh | How much came from the battery |
| Energy From Battery (Solar) | kWh | How much of Energy From Battery was solar the battery stored earlier |
| Forgone Export | your currency | What the generation it used could have earned exported instead, at your export rate at the time |

**If you have no generation and no battery, seven of those are switched off.**
Without a second source there is nothing to split: Cost at Grid Price would
equal Actual Cost, Cost Savings would always be zero, Energy From Grid would
equal Energy Used, and the other four would never move. They are still created,
so nothing changes if you add solar panels or other generation later - you would
just switch them back on in Home Assistant, and they carry the figures from then on.

**If you have no battery, Energy From Battery (Solar) is switched off**, for the
same reason: generation used the moment it is made never went through a battery.

This applies to new installs. If you already have them and would rather not have them,
you can simply disable them under **Settings > Devices & services > Entities**; their
daily and monthly totals are then removed for you at the next restart.

With **Publish a cost range for each device** turned on in the integration's
options, each device also carries **Lowest Possible Cost** and **Highest Possible
Cost**: the widest range the readings allow for what it cost.

Each tracked device also carries one sensor that is not a figure:

| Sensor | Unit | What it is |
| --- | --- | --- |
| Last Reading | a time | When the sensor you chose for that device last reported something we could count |

It is a diagnostic, and it is there because a cost that has stopped moving looks
exactly like a cost. If it says **Unavailable**, that device's sensor has
reported nothing for at least half an hour and its figures have been standing
still ever since. The figures themselves are never withdrawn - what a device has
cost so far stays true, and stays visible, however long it has been unplugged.

**It is the Unavailable that means something is wrong, not the age.** Many
sensors report only when their reading changes, so a device that is switched off
sends nothing at all, and this can then read hours or days old with nothing
whatever wrong. Read the time as when that device's figures last moved. The
sensor going **Unavailable** is the part that says nobody is counting.

More devices are created alongside them:

- **Untracked Energy Devices** carries the same set for everything the house used
  that no tracked device claimed. It is what makes the parts add up to the whole,
  along with Battery Losses below where you have one.
- **Whole Home** carries the same set for the house, plus **Lowest Possible
  Cost**, **Highest Possible Cost** and, if you have a battery, **Battery
  Savings**.
- **Battery Losses** appears only where the loss can be measured - see below. It
  carries Energy Used and Actual Cost for the energy the battery took in and
  never gave back. With two or more batteries, each also gets its own, named
  after it, such as **Battery Losses (Garage)**.
- **Home Energy Advisor** carries **Unreconciled Energy**, which should read
  zero, and a diagnostic list of tracked devices that the cards read.

### What your battery saved you

Cost Savings tells you what you saved against buying everything from the grid,
but it cannot tell you which of your kit earned it. On a house with solar panels
or other generation most of it is that generation, and a battery that was
charged at the wrong time can be losing you money inside a figure that still
looks healthy.

**Battery Savings** is the battery's own half of that: energy that came out of
the battery, valued at what buying it from the grid at that moment would have
cost, less what it cost to store. So charging cheaply overnight and running the
house on it at the evening peak shows up here, and **the figure goes down when
the battery is charged dear and discharged cheap** - which is worth knowing, and
is invisible in Cost Savings.

The two halves add up: whatever is not the battery's saving is your generation's.
Generation that went into the battery and you used later counts as the
battery's, because without it that energy would have been exported and the
evening's bought at full price.

### Telling us how full your battery is

A battery does not give back everything you put in. A few percent of every round
trip goes to heat and other battery losses, and you paid for that energy just the
same.

How much is in your battery is otherwise worked out from its charge and discharge
meters alone, so anything leaving it a way those meters do not see builds up as a
balance that was never there. Because a discharge is priced from that balance,
the drift reaches what every later discharge is said to have cost.

Filling in **Battery level** and **Battery usable capacity** fixes it. The
inventory is checked against what the battery really holds every few minutes, so
the drift is corrected rather than compounding, and your battery energy is priced
against what is actually in there.

**Some batteries publish their usable capacity**, worked out by their own
management system as they age. Choose that sensor as **Battery usable capacity
sensor** and it is used in place of the typed figure whenever it reports; while
it is unavailable, the last capacity it gave is kept. A change in capacity, from
the sensor or from editing the typed figure, is never counted as energy the
battery lost or gained.

**What the battery lost is published too, where it can be measured.** A
**Battery Losses** device appears carrying how much never came back out and what
it cost, and it is measured rather than estimated: what your house's own meters
cannot account for, less whatever the battery actually gained. Nothing in it
assumes an efficiency figure, and nothing rests on your charge and discharge
meters agreeing with each other.

Where the battery stores sunshine, what it lost cost you nothing, so Battery
Losses also carries what that energy could have earned had you exported it
instead, at what export paid when it was stored. It reads nothing for energy
the battery took from the grid, and nothing without an export price.

**It runs a day behind.** A battery's level is an estimate that drifts through
the day and corrects itself when the battery charges, so a loss is published only
once your meters have shown it for a whole day. Today's loss appears tomorrow,
and the figure holds still for the first day after you fill in the battery level.

That needs the full set - grid import, grid **export**, generation, your house
consumption, and the battery's level with its capacity. Export is in the list
because generation that went out never served the house, so without it the first
half cannot be worked out. Miss any of them and the device simply does not
appear, rather than showing you a guess.

Your whole-home total then reads a little **above** a house consumption meter, by
the losses, which is correct: that meter measures what reached the house, and
this energy never did.

**With two or more batteries, the loss is measured for them together and then
shared out.** Each battery's share follows how much went into it that it did not
give back or keep, going by its own meters and level, and is priced at what the
stored energy cost. So it tells you which battery is losing more, though it is a
share of a measured figure rather than a measurement of its own. On the
dashboard each battery sits under Battery Losses, and the totals count the loss
once. A loss from before you had a second battery stays with Battery Losses
itself, as there was nothing to share it between.

Energy Used, Actual Cost and Cost at Grid Price also come as daily and monthly
totals, named after the sensor and the period - `Tumble Dryer Actual Cost Daily`
and so on. These are native Home Assistant `utility_meter` helpers, created for
you. Savings for a period is the difference between the two cost totals.

Home Energy Advisor speaks English, Spanish, French and Russian. Sensor names,
and so entity ids, follow your Home Assistant language. On a Spanish instance
the sensors are named in Spanish.

## How the accounting works

Time is cut into five minute intervals. In each one, everything the house
consumed came from somewhere, and each of those sources has a price:

**How one interval is priced and shared out**

```mermaid
flowchart LR
    G["Grid import<br/>priced at your tariff now"] --> M
    S["Your own generation<br/>costs nothing, and gives up<br/>the export it would have earned"] --> M
    B["Battery discharge<br/>priced at what it cost to store"] --> M
    M["Cost of everything<br/>the house used"] --> D1["Tumble dryer<br/>its share of the draw"]
    M --> D2["Dishwasher<br/>its share of the draw"]
    M --> U["Untracked<br/>everything else"]
```

Each source is shared out across the devices drawing at the time, in proportion
to how much each one drew. A device running while your own generation covers the
house is charged mostly at zero; the same device at seven in the evening is
charged at your evening rate. Battery energy is priced at what it cost to put in
there, not at today's rate, so a battery charged cheaply overnight and used at
peak shows up as the saving it is.

The rule the whole model is built around: **the costs of every device plus
Untracked add up to what the energy really cost.** Not approximately. If your
figures do not add up to your meter, that is a bug, and there is an
Unreconciled Energy sensor whose job is to tell you.

[ADR-0002](https://github.com/consultingtedds/ha-home-energy-advisor/blob/main/docs/adr/0002-cost-attribution-proportional-source-allocation.md) is
the full reasoning, including the simpler model that was tried first and why it
was wrong.

### What Actual Cost does not include

Actual Cost is the price of metered energy at the time it was used. It is not
your bill. It leaves out:

- **Standing charges.** The daily fee you pay whether you use anything or not.
- **Payback for exported energy.** Money coming back to you, not a cost of
  running a device. It is shown on its own, as **Exports earned** on the **What
  your installation earned** card, never inside Actual Cost.

Both are correct to leave out, because neither belongs to any particular
device. It does mean your total will be short of your bill.

**The export revenue you gave up** by using your own generation instead of
selling it used to be a third item here, and is no longer. If you export, it is
counted and shown as **Forgone Export** per device - including the generation
that went into your battery first, valued at what export paid when it was
stored, and the stored sunshine your battery lost, under Battery Losses. It sits
beside what you paid rather than inside it, so Actual Cost is
still exactly what left your account; the device table shows it as its own
**Could have earned** column, never added into Paid.
Without an export price in your Energy Dashboard there is nothing to count, and
for you your own generation really is free.

### What the figures cannot know

- **A device that reports its energy once an hour used it somewhere inside that
  hour, and nothing in the data says where.** Priced at the cheapest five
  minutes of that hour it is one number, at the dearest another. The Lowest and
  Highest Possible Cost sensors publish that range for your house, and for each
  device if you turn the option on. It is the widest the readings allow rather
  than a typical error.
- **Cost Savings can go negative, and that is real.** Energy stored when
  electricity was expensive and used when it was cheap cost more than buying it
  at the time would have. It is shown as a loss rather than hidden at zero.
- **Actual Cost can go negative too, if your tariff goes below zero.** On a
  wholesale tariff - Amber, Nordpool, Octopus Agile - the price is sometimes
  negative and you are paid to use electricity. Energy used or stored in those
  hours is carried at what it really cost, which is less than nothing, so a
  device that ran on it shows a credit rather than a zero.
- **Forgone Export does not know about an export limit.** It counts only the
  generation your house actually used, shared across everything running at the
  time, and values it at your export rate as though all of it could have been
  sold instead. If your inverter or your grid connection caps what you can
  export, then on a strong-sun day some of that could never have gone out, and
  the figure reads high by that much.
- **Today's cost catches up rather than going backwards.** Energy a device
  reports before the house meter has accounted for it is held back until its
  real price is known. A figure read mid-hour can sit a little low and rise
  later. It never falls.
- **Nothing tells us which of your devices are plugged into which.** If you
  track a circuit *and* an appliance on that circuit, the appliance's energy is
  inside both counters and gets counted twice. The same goes for a smart plug
  and the thing plugged into it. Home Assistant has somewhere to record this:
  **Settings > Dashboards > Energy**, edit the inner device, and set the device
  that already includes it. Home Energy Advisor follows that and stops
  double-counting, with no setup of its own.

  Once you have, the cards show it. A circuit heads its own group at what its
  clamp reads, the devices on it sit underneath, and one more row - "*your
  circuit* Untracked" - is the part of that circuit nothing else accounts for.
  The circuit's own figure is a subtotal of the rows beneath it, so your totals
  are built from those rather than from it, and nothing is counted twice.

  **If you do not record it, we cannot tell.** Where the double count pushes
  your tracked devices above what your house meter read, you get a notification
  about the totals not adding up. Where it stays below that, nothing detects it
  and nothing warns you - the figures will simply be too high for those two
  devices.

## What it does not do

- **It needs a grid connection.** A grid meter with its import price is
  required, and the comparison the whole product is built on - what you
  paid, against what the grid would have charged for the same energy - has no
  meaning without a grid tariff to compare to. **Off-grid homes are not
  supported.**
- **It treats your own generation as free at the moment you use it.** That is
  right where the next unit costs nothing to make, which covers solar, wind and
  hydro. It is wrong for anything that burns fuel: energy from a diesel
  generator or a CHP unit is counted as free, so any device running on it looks
  cheaper than it really was. A battery is different, and is handled properly -
  it is priced at what the energy cost to store.
- **It is not a bill,** for the reasons above.
- **It does not go back in time.** Figures start from the moment you install it.
  There is no import of your existing history.
- **It does not forecast, optimise, schedule or automate anything.** It explains
  what happened. Deciding what to do about it is yours.
- **It does not replace the Energy Dashboard.** It sits alongside it, and reads
  the same sensors.
- **It covers electricity.** Not gas, not water.
- **One household per Home Assistant instance.**

## Known issues

**Statistics unit warnings after turning on daily or monthly totals.** The
first time each device accrues a cost, Home Assistant may raise a warning like:

```
The unit of 'Tumble Dryer Cost at Grid Price Daily' changed to 'EUR' which
can't be converted to the previously stored unit, ''.
```

On a house with a lot of devices there can be one per cost total, which is
alarming and harmless. Home Assistant's `utility_meter` only picks up the unit
of its source when that source first changes, so a total created over a sensor
sitting at zero is recorded without a unit until the device first uses
something.

The rows involved contain nothing but zeros, so Home Assistant's own repair is
safe to accept: open the notification and choose either to update the units of
the old values or to delete them and start over. Either one clears it for good.
Resetting all totals puts every total back into that state, so it can happen
again after a reset.

A fix belongs in Home Assistant itself rather than here.

## Troubleshooting and help

The [troubleshooting page](https://github.com/consultingtedds/ha-home-energy-advisor/blob/main/docs/troubleshooting.md)
covers the things that most often look wrong. The three nearly everyone meets:

- **Nothing shows up at first.** Figures take about twenty minutes to appear, and
  the dashboard up to about an hour and a half.
- **Notifications about a unit changing to your currency.** Harmless, and safe to
  accept - see [Known issues](#known-issues).
- **A device stays at zero.** Often it simply has not run; if Home Energy Advisor
  has raised a notification about it, the troubleshooting page explains it.

Home Energy Advisor is currently maintained by one person. It started as a tool
for one house and is shared in case it is useful for yours, so help is given
where there is time, with no promised response time.

- **Questions** go in [Discussions](https://github.com/consultingtedds/ha-home-energy-advisor/discussions/categories/q-a).
  Other people can answer there too, and each answer stays findable for the next
  person with the same question, so it is worth searching first.
- **Bugs** go in [Issues](https://github.com/consultingtedds/ha-home-energy-advisor/issues).
- **News and general discussion** are in the
  [community forum thread](https://community.home-assistant.io/t/home-energy-advisor-have-you-ever-wondered-what-each-device-actually-cost-to-run-home-generation-and-battery-taken-into-account/1025192).

For anything to do with a figure being wrong, attach the diagnostics download:
**Settings** > **Devices & services** > **Home Energy Advisor**, then the
three-dot menu and **Download diagnostics**. It carries the reasoning behind
every reading - why each one was counted, held or refused - which is usually
enough to explain a number without needing access to your system. It names the
entities and devices each figure came from, so have a look before attaching it if
that matters to you.

## Contributing

Contributions are welcome. [CONTRIBUTING.md](https://github.com/consultingtedds/ha-home-energy-advisor/blob/main/CONTRIBUTING.md) covers the
development setup, the house style and the things that are easy to trip over.

The test suite needs a Unix-like operating system - Linux, macOS, or WSL on
Windows - because Home Assistant imports `fcntl`. Python 3.14.2 or newer.

```bash
pip install -r requirements_test.txt
pytest
```

The accounting engine under `custom_components/home_energy_advisor/engine/` is
plain Python with no Home Assistant imports at all, so the model can be tested
on its own. That is deliberate, and it is where the interesting tests live.

If you want to understand why the code is shaped as it is, read
[`docs/adr/`](https://github.com/consultingtedds/ha-home-energy-advisor/tree/main/docs/adr). Every significant decision is recorded there, along
with the alternatives that were rejected and the reasons.

## Licence

[MIT](https://github.com/consultingtedds/ha-home-energy-advisor/blob/main/LICENSE)
