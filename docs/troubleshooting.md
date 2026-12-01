# Troubleshooting

Most things that look wrong in Home Energy Advisor have an explanation here.
Find the entry that matches what you are seeing.

If yours is not here, see
[Getting help](https://github.com/consultingtedds/ha-home-energy-advisor#troubleshooting-and-help)
in the README.

## Nothing shows up after setting it up

This is expected, and it takes a while.

- **The sensors read zero for about twenty minutes.** Home Energy Advisor only
  counts a stretch of time once it is twenty minutes old, because some device
  sensors report their energy late and it waits for them. While it waits, each
  figure carries a `warming_up` attribute. After that, every figure runs about
  twenty minutes behind the clock, all the time.
- **The dashboard can stay empty for up to about an hour and a half.** Its cards
  read Home Assistant's hourly statistics, which are only written once each hour
  has finished. So the first figures reach the dashboard at the first hour
  boundary after the twenty-minute wait.

If the sensors still read zero after an hour, look for a notification from Home
Energy Advisor, or see the next entry. If the sensors have values and only the
cards stay at zero, see
[The sensors have values but the cards stay at zero](#the-sensors-have-values-but-the-cards-stay-at-zero).

## The sensors have values but the cards stay at zero

Check what your recorder keeps. The cards read Home Assistant's long-term
statistics rather than the sensors' current values, and Home Assistant only
keeps statistics for entities its recorder records. If your recorder keeps a
list of chosen entities - an `include:` in its configuration, or an `exclude:`
that happens to catch these - Home Energy Advisor's sensors show values while
every card reads zero.

Add Home Energy Advisor's sensors to what the recorder keeps:

- **Copy their ids from the list, rather than guessing a pattern.** They are
  under **Settings > Devices & services > Home Energy Advisor**, on the entities
  page. Their ids follow your Home Assistant's language, so a pattern written in
  English matches nothing on an instance set to another language.
- **Keep all of them.** The cards use the energy, cost and source figures of
  every device, and of Whole Home, Untracked and Battery Losses. Leaving one out
  shows up as a device or a total stuck at zero.
- **Restart Home Assistant** after changing the recorder's configuration.

The cards fill from the next full hour after that. Anything from before cannot
be recovered, because Home Assistant never recorded it.

## Nothing moves for about twenty minutes after a restart or an update

Every figure holds the value it had before, then carries on from there. Up to
twenty minutes, and often much less - sometimes under a minute. How long depends
on how recently Home Energy Advisor last saved its position, which is not
something you can see or influence, so the wait is worth expecting rather than
timing.

It is the same wait as a new setup, for the same reason: a stretch of time is
only counted once it is twenty minutes old, because some device sensors report
their energy late and it waits for them. A restart means waiting for a fresh
stretch before anything can be published, so until then each figure shows what
it last published.

- **The figures are not wrong.** They are what your house had used up to the
  restart, and counting carries on from exactly there rather than starting again.
- **It happens after an update too**, because installing a new version means
  restarting.
- **The dashboard can take longer than the sensors** - up to the next hour
  boundary - because its cards read Home Assistant's hourly statistics.

A figure that has not moved an hour later is something else: see
[A device's figures have stopped moving](#a-devices-figures-have-stopped-moving)
if it is one device, or the entry above if it is all of them.

## A device stays at zero

- **It may simply not have run.** A heater in summer, or an appliance that has
  been off all day, reads zero, and that is correct.
- **A notification says the device "is tracked by a sensor that has never
  reported".** The sensor you chose has never produced a reading. Until it does,
  that device's share is counted under Untracked instead. Choose a different
  sensor for the device, or check the integration that provides it.
- **A notification says the device "is reporting more energy than the whole
  house".** See [A device is reporting more energy than the whole
  house](#a-device-is-reporting-more-energy-than-the-whole-house) below.
- **Its sensor does not say what unit it is in, or the unit is not energy.**
  Home Energy Advisor counts in every energy unit Home Assistant uses - kWh, Wh,
  MWh and the rest. A sensor reporting no unit at all, or one that is not
  energy, such as a power sensor in kW, is left uncounted rather than guessed
  at, because a number whose size is unknown is worse than no number. Its energy
  goes to Untracked, so your house total stays right. Choose a sensor that
  reports energy. Releases up to 1.0.1 counted only kWh and Wh, and left MWh
  uncounted too.
- **It is a power-only device and the integration behind it has stopped.** Where
  a device is tracked by a power sensor, Home Energy Advisor builds its energy
  from that sensor. An integration that reports zero watts when it has actually
  lost contact - a cloud device that needs signing in again, say - looks exactly
  like a device that is switched off. Check whether that integration is asking
  you to reauthenticate.

## A device is reporting more energy than the whole house

The notification gives two figures: what the device's sensor reported over the
last hour, and what your whole home used over the same hour. A device cannot use
more than the house it is in, so Home Energy Advisor sets that sensor's readings
aside until they fit again, and starts counting them by itself when they do.

**Your totals are not affected.** While a sensor is set aside, what it reports
is counted under Untracked Energy Devices, so the household's energy and cost
stay correct. Only the split between that device and Untracked is off for the
time it was set aside. **Do not reset your totals over this**: Reset totals
clears the history of every device, to correct a split that sorts itself out.

**Telling a faulty sensor from a slow one.** Open the sensor named in the
notification in **History**, beside the appliance's power if it has a power
sensor:

- **The sensor's total leaps far beyond anything the appliance could use**, or
  climbs while the appliance is off. The sensor is wrong. A counter that was
  rescaled by a firmware update, or one that keeps adding its own total to
  itself, looks like this. If the device offers another energy sensor, choose
  that one instead; if it was rescaled, see [A device paused after its firmware
  updated](#a-device-paused-after-its-firmware-updated).
- **The sensor updates only every hour or two, in steps that match the
  appliance's power over that time.** The sensor is fine and only slow. Versions
  before 0.11.1 could set such a sensor aside wrongly when one step covered more
  than an hour; update, and it is weighed against the right hour.
- **The two figures in the notification are close, and the device is most of
  what your house uses**, such as a heat pump on a cold day. The sensor is fine.
  Your house's own meters count in steps, often 0.1 kWh on an inverter, so the
  house's figure can read a step low while the device's does not. Releases up to
  1.0.0 could set such a device aside for that; update, and the house is given
  the benefit of its meters' steps.

If you report it on GitHub, include the two figures from the notification and a
diagnostics download (Settings > Devices & services > Home Energy Advisor >
three-dot menu > Download diagnostics).

## A device's figures have stopped moving

Every device has a **Last Reading** sensor, under Diagnostic on its device page.
It says when the sensor you chose for that device last reported something Home
Energy Advisor could count, which is the first thing to look at when a device
looks stuck.

If it says **Unavailable**, that sensor has reported nothing for at least half an
hour - it has gone unavailable itself, or it has left Home Assistant altogether.

**An old time on its own is not a fault.** Many sensors report only when their
reading changes, so a device switched off at the wall sends nothing at all, and
this can read hours or days old while nothing whatever is wrong. On a device
like that the time often reflects the last Home Assistant restart rather than
anything the device did. Read it as when that device's figures last moved, and
treat **Unavailable** as the signal that nobody is counting.

- **The cost figures stay exactly as they are.** They are not wrong: they are what
  that device has cost so far, and they are still counted in your house totals and
  your history. Only this one diagnostic entity is withdrawn.
- **Nothing is raised and nothing needs dismissing.** A heater unplugged for the
  summer will sit like this until you plug it back in, and it will not ask you
  anything in the meantime.
- **Your house totals stay right.** While the device is silent, the energy it uses
  - if it is using any - is counted under Untracked instead.
- **A device switched off does not do this.** A plug that is still reporting, at
  zero watts, is reporting. This only happens when the sensor itself has nothing
  to say.

If you watch for unavailable entities with Spook or a similar add-on, these
sensors are how a failed device sensor reaches it: the cost figures never go
unavailable, so they can never be flagged. Watchman only reports on entities you
reference in your own YAML or dashboards, so add the Last Reading sensors to it
if you want them covered there.

To fix it, check the integration that provides the sensor - it may need
reauthenticating, or the device may be off the network.

## Untracked shows a saving of a penny or two below zero

Over a short period, and only when Untracked is nearly empty. It is not a fault,
and it is not rounding.

Your device sensors and your house meter are read at very different rates, so in
any one five-minute slice the devices can account for more energy than the house
metered. Home Energy Advisor does not charge for that excess when it happens -
it waits until a later slice can pay for it, so no hour is ever published costing
less than nothing. When it is repaid, a little value moves out of Untracked and
into the device it belonged to. If almost nothing else landed in Untracked over
the period you are looking at, that repayment is most of what you see, and it can
leave the saving slightly below zero.

It settles as soon as the remainder has anything real in it, and over a day or a
month it is invisible. A genuinely negative saving is a different thing and is
left alone deliberately: charging a battery when power is dear and using it when
power is cheap really does cost money, and so does importing at a negative price.

## The "from grid" column is blank for a device

The percentage is only shown where it is a percentage. Over short periods a
device's - and especially Untracked's - energy and its grid figure are worked out
separately, so at very small amounts one can exceed the other and the ratio stops
meaning anything. Rather than print a share above 100%, or below zero, the column
says nothing.

The energy columns beside it are still what was recorded. Widen the period and
the share comes back.

## Notifications about a unit changing to your currency

For example:

```
The unit of 'Tumble Dryer Cost at Grid Price Daily' changed to 'EUR' which
can't be converted to the previously stored unit, ''.
```

These are harmless and safe to accept. The README's
[Known issues](https://github.com/consultingtedds/ha-home-energy-advisor#known-issues)
explains why they appear and what to choose.

## A notification says the totals no longer add up to your meter

Your device sensors are reporting more energy than your house meter recorded,
and it is not correcting itself. The usual cause is one device sensor that
already includes another, so the same energy is counted twice - a smart plug and
the appliance plugged into it, or a circuit and an appliance on that circuit. A
house-level input measuring the wrong circuit does the same.

The **Unreconciled Energy** figure on the Home Energy Advisor device shows how
much energy is involved.

### If one device really is inside another

This is common on houses metered at the breaker: a clamp on a circuit measures
everything downstream of it, so an appliance you also track separately is inside
both counters.

Tell Home Assistant, and Home Energy Advisor follows it:

1. **Settings** > **Dashboards** > **Energy**
2. Edit the **inner** device - the appliance, not the circuit
3. Set the device that already includes it

Nothing to configure here, and no restart. Your figures start accounting for it
from the next interval; figures already recorded are not rewritten.

Depth does not matter. A breaker containing a sub-circuit containing a plug
containing an appliance works the same way - each one names the device directly
above it.

**Both devices have to be the sensors Home Energy Advisor reads.** If the Energy
Dashboard names a device by another of its sensors - a yearly counter beside a
lifetime one, or an energy sensor where you track the device by its power - the
nesting is not applied, and a notification names the sensor to choose. Your
diagnostics download lists every nesting in force under `nesting`, and every
one the Energy Dashboard declares that was not applied, with the reason.

### What we cannot see

**If you do not record it, nothing detects it.** The notification above only
appears when the double count pushes your tracked devices past what your house
meter read. A circuit and its appliances that together stay *under* your house
total raise nothing at all, because nothing has overflowed - the two figures are
simply too high, and no check we have can tell.

So it is worth setting, even if nothing appears to be wrong.

## A notification says an energy input or the price has been unavailable

Home Energy Advisor carries on, but it cannot measure what it cannot see. Energy
used while an input was down is missing from the totals, and while the price is
unavailable it keeps using the last price it saw. Check the integration that
provides that sensor.

## Setup says a house input must be a total-increasing counter

Choose the cumulative energy meter, measured in kWh - not a power sensor in
watts, and not a sensor whose value goes up and down. The Energy Dashboard's grid
meter is the right kind, and if you have set that up the field is usually filled
in for you.

## My total is slightly above my house meter

Expected, if you have a home battery and meter enough for the losses to be
measured: grid import and **export**, generation, your house consumption, and
the battery's level with its capacity.

A battery gives back a few percent less than it took in, the difference lost as
heat or other battery losses. That energy was imported and paid for, so it is
counted, against a device called **Battery Losses**. It is kept separate rather
than spread across your appliances or left in Untracked because it is not theirs,
and because nothing you track will ever shrink it. Lost sunshine cost you
nothing, so it shows under Could have earned instead of Paid.

Your house meter measures what reached the house, and this energy never did. So
the two figures differ by roughly what the battery lost over the period you are
looking at. A few percent of what the battery moved is normal.

A gap far larger than that is something else - see the sections below.

## My total leapt when I set the battery level, on 0.5.0

**Fixed in 0.5.1.** Update, and it stops. Only 0.5.0 is affected, and only if you
filled in **Battery level** and **Battery usable capacity**.

If you cannot update yet, clearing those two settings stops it too.

How much is in your battery is otherwise worked out from its charge and discharge
meters alone, so anything leaving it a way those meters do not see builds up as a
balance that was never there. On a battery that has run for months that surplus
can be several times what the battery physically holds. Giving the level and the
capacity lets it be found and cleared, which is what those settings are for.
0.5.0 published the clearing as energy the house had used, so while it unwound, a
whole-home total could run at several times the house meter.

Figures already written into long-term statistics stay there. If the period you
care about is spoiled and you would rather start the totals again than live with
it, **Settings** > **Devices & services** > **Home Energy Advisor**, three-dot
menu, **Reset all totals**. That clears every figure and the history behind them
and cannot be undone, so it is worth being sure the wrong days matter more to you
than the right ones.

## My figures are far higher than my meter, or Untracked is enormous

Almost always a source sensor that was **replaced** rather than a fault in your
house. A new sensor starts its counter at a different number, and the jump from
the old one is not energy anybody used.

Home Energy Advisor refuses a reading that implies more power than a house can
draw, and raises a notification naming the input when it does. Figures that were
already wrong before that refusal stay wrong: they are part of the running
totals, and only starting those again clears them.

To clear them, once your sensors have settled: **Settings** > **Devices &
services** > **Home Energy Advisor**, three-dot menu, **Reset all totals**. That
zeroes every figure and clears the history behind them, which is what you want
here, because that history is what holds the wrong numbers. It cannot be undone.

If your figures are wrong and you have not changed a sensor, the diagnostics
download says what every reading was counted as - attach it to an issue.

## A notification says an energy input jumped by more than any house could use

The counter behind that sensor leapt, which is what replacing or rescaling a
sensor looks like from here, so the jump was not counted as energy. Accounting
carries on from the new counter's position and nothing needs putting right.

The limit is 100 kW of continuous draw, which is about 1.4 times the largest
domestic supply. If your site genuinely draws more than that, please open an
issue: the figure is fixed today and can be made adjustable.

## A notification says a meter recorded more than a home can use in one hour

This one is about the past, not the reading arriving now. Once a day Home Energy
Advisor checks the long-term statistics of your grid, house, generation and
battery meters, and of every meter in your Energy Dashboard, for an hour that recorded
more than 100 kWh. That is almost always a sensor that briefly read zero, or a
template that misfired, so Home Assistant counted its whole total as one hour's
use. The hour is wrong everywhere that reads it, your Energy Dashboard included,
and the plan comparison leaves it out.

It can also be a sensor's statistics starting again from zero, as when an
integration is set up again or after its data stopped for a while: the hour
then reads as a fall the size of everything recorded before it. The notice says
so, and suggests 0, since the energy across a restart is not known. Energy that
merely arrived late, after a meter's data stopped, raises no notice: the first
hour back is judged against 100 kWh for every hour since the meter's last row.

Open the notice. It says what the hour recorded, what probably happened, and what
it most likely should have been, worked out from the five minutes the jump
happened in where Home Assistant still keeps them, or from the same hour on the
days either side. Then choose to correct the hour or to leave it as it is.
Leaving it ignores the notice, and **Show ignored repairs** in the menu of
**Settings** > **Repairs** brings it back. You can also set the hour yourself in
**Developer Tools** > **Statistics**. Nothing is changed until you confirm a
correction, and the confirmation gives the value to set back should you change
your mind. A notice whose hour has been corrected, here or by hand, clears at the
next check.

The Energy Dashboard's cost or compensation for the same hour usually carries
the same glitch, priced, and has a notice of its own: one that recorded more
than 100 kWh could have cost at the dearest price you paid that week. Correct
either, both or neither.

## The plan comparison leaves some hours out

The line above the table says which hours and why. Where a price sensor a plan
follows, or your grid meters, recorded nothing for more than two hours, those
hours are left out of every plan, their daily charges too, so every plan is still
compared over the same hours. So is the grid meters' first hour back after such
a stretch, since it carries whatever they counted while nothing was recorded.
An hour a meter recorded more than a home can use in is left out the same way. Check the named sensor in **Developer Tools** >
**Statistics**: its state can look right while its statistics have stopped, as
happens when its unit is changed. A gap of two hours or less is bridged, since
that is a restart or a late reading rather than a fault.

## A device paused after its firmware updated

A firmware update can change what a device's counter counts in without changing
what it calls it - the same energy written as a number ten or a thousand times
larger, still labelled kWh. From the outside that is indistinguishable from a
device that has suddenly used a great deal of energy, or, if the number goes
down, from a counter that has restarted.

Home Energy Advisor compares each reading against what your house meter says the
whole house used over the same period. A device cannot use more than the house
it sits in, so a reading that claims to is not counted, and the device pauses.
You may get the "reporting more energy than the whole house" notification while
that lasts.

**It recovers on its own**, usually within the hour, and carries on counting
from wherever the counter now stands. Its energy for that period is not lost
from your house total - it goes to Untracked instead, so the totals still add
up. What is lost is knowing which device used it.

You may also get a notification saying **"An energy input's counter changed the
scale it reports in"**, naming the device and the factor - ten, a hundred or a
thousand. That is the same event, measured: the two sides of the jump differ by
a clean power of ten, which energy never does but a change of unit always does.

### Correcting it, if the counter does not put itself right

**First, work out which way is wrong.** This is the part nobody can do for you,
and it is why the notification does not offer to fix it. A counter that changed
by ten might have been broken by an update, or *repaired* by one - both have
happened here, four days apart, and they look identical from the outside.

Compare the device against itself:

- What is the appliance rated at? A 2 kW heater running half an hour is about
  1 kWh. If its counter moved by 10 kWh, the counter is reading ten times high.
- Does the device publish its own power sensor? Watch it while the appliance
  runs. Power in watts, over the hours it ran, should roughly equal the energy
  its counter gained.
- What did it read before the update? If you know it was sensible then, the
  side that matches it is the right one.

**Only once you are sure**, create a template sensor that scales the reading and
point Home Energy Advisor at that instead. Read this rather than copying it: the
`/ 10` below is an example, and using the wrong operator or the wrong factor
leaves you further out than you started.

```yaml
template:
  - sensor:
      - name: Corrected Plug Energy
        unique_id: corrected_plug_energy
        state: "{{ states('sensor.YOUR_SENSOR') | float(0) / 10 }}"
        unit_of_measurement: kWh
        device_class: energy
        state_class: total_increasing
```

Three things that matter more than they look:

- **`/ 10` is a guess until you have checked.** Multiply instead if the counter
  is reading low, and use the factor the notification named, not this one.
- **Keep all three of `unit_of_measurement`, `device_class` and
  `state_class`.** Without them the sensor will be refused when you choose it.
- **`state_class: total_increasing` must stay**, because the original is a
  counter that only climbs. A corrected sensor that reports a measurement
  instead would be misread as energy on every reading.

Then repoint the device: **Settings > Devices & services > Home Energy Advisor**,
the device, **Configure**. Counting restarts from the new sensor's position;
figures already recorded are not rewritten.

**This fixes our figures only.** Your Energy Dashboard, and anything else using
the original sensor, is still reading the uncorrected one - so repoint those too
if you rely on them.

**Please open an issue either way.** A counter that settles permanently at a new
scale is worth us knowing about: which device, which integration, and which
direction it went.

## Untracked is a large share of the bill

Untracked is everything in the house you have not added as a device, so on most
homes it starts out large. It is what makes the figures add up to what the house
really used, so it is doing its job.

To shrink it, track more devices. **Discover devices to track**, in the
integration's settings menu, lists the energy and power sensors that are not
tracked yet.

## The total does not match my electricity bill

Home Energy Advisor counts what the metered energy cost at the price at the time.
Standing charges and payment for exported energy are not included, so the total
is usually lower than the bill. See
[What Actual Cost does not include](https://github.com/consultingtedds/ha-home-energy-advisor#what-actual-cost-does-not-include).

## My figures disagree with the Energy Dashboard

Over a day they agree. Inside the current hour they cannot, and that is the
twenty-minute wait doing its job: Home Energy Advisor holds an interval open so
that a meter reporting every half hour has its reading placed in the hour it
belongs to, while the Energy Dashboard settles on the hour.

On the cost-over-time chart the interval still being counted is drawn faded,
with a note saying so, so a bar that looks short is one that is still filling
rather than a figure to compare.

## Paid or Could have earned reads low after a restart

Check how your price sensor behaves while whatever feeds it is not running. A
price is taken as the price for as long as the sensor shows it, and 0 is a real
price: plenty of tariffs have free hours, and a price of 0 is counted as free.

A common way to end up with 0 by accident is a template that copies a price from
another sensor with a default, such as `float(0)`. Whenever the source is
unavailable - while Home Assistant starts up, or while the integration or flow
behind it reconnects - the template shows 0, and that time is counted as free
energy, or as exports that would have earned nothing.

Let the template go unavailable instead. While a price sensor is unavailable,
Home Energy Advisor keeps using the last price it had, so a gap does no harm:

```yaml
template:
  - sensor:
      - name: Export price
        unit_of_measurement: "EUR/kWh"
        state: "{{ states('sensor.my_price_source') | float | round(5) }}"
        availability: "{{ has_value('sensor.my_price_source') }}"
```

Use your own source sensor and currency. Figures already counted at 0 stay as
they are; from then on, a gap keeps the last real price.

## Paid shows in hours I used no grid

Expected if you have a battery. Home Energy Advisor shows what each device cost
to run, so a cost is shown when the energy is *used*, not when it was bought.
Energy the battery gives back is paid for at what it cost to put in.

Say the battery charges from the grid at midday, and the aircon runs on it
through the night. The grid energy was bought at midday, but it is the aircon
that used it, overnight. So the cost appears against the aircon, in the hours
it was running, even though nothing came from the grid then. The midday hours
show only what the house itself used. What you paid over the day is the same
either way; it is shown where the energy went.

If you charge your battery from the grid while your generation is producing,
such as in sunny hours, check **How your battery charges**, in the house
settings, is set to **From the grid while you're generating**. Otherwise that
charge is taken as your own generation, and the evening reads as free.

## Self-sufficiency is lower than the Energy Dashboard's

Expected if you have a battery that sometimes charges from the grid. The Energy
Dashboard's gauge counts everything the battery gives back as your own, even
energy it was charged with from the grid overnight. Home Energy Advisor counts
only your own generation the battery stored, such as solar, and shows the rest
as **From battery (grid)**.

Three things can make it lower still:

- **A period from before the update that added stored generation.** Battery energy
  from then counts as charged from the grid, because nothing recorded where it
  came from. The gap closes as those days fall out of the period you pick.
- **Energy already in the battery at the update** counts the same way, until
  the battery has emptied and filled again.
- **How your battery charges**, in the house settings, decides the minutes when
  the battery charges while the house also uses the grid. **From the grid while
  you're generating** is only for a battery charged from the grid then. If
  yours grid-charges only at night or on a cheap afternoon rate, or your
  generation feeds it directly, choose **Mainly from generation the house
  doesn't need**: it still counts that grid charging. If yours never takes grid
  energy, choose **Only from your own generation**.

## HACS is not offering the update yet

HACS learns about new releases on its own schedule, not the moment one is
published, so a new release can exist for a while before your instance is told
about it. **Check for updates** under Settings > System will not change that,
because it asks HACS rather than GitHub.

To fetch it now: **HACS** > **Home Energy Advisor** > three-dot menu > **Update
information**.

## The dashboard is missing after installing or updating

Restart Home Assistant after installing or updating, then reload the page in your
browser. The dashboard appears under **Add dashboard** once the integration has
loaded.
