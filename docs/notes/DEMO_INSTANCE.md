# The demo instance - running it, and retaking the screenshots (2026-09-10)

> A throwaway Home Assistant in a container, holding an invented household, used
> to photograph the product for the README and to break things somewhere that is
> not the maintainer's home. Built under HEA-80. Everything lives in `demo/`.

## Why it exists

The README needs pictures, and a picture of the reference instance is the one
artefact this project must never publish: a week of per-device energy is an
occupancy trace whatever the labels say. Doctoring real screenshots fails twice
over - every leak has to be caught by hand, and the numbers themselves are the
disclosure. So nothing real is ever in frame. The house comes from
`demo/house.mjs` and the figures from `demo/seed.mjs`, and neither has ever met
the reference instance.

It has turned out to be worth more than the screenshots. Three defects were
found here in a day: HEA-117, HEA-119, and the real cause of HEA-114, whose
previous fix had shipped green against an inference that the demo disproved in
minutes.

## What it cannot answer

The integration here is real, installed and configured through its own flow. The
**figures are not**. `demo/seed.mjs` writes a year straight into long-term
statistics with `recorder/import_statistics`, so nothing in a screenshot was
computed by the accounting engine, and no statistic here was compiled from
recorded states.

That is the right trade for pictures and for anything the frontend does, and it
rules out a whole class of question. Nothing that depends on Home Assistant
compiling statistics *from states* can be asked here - reset behaviour and the
long-term statistics compiler among them (HEA-122 was settled against the real
recorder in `tests/test_reset_statistics.py` instead). Running `reset_totals` on
the demo would clear the seeded figures and prove nothing.

What this instance tests well is setup, discovery, the flows, the dashboard and
the cards.

## Running it

Docker Desktop has to be running. Nothing else is needed.

```bash
node demo/run-e2e.mjs      # build a house, assert against it, repeat in Spanish
node demo/reset.mjs        # throw the house away, leave a container ready
node demo/setup.mjs        # onboard, build the rooms, fill in the Energy Dashboard
node demo/screenshots.mjs  # drive the flows, seed a year, photograph everything
node demo/cold-load.mjs 10 # load the dashboard cold N times and count what renders
```

`screenshots.mjs` seeds as it goes, so it is the only one to run for a rebuild.
`seed.mjs` can be run alone when only the figures need changing.

## The end-to-end checks

```bash
node demo/run-e2e.mjs          # both languages, then tear the container down
node demo/run-e2e.mjs es       # one language
node demo/run-e2e.mjs --keep   # leave the instance up to poke at
node demo/run-e2e.mjs --engine # no seed: assert what the engine computed
node demo/e2e.mjs              # assert against a house that already exists
```

About half an hour a language, because each rebuilds the instance from nothing
and the recorder takes most of that importing the seeded year (HEA-347).

### The two modes, and what each is worth

This matters more than the command list, because the default mode does **not**
test the accounting at all.

By default the year is **seeded**: figures written straight into statistics,
which is what lets a container ten minutes old show a dashboard worth asserting
against. That proves the display path end to end - the strategy, the cards, the
bundle, the entity ids - and proves nothing about the engine. The cards are
being checked against numbers we handed them.

`--engine` seeds nothing. The demo's meters advance on their own, the engine
accounts for them, and every figure on the page is one it computed. It asserts
the product's central claim, that per-device costs plus the Untracked remainder
reconcile to the whole home, and then that the card shows the figure the engine
produced - which is the only check that crosses engine, sensor, recorder,
statistics compiler and card in one go.

**It costs about an hour, and that cost is not removable.** The engine closes an
interval only once it is `lateness + BUCKET` behind the clock, fifteen minutes
plus five, because a counter reporting every half hour is still describing
energy that arrived earlier. So a fresh install publishes nothing for twenty
minutes *by design*. The cards then read hourly statistics, which Home Assistant
compiles at the top of each hour. A test that shortened either would be testing
a product we do not ship.

One language only, by default. What it asserts is arithmetic, and the same
arithmetic holds whatever the entity ids are called.

Run the default after a card change. Run `--engine` before a release.

### What engine mode proves, and what it does not

The demo's meters are template sensors built on `now()`, and Home Assistant
re-renders those every minute, so they genuinely advance: grid import moves
0.030 kWh in two minutes against a declared 0.90 kWh/hour, which is exact. The
engine is being fed moving inputs, not a frozen instance.

**But they advance smoothly, and that makes this a shallow test of the
accounting.** Every counter is linear in wall-clock time. So engine mode proves
the engine runs in a real container, allocates across real devices, prices
against a real tariff sensor and reconciles - and it exercises none of the cases
that have actually produced defects here:

- a coarse counter that reports once every thirty minutes, and the late-arrival
  reallocation that needs (ADR-0006, HEA-48)
- a battery whose stored-cost ledger has a meaningful weighted average behind it
- a price that moves inside the window, rather than stepping twice a day
- a source going unavailable, resetting, or reporting an implausible jump

Those are covered by the golden-master replays in `tests/` against captured real
history, and by the validation week in `notes/VALIDATION_WEEK_2026_08.md`. **The
engine's correctness rests on those.** Engine mode's contribution is narrower
and still worth having: it is the only check that the whole chain - engine,
sensor, recorder, statistics compiler, card - carries a figure end to end
without losing or distorting it.

Do not read a green engine run as "the accounting is right". Read it as "the
accounting ran, reconciled, and reached the screen intact".

**They are not one of the five gates**, deliberately. They are slow, they need
Docker, and Home Assistant ships monthly and will break them periodically. Run
them when the answer matters: before a release, or after a change to the cards.

### What they are for

The card unit tests mount a card against a double written from the same belief
as the card, and a double like that cannot disagree - HEA-84 shipped broken past
501 green tests. These load the real dashboard in a real Home Assistant and read
what a household would see, which makes them the only tests here that can tell
us we were wrong.

They assert **figures, never pixels**. A screenshot comparison rots against
Home Assistant's own UI within a release or two, and then everyone learns to
ignore it.

There is one measurement here that is not a figure on the page: whether
revealing a row's cost range changes any column's width. That is a layout
question, a browser is the only thing that can answer it, and it is asserted as
a number rather than compared as an image.

### The house turns the cost range on

The per-device range is opt-in (ADR-0016), so a demo house left alone publishes
no bound statistics and the range cannot be rendered at all. `configure.mjs`
turns it on through the options flow and `seed.mjs` writes the two bound
statistics wherever the entity ids exist.

In **both** passes. The bound sensors carry translated entity ids like every
other concept, so the Spanish pass is the only thing that would catch a
translated id nothing reads - the fault that rendered every card empty on a
Spanish install.

The house still covers the other path. The untracked remainder is derived rather
than priced from a device's own energy, so it publishes no bounds and sits in
the same table as a row without a range.

The seeded bounds **bracket the actual cost by construction** rather than
approximating it. Generation is free whichever way an hour went, so only the
energy that came off a meter can be priced differently, and every price it could
have carried lies between the cheapest and dearest the tariff and the stored
energy allow. Pricing all of it at each end therefore contains the real figure,
with nothing to drift out of step with the engine.

`screenshots.mjs` drives its own flow and is untouched, so the README images
still show the product as a household meets it.

### Why the Spanish pass rebuilds the instance

Home Assistant builds an entity id from the entity's translated name, and it
does that once, when the entity is first registered. The registry then keeps
that id forever, keyed by `unique_id`: deleting the integration and adding it
back restores the ids it had before. So a Spanish pass cannot be a language
switch on a running house - it needs an instance whose language was Spanish
before the integration created anything.

Only the *instance* language changes. The account stays English, so the browser
automation keeps meeting English menus while the ids underneath it are Spanish.

That pass earned its cost immediately. It found that every card rendered "No
devices are being tracked yet." on a Spanish instance with nine tracked devices,
because `hea-devices.js` hardcoded the English entity id of the sensor that
lists them - five lines below its own comment explaining why that is wrong
(HEA-126). Three places in this harness had the same bug.

### What they still do not cover

Everything in *What it cannot answer* above, and one thing more: anything a
chart draws to a canvas is invisible to them. The figures they read are the ones
in the DOM, which is roughly what a screen reader would reach.

## Retaking the screenshots

Most of them can be retaken at any time: run `node demo/screenshots.mjs` and the
images in `docs/images/` are overwritten.

**The two setup shots are the exception.** They photograph a flow that exists
only on an instance that has not been through it, so retaking those means
`reset.mjs` and `setup.mjs` first. The script notices an instance that is
already configured and says so rather than failing.

## Changing what the pictures show

`demo/house.mjs` is the whole household in one file: floors, rooms, devices,
which sensor each device reads, how much energy it uses, when it runs, and how
its energy splits across grid, generation and battery. Change it and rerun.

The plans, the installation costs and the bill are in the same file (HEA-346),
and `demo/tariffs.mjs` enters them through the integration's own flows after the
seed. The bill is last month's, written from what that month was charged: kept
first with placeholder figures, read back through the bills card's check, then
corrected, so its energy agrees and its daily charge is deliberately a few cents
out. The plans card and the Tariffs tab are photographed over the last seven
days, because plans a day apart differ by cents.

**The seeded year (HEA-347).** The house meters, the prices and the export
earnings cover the last day of the month thirteen months back to the current
hour, so twelve whole months are always complete and payback can project a
date. The "saved before the records" entry runs up to that first day. The year
has seasons, from `demo/seasons.mjs`: less sun and shorter days in winter, the
heaters in winter, the air conditioner and the fan in summer. The battery takes
part only from the day it was installed.

**The devices get only the last five weeks.** Their figures are built over the
whole year, so the house meters are their sum, but only the five weeks are
written: Home Assistant imports a statistic a row at a time, about a minute for
a year of hours, and a year of all 160 statistics made a rebuild two and a half
hours. Payback, the plan comparison, the bill check and the Energy Dashboard read
only house-level statistics. A device card over "this year" shows five weeks.

A device's saving comes mostly from **when** it runs, not from its shares.
Generation is worth something only while the sun is up, so a midday timer saves
most of its cost and the same device run at eight in the evening saves nearly
none. That is what produces the range on the cards, and it is the argument the
README makes in words.

## Things that cost an afternoon to learn

- **Names go through the privacy checker before they land.** `scripts/privacy_check.py`
  refuses a room word joined to another word, and compares against the local
  list of the maintainer's real hardware. Two device names picked for the demo
  came back as real ones. Images are the one thing the checker cannot read, so
  the guarantee comes from everything in them being generated from a file that
  it can.
- **Statistics imports do not replace what is already there.** A reseed over
  existing figures silently keeps the old ones and reports success. The seed
  clears each statistic before writing it.
- **The recorder's database cannot live on the Windows-mounted `config/`.**
  SQLite there commits so slowly that the seeded year never finished. It lives
  on the `recorder` volume (`compose.yaml`), which `reset.mjs` empties like the
  rest.
- **An import is acknowledged long before it is readable.** The recorder works
  through its queue a statistic at a time, so the seed reads every statistic
  back and waits for as long as more keep arriving, giving up only after three
  minutes with no progress.
- **Home Assistant rejects an imported statistic dated in the future**, and
  rejects the whole series rather than the offending rows. So the seed stops at
  the current hour, which leaves today part-finished, and the screenshot run
  steps the picker back to the last complete day rather than photographing a
  morning where half the house has not run yet.
- **A kept instance is only right for yesterday and earlier once it has been up
  an hour.** The seed ends each statistic on its running total, while the
  integration's own sensors started from zero when the container came up. The
  first hour Home Assistant compiles from the live sensors books the drop from
  one to the other as a change, so every figure falls back by its whole seeded
  total in that hour - seen on 2026-10-14 as -6.52 on a cost and -41.6 kWh on its
  energy. Any period including today then nets to about nothing, and a card that
  only shows something where it is non-zero, such as Could have earned, quietly
  doesn't. The checks never meet it because they step back to yesterday before
  the first live hour compiles; under `--keep`, pick yesterday or earlier.
- **Start `--engine` from a stopped container, never straight after `--keep`.**
  On 2026-10-14 an engine run started over a kept instance that had been up for
  hours failed the one check that matters - the card showed 0.34 where the
  engine had computed 0.8089 - and the same code passed 20 of 20 from a removed
  container. The reset deletes the database and `.storage` while Home Assistant
  is running and then restarts it, and what survives that on a long-running
  instance was not pinned down. `node demo/reset.mjs` and then stopping the
  container first is enough.
- **The recorder commits on its own schedule.** Counting the imports that were
  made says nothing about what is readable; the seed reads every statistic back
  before reporting success.
- **A device added through the flow is not immediately in the devices sensor.**
  Its entities exist within a second, but the sensor that names them catches up
  on its own refresh, which has taken over half a minute.
- **Entity pickers are search dialogs, not combo boxes.** They focus their own
  search box, so the value is typed rather than filled, and a click that misses
  lands on the dialog's scroll lock. Forcing a click past Playwright's
  actionability check puts it through at coordinates the results overlay is
  covering: the row highlights, the dialog closes, and the field stays empty.
- **Verify, never count.** Every step that reports success checks the thing it
  claims to have done. The first version of the device loop cheerfully reported
  adding nine devices having created none.
- **Measure the wait; never guess it.** On 2026-10-05 four runs in a row failed
  because every budget in the harness had been guessed and this container is
  slower than all of them: the *first* device took over a minute to publish its
  figures. Two of those failures were diagnosed as a stall that was not one. The
  device loop now waits for each device to publish before adding the next, with
  four minutes to do it, and a full two-language run takes about forty.
- **A wait that gives up now says which it is** (HEA-193). It names the devices
  that are not ready and separates those missing from the list from those listed
  while carrying no statistics, which are different causes. It says "unchanged for
  3m 1s" where nothing has moved rather than implying progress, and prints the
  entry's state, its settings, the accounting snapshot's age and entities per
  subentry, so a failure can be read without writing a probe against the
  container. A subentry at zero entities is marked. Under `--keep` it says when
  the house it leaves behind is incomplete, because an empty dashboard otherwise
  looks like a card defect.
- **Two of the devices are breaker clamps**, which exist to exercise the
  hierarchy (HEA-153). One has three metered appliances on it plus its own load;
  the other has nothing on it and is the control, because a feature that treats
  both the same is not doing anything. `house.mjs` declares `contains`, and
  `setup.mjs` turns that into the Energy Dashboard's `included_in_stat` - the
  only place the hierarchy is described, because that is the only place the
  integration reads it from.
- **`included_in_stat` must be omitted, not null.** Home Assistant validates it
  as a string and refuses the whole `energy/save_prefs` call over a single null,
  which is how it expects "this device has no upstream" to be said.
- **A clamp's template sensor reads gross.** The breaker's rate is the sum of the
  appliance rates on it plus its own, so engine mode has something real to net.
  Change an appliance's rate and the clamp's has to move with it, or the circuit
  reads as having carried less than its parts.
