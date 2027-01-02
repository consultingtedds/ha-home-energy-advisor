# MVP Delivery Plan - Device Cost Accounting

> Agreed 2026-07-11, revised 2026-07-11 after critical review (see Revision
> note below). This is the working plan for the MVP defined in `PRD.md`.
> Tracked in the maintainer's private issue tracker as project *MVP - Device Cost
> Accounting*; the `HEA-nn` references throughout these docs are its issue ids.
> They are provenance markers, not required reading - see `CONTRIBUTING.md`.
> Decisions recorded here are candidates for ADRs (see Epic 2); once an ADR is
> accepted it supersedes the corresponding summary below.

## Revision note (2026-07-11)

The original plan shipped a binary solar gate as the MVP accounting model.
Critical review showed it violates the aggregate invariant - the sum of
device "actual costs" can exceed the house's real import cost by an order of
magnitude when the deficit is small relative to tracked draw, and it prices
battery-covered energy at live import rates. Decision: **accuracy is the
product** - the MVP implements full source allocation from day one, falling
back to a deficit-capped model only if a hard blocker emerges. The July 2026
binary-gate validation figures remain useful as fixtures and historical
reference, not as target outputs.

## Decisions made

| Decision | Choice | Rationale |
|---|---|---|
| Product form | Native Home Assistant custom integration (`custom_components/`, config flow, HACS-installable) | Preferred direction in `IMPLEMENTATION_IDEAS.md`; the manual validation (`notes/AIRCON_COST_EXPLORATION.md`) proved the data foundations; template-helper prototyping would be throwaway work that doesn't scale to 14+ devices |
| Cost attribution | **Full proportional source allocation** behind a pluggable `CostAllocationStrategy` interface | Per interval, house consumption is served by grid import (live price), solar (0 at margin), and battery discharge (stored cost). Each bucket is allocated across tracked devices + remainder in proportion to draw. Restores the invariant Σ device costs = real costs; honest in the winter Predbat regime. Binary gate rejected (aggregate over-charge); deficit-capped model is the recorded fallback |
| Battery pricing | **Tracked stored cost**: charge ledger (grid charge at live import price, solar charge at 0), discharge priced at weighted average stored cost | Predbat charges cheap overnight (€0.093) and discharges at peak; flat-rate or free would misprice winter substantially |
| Energy-balance decomposition | **Adaptive** (ADR-0005): derive house-served sources (grid→house = import − grid-charge, battery→house = discharge, solar→house = remainder) from raw meters - residual model (house-load anchor) when a load sensor exists, else full-balance (generation + export). Added during HEA-21 | Raw grid import includes battery charging; feeding it in raw double-counts and breaks the aggregate invariant. Households differ in available sensors, so adaptive serves both Energy-Dashboard users (export + generation) and those with a house-load sensor. Requires adding grid-export to the HEA-20 config |
| Interval model | Engine buckets on **5-minute intervals**; coarse energy deltas are spread across the intervals they span | Allocation needs synchronized cross-device intervals; 5 min balances fidelity vs noise; to be justified in ADR-0002 |
| Solar & battery inputs | **Optional** in config | Without them, Actual = naive cost and the product still serves the (large) no-solar HA population as a per-device TOU cost tracker - PRD target users explicitly include tariff-only households |
| Remainder bucket | House consumption minus tracked devices = an "Untracked" pseudo-device with the same cost sensors | Answers "which devices drive my bill" honestly (shows the unexplained share) and doubles as a live reconciliation check |
| Build on native foundations | Prefer existing HA machinery over reimplementation: config flow pre-fills from **Energy Dashboard preferences**; daily/weekly/monthly/quarterly/yearly totals via **auto-created native `utility_meter` helpers** (PowerCalc-style); power-only devices via **auto-created native Integral helper** | "Don't rebuild what exists." Default cycles: daily + monthly; weekly/quarterly/yearly as a global opt-in (entity-count discipline: all-on would create ~200+ helper entities across 14 devices). Lifetime totals are the integration's own sensors. Feasibility of programmatic helper creation validated early in Epic 4; internal implementation is the recorded fallback. **Amended by ADR-0008 (2026-07-28):** cycle helpers are a day-to-day *convenience*, not the mechanism for period accounting - a `utility_meter` is a fixed-period accumulator and cannot answer an arbitrary range. Long-term statistics, which the integration's own sensors already emit, are the substrate for "what did this cost between any two dates" |
| Export opportunity cost | **Deferred, post-MVP** - explicitly documented | Solar-covered energy forgoes export revenue, so MVP Solar Saving is knowingly optimistic; documented in ADR-0002 and README, tracked as a backlog issue |
| i18n | **Day one**: `strings.json` + `translations/` (en, es; ru added 2026-09-22 and fr 2026-12-11, each on a household's request) | Same discipline as the retirement platform; retrofitting translations is worse than starting with them. Parity between the files is test-enforced, because a key missing from one is invisible on an instance running another |
| Quality gates | ruff (strict) + mypy (strict) + pytest coverage ≥90% enforced in CI; **SonarQube as a local pre-commit gate** (existing local server, same `sonar-check.sh` workflow as the retirement repos), never a CI-blocking step | Revised 2026-07-12: with the server and workflow already in place the marginal cost is near zero, and Sonar adds what ruff+mypy don't - cognitive-complexity enforcement (the mechanism behind the "orchestrators read as linear steps" rule), cross-file duplication detection, and the new-code quality-gate ratchet. CI stays green without it so external contributors are never blocked; revisit SonarCloud (free for OSS) if the project attracts contributors |
| Local dev environment | **WSL (Ubuntu-24.04) + uv**, Python 3.14, venv at `~/.venvs/hea` - not Windows | Discovered 2026-07-12 while building the CI pipeline: Home Assistant imports `fcntl` (Unix-only) and `pytest-homeassistant-custom-component` loads as a pytest plugin, so on Windows `pytest` dies at collection even for tests with no HA imports. Windows is not a supported HA platform and never will be. WSL also makes the local pre-commit gate byte-identical to CI (same Linux, Python and HA versions), so the gate genuinely predicts CI rather than approximating it. ruff and mypy do still run natively on Windows - they never execute the code - but the split is not worth maintaining |
| Workflow | TDD, conventional commits with ticket scope (`fix(HEA-nn):`), direct-to-main, append-only ADRs, a standing checklist of project rules | Carried over from the maintainer's other projects and tuned for Python/HA; `docs/CRITICAL_INSTRUCTIONS.md` is the checklist |
| Tracking | Linear team **Home Energy Advisor (HEA)**, one project "MVP - Device Cost Accounting", epics as parent issues | Clean separation from retirement-platform work |
| Distribution | Public GitHub repo under `consultingtedds`, MIT licence, HACS custom repository first; HACS default store since 2026-10-24 | HACS requires a public repo; matches the charter's Open Source First principle (MIT is the norm for HA custom integrations). Public repos get unlimited GitHub Actions minutes |

## Architecture

Scope: the product tracks **any device sharing power or energy data**. The
instance survey (`notes/DEVICE_SENSOR_SURVEY.md`) found five behaviour
patterns; energy sources are normalised before allocation.

```
Accounting engine (pure Python, no HA imports)
  • EnergySource normalisation:
      CumulativeEnergySource - total_increasing counters, handling resets
      (power-only devices arrive as energy via auto-created Integral helpers)
  • Interval ledger (5-min buckets): per-bucket house energy balance -
    consumption = import + solar_used + battery_discharge; device deltas
    spread across the buckets they span
  • Battery stored-cost ledger - charge events priced at source
    (grid @ live import price, solar @ 0); discharge at weighted avg cost
  • CostAllocationStrategy interface →
      ProportionalAllocationStrategy (MVP): each source bucket allocated
      across tracked devices + remainder by share of draw
      (fallback if blocked: deficit-capped per-device model)
        │
        ▼
HA integration layer (custom_components/home_energy_advisor/)
  • Config flow: house-level inputs (grid import, solar, battery,
    house consumption - pre-filled from Energy Dashboard preferences;
    solar/battery optional) + price entity + currency
    + per-device (name, energy or power sensor); options flow
  • Auto-created native helpers: utility_meter cycles (daily+monthly
    default; weekly/quarterly/yearly opt-in), Integral for power-only
  • Per tracked device + "Untracked" remainder: Energy Used, Actual Cost,
    Cost at Grid Price, Cost Savings, and energy split by source
    (grid/generation/battery); RestoreEntity; monetary/
    total_increasing classes; diagnostics + Repairs; strings.json + en/es
        │
        ▼
Presentation
  • Documented Lovelace dashboard using core cards (comparison + per-device
    + untracked share)
  • Custom card only if evidence demands it
```

## Epics and tickets

### Epic 1 - Foundation
1. ~~Create public GitHub repo~~ (done 2026-07-11); hassfest-compliant integration skeleton (`manifest.json`, `hacs.json`)
2. CI: ruff, mypy, pytest + coverage gate, hassfest action, HACS validation action, commitlint
3. Pre-commit hooks + husky/commitlint local setup
4. Ways-of-working docs: `CRITICAL_INSTRUCTIONS.md`, `TESTING_STANDARDS.md`, `DOCUMENTATION_STANDARDS.md`, `CONTRIBUTING.md`, ADR template

### Epic 2 - ADRs
1. ADR-0001: Native HA integration (over template helpers / AppDaemon)
2. ADR-0002: Cost attribution - full proportional source allocation; 5-min interval model; battery stored-cost pricing; binary gate rejected with reasons; deficit-capped fallback; export opportunity cost deferred with bias documented
3. ADR-0003: Entity naming - finalise Energy Used / Actual Cost / Cost Without Solar / Solar Saving + Untracked remainder naming
4. ADR-0004: EnergySource taxonomy - cumulative counters natively; power-only via auto-created native Integral helpers; `total` state_class and forecast/false-friend sensors out of MVP scope
5. ADR-0005: Energy-balance decomposition - adaptive (residual / full-balance / import-only) derivation of house-served source energies from raw meters, so the aggregate invariant holds (mid-implementation discovery, HEA-21)
6. ADR-0006: Late-arrival correction policy - retained-context ring reallocates coarse-device energy that lands past the finalisation watermark; Untracked derived (`total` state_class); whole-home total exposed; `state_reported` tracking (HEA-48)
7. ADR-0007: Monetary cost sensors are `state_class: total`; Cost Savings is not cycle-metered (HEA-49)
8. ADR-0008: Long-term statistics are the period-accounting substrate - a `utility_meter` is a *fixed-period* accumulator and cannot answer an arbitrary range, which is the question the product exists to answer; cycle meters are demoted to a day-to-day convenience, HEA-51's by-source sensors are never metered, and HEA ships its own Lovelace card (HEA-40)
9. ADR-0009: Name the pricing rule, not the absent hardware - "Cost Without Solar" becomes **Cost at Grid Price**, and `SourceKind.SOLAR` becomes `GENERATION`, because the figure covers battery arbitrage (grid energy time-shifted, not solar) and any non-metered supply (wind, hydro, a generator). Supersedes that one name in ADR-0003; done in the HEA-57 reset deploy, when clearing statistics makes it free (HEA-61)
10. ADR-0010: A sensor's shape does not establish its fitness - `device_class`/`state_class` gate whether a reading *can* be interpreted; whether it is true, arriving, or already counted is asked separately at suggestion time (discovery semantics), add time (lenient, the user is explicit) and ingest time (continuous plausibility). Names the pattern behind four defects - HEA-54, HEA-60, HEA-64, HEA-66 - each a well-formed sensor that was nonetheless the wrong answer
11. ADR-0011: Migrate the generation storage key - `solar_entity` becomes `generation_entity`, superseding ADR-0009's decision 3. That decision weighed a migration against a benefit it judged zero; the key is in fact read across the coordinator, discovery and the config flow, so leaving it applied the renaming principle only to the surface. Done now because the cost is at its floor (no tags, one installation) and a migration mechanism has to be proven at some point. The migration is deliberately untested and deliberately throwaway (HEA-68)
12. ADR-0012: Reuse Home Assistant's energy period selection, don't rebuild it - `energy-date-selection` is a core card usable on any dashboard, and energy cards coordinate through a shared collection, so HEA's cards subscribe to Home Assistant's own picker rather than owning a date range. Removes the largest piece of HEA-50's scope, keeps both dashboards behaving identically, and settles HEA-39: negative Cost Savings renders below the axis, the convention the Energy Dashboard already uses for export and battery charge. The frontend-internals dependency is isolated to one adapter module (HEA-50)
13. ADR-0013: Reuse Home Assistant's chart component, don't draw our own - refines ADR-0012 decision 4 (which excludes HA's energy *cards*) by deciding what HEA's own cards draw *with*, and corrects a misreading of ADR-0008 along the way (HEA-50)
14. ADR-0014: Price overdrawn energy at the marginal import rate - when tracked device draw exceeds the consumption the house meters accounted for, the excess is charged at the import rate in both the live and late-arrival paths, rather than diluting a fixed cost across inflated energy (which priced devices 3-6× under the tariff) or booking it free (which the late path did). Amends ADR-0002's clamp and ADR-0006 decision 2. Makes Cost Savings exactly invariant to the residual overdraw, where dilution would have manufactured a saving from it (HEA-74, HEA-77)
15. ADR-0015: Carry the remainder's deficit, don't clamp it per bucket - flooring the remainder at zero rectifies a zero-mean signal, so published whole-home energy exceeded the metered house by a bias that never cancelled (+1.9 % over 72 h, +3.2 % post-HEA-74). The house meter and the device counters agree eventually and never instantaneously - up to 6000:1 apart in sampling rate - so the deficit is carried and repaid instead, expiring after `MAX_QUIET_SPAN` (a derivation, not a second knob). Both the live and late-correction paths clamp, and the late one dominates. Refines ADR-0006 and narrows ADR-0014 to the unpayable case; published allocations stay non-negative (HEA-81). **Decision 5 amended by HEA-85**: charging the overdraw at import and refunding it later was right about the money and wrong about the timing - a withdrawal can only land in the bucket that discovered it, so two adjacent hours of near identical draw published +€0.105 and −€0.118 and told the household they had been *paid* to run their appliances. The charge is now suspended until the debt settles, falling due once at the repaying interval's blend or at import on expiry. Zero negative hours over the same capture, whole-home and per-device, total unchanged to the cent; the cost is ~1.5 % of the running bill unpublished at any moment, median 67 min
16. ADR-0016: Publish the cost bounds reporting latency permits - a coarse step accrued somewhere inside a 30-90 minute span and nothing says where, so a device's cost is knowable only to a band: **+27.9 % household-wide, +8.1 % to +1252 % per device**, because a span can hold a bucket served by the sun and a bucket served entirely by the meter. (The ADR first quoted ±6.0 %, which measured the *import*-price range - the uncertainty in Cost at Grid Price, not in Actual Cost; the corrected figure is in the ADR.) The band cannot be derived from reporting cadence - it depends on price volatility during the hours a device runs - so the engine computes it and publishes floor/ceiling as costs, which aggregate over a period where percentages cannot, and which render as a money range: `(ceiling − floor) / actual` explodes on a near-zero cost, the same trap that sank HEA-75. Whole-home always, per-device opt-in; the Untracked remainder has no span and so no band (HEA-83)
17. ADR-0017: Reuse before build, in that order - Home Assistant core, then an existing community component, then our own, each step taken only when the one before is *measured* to fall short. Written because ADR-0008 decision 4 hardened PLAN's own "custom card only if evidence demands it" into "a separate install is disqualifying": it assessed *core* cards, excluded community ones by a premise it never argued, and ADR-0012 and ADR-0013 then cited that premise as settled law. ADR-0013 had already diagnosed the exact failure - "'this option is excluded' was quietly promoted into 'therefore mine is the only one left', without checking the middle" - corrected it for HA's bundled chart component, and left it standing one line below for community ones. **Nothing shipped is reopened**: re-examined, every conclusion holds, and the HACS period picker would not even have removed ADR-0012's coupling to frontend internals, since it creates the same shared collection. What changes is that "requires a separate install" becomes a cost to weigh, and rejecting an existing component now needs a reason of its own - capability, maintenance or fit, with evidence. Expect it cited on the Sankey view and on HEA-86

18. ADR-0018: The frontend is not English - card strings join the integration's
    own `strings.json` + `en`/`es` under a `cards` category fetched over
    `frontend/get_translations`, and the frontend never constructs an entity or
    statistic id. Written after an audit found ~45 hardcoded English card strings
    *and* a latent total failure: `hea-statistics.js` builds ids as
    `sensor.${key}_${english_suffix}`, but HA derives `object_id` from the
    *translated* name in 41 languages including `es`, so every card renders empty
    on a Spanish install. The file already carried a comment stating the rule it
    broke (HEA-89, HEA-88)

19. ADR-0019: Two colour vocabularies - identity on the mark, verdict on the
    figure. Colour arrived one ticket at a time and by HEA-104 three schemes
    were in use with nothing saying how they related, while `--success-color`
    was simultaneously Saved's *identity* and the *verdict* for good news. A
    concept's identity now goes on a swatch beside its label and never on the
    number, which the verdict owns; Would have paid takes no fill at all,
    because it is Paid + Saved by construction and so is the container rather
    than a third quantity. Where the two disagree - a negative saving - the mark
    holds the identity and the figure takes the verdict, which a chart cannot do
    because there the bar is the only surface. HEA-106's saving rate is a
    *continuous* verdict on the same figure, weighted by share of the largest
    contributor on screen so that HEA-75's near-zero denominators fade out
    rather than colouring on noise. Two properties are load-bearing: weight
    scales **saturation only** (scaling lightness too turns every muted red into
    a brick, and red suffers darkening worse than any other hue), and lightness
    is **monotonic and turns over on a dark theme** so the good end is always
    furthest from its ground. **No single chart may use both the device palette
    and the concept hues** - they share a blue, a green and an amber, and only
    the separation keeps them legible. Three defects here were found by reading
    the live dashboard and none by 496 green tests, because each card's suite
    asserts what that card claims and none said what a card must *not* do
    (HEA-104, HEA-106)
20. ADR-0020: The integration serves its own frontend, and offers a dashboard.
    One bundle built from `frontend/` ships inside `custom_components/` and is
    registered with `frontend.add_extra_js_url` - not as a Lovelace resource,
    because `ResourceYAMLCollection` has no `async_create_item` and the
    registration would silently do nothing on a YAML-resource install. The url
    carries the release *and* a content digest, because every build between two
    releases shares a version and the path is cached for 31 days. Home Assistant
    offers the dashboard itself: a strategy registered in
    `window.customStrategies` appears in Add dashboard beside Map, so the
    household creates it and can always take control of it. Creating one from
    Python was rejected as a data-loss hazard - a second `DashboardsCollection`
    over the same store would let the next UI-created dashboard erase ours
    (HEA-94, HEA-109)
21. ADR-0021: Persist the accounting runtime across a restart. A snapshot of the
    engine's state is written beside the sensors' own restored totals, because
    the sensors can carry a figure and not the context behind it - the retained
    ring, the open buckets, the battery's stored-cost ledger. Supersedes the
    flush-on-unload mechanism ADR-0006 accepted as a trade-off. The snapshot is
    a cache and never a source of truth: every failure path starts the engine
    cold and says why, because refusing one changes what the next discharge
    costs (HEA-111, HEA-112)
22. ADR-0022: A `total` figure owes its own zero point. ADR-0007 moved money to
    `total` and recorded that the monotonic costs "lose nothing" by the move;
    they lost the free reset detection `total_increasing` carries, and nothing
    needed it until `reset_totals` shipped. The rebase of 2026-08-18 was
    therefore booked as the household losing its whole balance - **-94.86** on
    Cost Savings, **-23.90** on Actual Cost - so every period containing that
    day reported money inverted. Every `total` sensor now stamps `last_reset`
    when it starts again, absent until a rebase really happens (a stamp
    appearing on a household that merely upgraded books its lifetime balance as
    a *positive* change) and unchanged across a restart. Extends ADR-0007
    rather than reopening it (HEA-122)
23. ADR-0023: Declare the oldest Home Assistant the suite actually runs against.
    The floor read 2026.7.0, the suite tested 2026.7.2 and the reference
    instance ran 2026.9.1 - so the only version anyone used was the one nothing
    tested, which is how HEA-113's deprecation reached a deploy with CI green.
    HACS requires nothing here and the ecosystem has only a habit (floors three
    months to six years behind), so the rule comes from Home Assistant's own
    guarantees: Core over 24 months is unsupported, users are told to update
    within 6, and deprecations run about two years. CI tests the latest *and*
    the floor; `hacs.json` declares the floor and never a version we have not
    run. Measured, not chosen: the integration passes on 2026.7.0 and fails on
    2026.6.4, on the power-only Integral helper and on the cycle-meter crater
    (HEA-124, HEA-32)
24. ADR-0024: Staleness is a disclosure of its own, not a hole in the figures. A
    device source that goes quiet freezes every figure over it at a plausible
    value, and the household's own tooling cannot see it - Spook and Watchman
    look for *missing* entities, and ours are present and perfectly healthy.
    Propagating `unavailable` from the source, which is what Home Assistant's own
    derived sensors do, was written and then rejected: a sensor that dies while
    its device runs on and a device unplugged with its sensor are
    indistinguishable from here, and in the second the figure is *correct* - a
    radiator that ran all week really did cost what it says, so withdrawing it
    until spring would answer a rare fault by degrading the ordinary case. Each
    tracked device instead publishes **Last Reading**, a diagnostic timestamp
    that withdraws itself past a thirty-minute grace: its value answers a person,
    its availability answers an unavailable-entity check, and nothing is raised
    for anybody to dismiss (HEA-176)
25. ADR-0025: The battery's saving is a decomposition of Cost Savings, not a
    second opinion. Cost Savings compares every kWh against the import price
    whatever served it, so a house with panels shows a large saving with no
    battery, and a battery charged at the wrong time loses money inside a figure
    that still looks healthy - which is what a household running Predbat asked to
    be able to see. It is the sum over sources of `energy x (import - source
    price)`, and only generation and the battery are ever priced below import, so
    it splits exactly in two; the battery's half is published and generation's is
    left as the subtraction. Energy the sun put in the battery counts as the
    battery's, deliberately: without it that surplus would have been exported and
    the evening's kWh bought at peak. It falls when a battery is charged dear and
    discharged cheap, which is the case that was asked for. Whole-home only, and
    it has to reconcile on all four paths money reaches a device by - the debt
    repayment was missed first time and shed EUR 0.0705 a settlement (HEA-173)

### Epic 3 - Accounting engine (pure Python, TDD)
1. Delta calculator with `total_increasing` reset handling (`CumulativeEnergySource`)
2. Interval ledger: 5-min energy balance from house-level inputs; device delta spreading
3. Battery stored-cost ledger (charge pricing, weighted-average discharge cost)
4. `CostAllocationStrategy` interface + `ProportionalAllocationStrategy` (+ remainder computation)
5. Golden-master tests: fixtures from the July 2026 exploration; energy (107.75 kWh) and naive (€19.30) figures unchanged; allocated-cost expectations recomputed under the new model; binary-gate €7.63 retained as reference only; invariant tests (Σ allocations = bucket totals)

### Epic 4 - HA integration layer
1. Config flow: house-level inputs pre-filled from Energy Dashboard preferences (solar/battery optional), price entity, currency, per-device energy-or-power sensor selection - validated for an eligible `state_class` (a net/forecast/measurement counter the engine would mis-account is rejected; absent is allowed on an explicit manual pick, HEA-54); options flow
2. Feasibility spike + implementation: programmatic creation of native utility_meter / Integral helpers (fallback: internal implementation, recorded in ADR-0004)
3. Runtime wiring: listeners/coordinator connecting engine to HA state machine. On unload the coordinator flushes in-flight buckets so a reload/restart banks up to ~20 min of accounting into the sensors' restore baseline rather than dropping it; the engine prunes superseded prices and logs a `ZERO_PRICED` decision for cold-start buckets finalised before any price (HEA-53)
4. Per-device + Untracked remainder sensors (×4) with restore-on-restart. Untracked is derived (whole-home − Σ devices) and a monotonic whole-home aggregate is exposed (running totals only); late-arriving coarse-device energy is reallocated into a retained-context ring rather than dropped (HEA-48 / ADR-0006)
5. Cycle totals via auto-created utility_meter helpers (daily + monthly default; weekly/quarterly/yearly global opt-in)
6. i18n: strings.json + translations (en, es, fr, ru) for config flow, entities, Repairs
7. Diagnostics + Repairs (source sensor unavailable/renamed, price unavailable policy, helper-creation failures)
8. Guided device discovery (HEA-45): scan for untracked energy/power sensors and offer them for the user to add - multi-select, never auto-onboarded (false-friend rule); candidates with an ineligible `state_class` are excluded outright (HEA-54). Added during dogfooding, alongside first-install fixes: clean uninstall via `async_remove_entry` (HEA-42), Integrations-tab visibility - dropped `integration_type: helper` (HEA-43), and Untracked device naming (HEA-44 / HEA-46)
9. Pre-release hygiene arising from the 2026-07-28 review of the live instance:
   a supported **reset of HEA totals** (HEA-57 - zero sensor baselines and engine
   running totals, reset only HEA-*created* cycle meters, clear HEA's own
   statistics), because a sensor introduced in a later version restores a zero
   baseline while its siblings keep history (whole-home read 68.8 kWh against
   250 kWh of parts on the live instance); **rounding published values**
   (HEA-59 - states were recorded at 28 significant digits, ~1/min, mirrored by
   every cycle meter); and **hierarchy exposure** (HEA-58 - the devices sensor
   carries each device's area and floor, resolved from its *source* device, so
   room/floor roll-ups are possible without HEA writing to any registry)
11. Delivered 2026-08-04, completing the pre-deploy set:
    **per-device energy by source** (HEA-51 - `energy_from_grid` /
    `_generation` / `_battery`, each device's energy carrying its bucket's source
    mix so a self-sufficiency share totals 100 %; never cycle-metered, enforced by
    inverting the metering filter to an allow-list);
    **the Cost at Grid Price rename** (HEA-61 / ADR-0009 - naming the pricing rule
    rather than absent hardware, since the figure also captures battery arbitrage
    and any non-metered supply);
    and **the implausible-source guard** (HEA-60 - a device claiming more energy
    than the whole house over a rolling hour is refused, logged and surfaced as a
    named Repair, after a bugged upstream counter inflated one device ~97× and
    silently under-reported every other one for days)
10. Devices-registry sensor (HEA-55): a hub-level diagnostic sensor (`sensor.home_energy_advisor_devices`, on a new "Home Energy Advisor" hub device) exposing the authoritative tracked-device list - `[{key, name, device_id, untracked}]`, resolved live from the registries with membership from the config subentries. Lets dashboards (Jinja and JS cards alike) enumerate tracked devices without hardcoded or drift-prone lists; the foundation for the HEA-25 charts
12. Delivered 2026-08-05 - ADR-0010 applied to the paths that *suggest* and
    *ingest* sources, after four defects in four weeks all turned out to be
    well-formed sensors that were nonetheless the wrong answer:
    **provenance at suggestion time** (HEA-66 - each candidate's derivation chain
    is walked through the source every helper records on its own config entry, so
    a period aggregate over the household's own house-level meters is refused
    rather than offered as a device; ~90 of 216 candidates on the reference
    instance. A Riemann integral the user built over a plug is still offered -
    what matters is where the chain terminates, not that derivation exists);
    **liveness at suggestion time** (HEA-64 - a device whose energy counter has
    never produced a value is offered by the power sensor beside it instead, but
    only when that sensor *is* reporting, so a device merely switched off out of
    season is untouched);
    **ranking rather than hiding** (HEA-70 - belonging to an HA device orders the
    list, after the device-based infrastructure filter proved *inert* on an
    instance whose six house-level inputs are all device-less template sensors.
    A structural signal was preferred to extending the English substring list,
    which cannot work in a bilingual integration);
    **liveness at ingest time** (HEA-69 - a configured device source with no
    reading and no recorder history is named in a Repair, while one that has ever
    reported is left alone however long it stays silent);
    and **house-input fitness** (HEA-67 - house inputs validated against the
    branch that actually reads them, ADR-0005's branch following what is
    *readable* rather than what is configured, and the plausibility guard
    suspended while a house input is silent, since a condemned device has its
    energy refused outright and a meter failure would otherwise move real
    consumption into Untracked)

> **Epic 4 closed 2026-09-11.** Every item above shipped and is running on the
> reference instance. The last thing open under it was HEA-113, a device-registry
> lookup Home Assistant removes in 2027.8, closed by resolving each row's device
> through one of our own entities instead - which needs no API that moves and
> names, by construction, the device that row's figures are published on.
>
> Two pieces of the layer arrived after the original list and belong to it:
> persisting the accounting runtime across a restart (ADR-0021, HEA-111/112), and
> the zero point every `total` figure now stamps when a rebase sends it back to
> zero (ADR-0022, HEA-122).
>
> What remains for release sits in Epic 8, not here.

### Epic 5 - Presentation & documentation
1. **HEA-shipped Lovelace card (HEA-50) - the flagship.** Date-range picker ×
   device filter over long-term statistics: "from 20 May to 15 July these devices
   cost x, would have cost y, saved z". Served by the integration itself (no HACS
   dependency). Required because no core card accepts a user-driven date range
   with a device filter (ADR-0008).
   Delivered as a **family over one shared data layer** rather than one card with
   modes: totals, device table, cost over time, sources, device costs, cost
   distribution, self-sufficiency, and a page filter by room, floor or label.
   The page filter narrows by room, floor, label **or a single device**, which is
   what answers "show me this one device over the period" - the charts already
   drew one device correctly whenever it was the only one on them, so the gap was
   the selection rather than a missing card (HEA-98).
   Each card's reasoning is in its own header comment and its ticket - not
   restated here.
   **Every child is now Done.** The last two settled how the family uses colour:
   HEA-104 gave each cost concept an identity mark, and HEA-106 put a continuous
   verdict - how much of what a device would have paid it actually avoided - on
   the Would-have-paid figure and down the row. Both are recorded in ADR-0019,
   which is the file to read before adding colour to any card. HEA-106's pip on
   the device-costs chart was built, deployed and reverted: the bar's own fill
   proportion already *is* the saving rate, at better resolution than a mark
   beside it, so the number went into the tooltip instead
2. ~~Core-cards dashboard (HEA-25)~~ - **cancelled**. A zero-dependency
   secondary view is not wanted beside the shipped family; the installable
   dashboard a household actually gets is HEA-94
2b. **The installable dashboard (HEA-94) - done.** The integration serves one
   bundled module and Home Assistant offers the dashboard built from it, under
   Add dashboard beside Map. Nothing is copied, no resource is registered, no
   YAML is filled in and no device is named. Three routes: a dashboard of its
   own, a view inside an existing dashboard (two lines, until HEA-108 lands
   upstream), or individual cards from the picker. HEA-109 cut the payload from
   25 requests and 230 KB to one of 51 KB after measuring that the parse cost
   the ticket was written to fix was a median 0.6 ms. All of it is ADR-0020;
   `docs/dashboard.md` is the household-facing version
3. README per documentation standards (HEA-26 - a publish blocker, and where the
   owed items are listed) including a plain-language explanation of the
   allocation model and its known limitations - export opportunity cost,
   interval approximation

> **Epic 5 closed 2026-09-11.** The README carries the walkthrough, the entities
> table, the accounting model with what Actual Cost excludes, the known issues,
> labelling as the prerequisite for the label filter, and a card section built
> from real screenshots. Those come from `demo/` (HEA-80): a throwaway Home
> Assistant holding an invented household, so nothing published is anybody's.
>
> Three dashboard defects were found and fixed in the process, none of which the
> test suite could reach: the bundle loaded before Home Assistant swapped its
> custom element registry so no card was ever defined (HEA-114), the cards never
> found the period picker because their retry hung off an event a quiet house
> never fires (HEA-119), and the picker's calendar opened off the bottom of the
> screen because the strategy never set the card option that says which way it
> should open (HEA-115).

### Epic 6 - Dogfood on production instance
1. Install and configure a device set on the reference instance covering every behaviour pattern in `notes/DEVICE_SENSOR_SURVEY.md`: cycle-resetting energy counters, lifetime counters over Zigbee2MQTT, a cloud-polled counter, and a power-only device
2. One-week parallel run; reconciliation checks: Σ device+remainder cost vs actual import cost; remainder plausibility; **Σ published energy vs the house meter**; battery ledger vs Predbat's own accounting. The energy check was added after the first attempt (`notes/VALIDATION_WEEK_2026_08.md`) - the cost check stayed within ~4 % throughout HEA-74 and would have passed, while the energy check would have failed on day one by 29-44 %
3. Fixes arising; note: summer dogfooding cannot exercise the winter battery regime - revisit accuracy after the first winter month (tracked as follow-up). Partially anticipated under HEA-75 by replaying a captured week against January's solar profile; that answered the *spreading* question but not the stored-cost ledger under force-charging, which still needs real winter data

> **Epic 6 closed 2026-09-11.** The validation week ran on 4-10 September, after
> the original August window turned out to have no statistics behind it at all.
> Allocations summed to the whole home every day, worst residual 0.0002 against
> a 0.0008 rounding bound; Cost at Grid Price matched an independent
> recomputation **per device** to within €0.00007 on a day whose price never
> moved, which is exact rather than approximate. The window also contained a
> real disturbance - generation falling from 26.3 to 10.7 kWh over three days -
> absorbed as a shift to grid and battery rather than as a hole.
>
> The winter regime is HEA-123, carried out rather than holding the epic open.
> Full record in `notes/VALIDATION_WEEK_2026_08.md`.
>
> Dogfooding also found the defect the validation run itself had to route
> around: a rebase booked the whole previous balance as one negative change on
> every money figure, because `total` carries no reset detection and nothing had
> ever told it otherwise. Fixed under HEA-122 and recorded as ADR-0022. It is
> the strongest argument for the epic - four weeks of ordinary use surfaced a
> defect that 374 passing tests, and a reading of the ticket that called it
> production-immune, both missed.

### Epic 7 - Historical backfill (CANCELLED 2026-09-11)
1. ~~Backfill via `recorder.import_statistics` on device setup~~
2. ~~Validate backfilled statistics against manual tables~~

> **Cancelled 2026-09-11**, having been deferred since July. Paul: *"I'm now not
> seeing any value in backfilling data, there's nothing left to backfill for my
> system, and I don't think we would support it for other systems."* The
> reference instance has been accounting for real since July, so it has no gap
> to fill; and reconstructing a history for anybody else means publishing
> figures we never computed, from a price series and a meter history we never
> observed. For a product whose claim is that the figures reconcile, that is the
> wrong thing to ship. HEA-7, HEA-29 and HEA-30 are closed.
>
> `recorder.import_statistics` did not go to waste: `demo/` uses it to write an
> invented week into a throwaway container, which is the one place fabricated
> history is the point rather than the risk.
>
> The original deferral reasoning, kept because it is the substance of the
> decision:

> **Deferred, not deleted (2026-07-23).** Backfill would have to recompute **and
> overwrite** long-term statistics - including rewriting the Untracked remainder
> across the whole window (adding a device otherwise double-counts against the
> Untracked that held everything pre-device). A bug there corrupts the exact
> history the product promises to protect. And beyond ~10 days only **hourly**
> input statistics survive, so backfilled figures are a coarse approximation that
> won't reconcile with the live 5-minute accounting - a poor fit for an
> accuracy-first product. A one-time onboarding nicety doesn't justify the
> permanent complexity (re-runnable action, statistics surgery, baseline
> reconciliation, HA-version maintenance). Kept in the backlog (HEA-29/30);
> revisit only on strong user demand. Design insight if revisited: "rebuild all
> HEA statistics from recorder input history for the current config" -
> idempotent, re-runnable, overwriting Untracked too.

### Epic 8 - Release
1. Semver tagging + GitHub release CI, keeping `manifest.json` in step with the
   tag (HEA-31). The version is derived from commit types, and cutting a release
   is a decision somebody makes: the workflow runs on `workflow_dispatch` and
   checks CI is green before it tags. Four releases in one day taught the
   lesson - fixes are batched now, and `CONTRIBUTING.md` carries the rules
2. First tagged release + HACS custom-repository install docs (HEA-32): brand
   icon, supported-version floor `2026.7.0` tested beside the latest, install
   docs taking a release rather than `main`
3. How visible the AI workflow should be (HEA-110). The engineering rules stay
   committed because they protect the codebase for whoever works on it next;
   the framing around them does not, and `CONTRIBUTING.md` carries the
   orientation
4. Letting households help themselves before sharing it (HEA-127): a
   troubleshooting page, Discussions Q&A for questions, and a bug report form
   that asks for the diagnostics download
5. Shared on the
   [community forum](https://community.home-assistant.io/t/home-energy-advisor-have-you-ever-wondered-what-each-device-actually-cost-to-run-home-generation-and-battery-taken-into-account/1025192)
   and in a Facebook group, 2026-09-15 (HEA-128)

> **v0.1.0 released 2026-09-15.** Every publish blocker is closed. The final
> sweep - the reset crater (HEA-122), the deprecated registry lookup (HEA-113),
> the Home Assistant version drift (HEA-124), the import-price prefill (HEA-118)
> and the Spanish dashboard (HEA-126) - landed before the tag.
>
> The brand icon lives in `custom_components/home_energy_advisor/brand/`. Since
> Home Assistant 2026.3 a custom integration's own `brand/` folder takes
> priority over the brands CDN, so that folder serves Home Assistant's own
> integrations page - confirmed on the demo instance, where the page requests
> `/api/brands/integration/home_energy_advisor/icon.png` and gets it.
>
> It does not serve the HACS panel, which was the claim here and is wrong. HACS
> lists an integration with an icon fetched straight from
> `brands.home-assistant.io`, so ours 404s there and shows the "icon not
> available" placeholder however complete the local folder is. A
> `home-assistant/brands` submission was raised for that one surface (HEA-136)
> and **cancelled on 2026-09-22**: the brands proxy API replaced that route, so
> there is no pull request left to make. The placeholder is HACS's to fix.
>
> **Epic 8 and the MVP closed 2026-09-15.** The HACS default store submission
> (HEA-129) sits outside both. It waited for households other than the reference
> one to install it successfully, and was accepted on 2026-10-24.
>
> The same day, v0.1.0 was installed through HACS on a clean instance, byte for
> byte what the tag holds, and the e2e suite passed against it (HEA-131). The
> import price was then found to refuse the Number helper the README recommends,
> fixed as v0.1.1 (HEA-132), the first release cut automatically.
> The reference home moved onto the HACS install of v0.1.1 without losing a
> figure, and now updates the way any household does.

### Epic 9 - Fixes that belong below us, not here (CLOSED 2026-10-23)

> **Closed 2026-10-23** with nothing taken upstream: each of the three was
> decided against (see Out of scope > Decided against). The rule below still
> holds for anything new of this kind.

Split out of the MVP project on 2026-09-14 (HEA-125). Each is a defect *below*
this integration - in Home Assistant itself, or in an integration we consume -
where the decision was to fix it at the right layer rather than carry a
workaround. An upstream fix runs on someone else's review and release schedule,
so none of it can gate a release of ours.

The rule for admitting work here, which is also the reason the epic exists:
**building around someone else's bug leaves our own application worse.** Every
detection rule drafted for item 3 had a plausible innocent explanation, so each
would have fired on households with nothing wrong.

1. `utility_meter` adopts its source's unit only when the source *changes*, so a
   meter created over a still sensor records statistics with no unit and Home
   Assistant then flags a unit change - up to 30 notifications on a fresh
   install. Cause traced through the 2026.7 source; a fix and a regression test
   are written but unpublished (HEA-62). Documented in the README's known issues
   with the mitigation. **Decided against 2026-10-23** (see Out of scope >
   Decided against)
2. View strategies are not offered in the add-view dialog, so a household cannot
   add HEA's view to a dashboard they already have without two lines of YAML
   (HEA-108). `docs/dashboard.md` carries those two lines. **Decided against
   2026-10-23** (see Out of scope > Decided against)
3. An integration that publishes `0` W rather than `unavailable` when its backend
   is failing makes a dead device indistinguishable from one that is switched
   off, and every health check we have is satisfied (HEA-158). Moved here
   2026-09-21: the defect is the integration's, and the reference case cannot be
   re-examined until that integration is fixed. **Decided against 2026-10-23**
   (see Out of scope > Decided against)

### Epic 10 - Respect nested/upstream devices in cost allocation

Raised 2026-09-19 (HEA-150), after Home Assistant 2025.12 gave the Energy
Dashboard a way to say that one tracked device sits *downstream* of another - a
circuit, a power strip on it, an appliance on the strip. Before that, every
level was an independent consumer and the same energy counted once per level.

HEA has the same gap, and it matters more here: allocation is proportional, so a
device counted twice does not produce one wrong figure, it shifts every other
device's share (ADR-0002).

1. Exclude a nested device's energy from its upstream device's figures (HEA-151) -
   **shipped, and closed 2026-10-06.** The netting shipped first; the *gross* half
   is **declined** rather than shelved, and the reasoning sits in
   `frontend/hea-hierarchy.js` where it applies: a roll-up a card computes per
   render is not worth four permanent sensors per container (ADR-0003), and Home
   Assistant's own device chart computes gross and net and publishes neither.

   The ticket had the shape backwards, which is worth keeping. It assumed the
   existing sensors were gross and that net would need new ones. It is the other
   way round: **net is what is published**, because net is what sums to the
   household, and gross is a presentation of it. If gross is ever wanted outside a
   card, a `grossEnergyUsed` field on the devices sensor's rows carries no entity
   and no statistics, and that is a new ticket when somebody asks.
2. Derive whole-home and Untracked from root-level gross readings only, or the
   remainder double-counts everything nested (HEA-152) - **shipped**, and pinned
   by an invariant test rather than an example
3. Supply the hierarchy from the Energy Dashboard rather than storing a second
   copy of it (HEA-168) - **shipped**. A household describes their wiring where
   Home Assistant already asks, and editing it there reaches the engine live,
   without a restart and without rebuilding the accounting state
4. Carry what a nested parent owes rather than publishing a negative draw
   (HEA-169) - **shipped**. A child reporting before its parent would otherwise
   show the parent as having used less than nothing
5. Say plainly that tracking a circuit and its appliances double counts unless
   the hierarchy is declared, and that where it stays below the house meter
   *nothing detects it* (HEA-170) - **shipped**, in the README, the
   troubleshooting page and the unreconciled-energy Repair
6. Show which device sits inside which, in the lists and the bars (HEA-153) -
   **shipped in 0.7.0**. A circuit heads its own group at what its clamp reads,
   with the devices on it beneath it and a row for the part nothing else accounts
   for - "Kitchen Circuit Untracked", borrowing Home Assistant's word for the
   same quantity.

   Two properties hold it up. **A container's figure is a subtotal**: it carries
   the rows under it, so a totals line sums the *leaves* and never what is drawn,
   and the chart gives a container no bar at all - one for it and one for each
   device inside it draws the same energy twice, and a bar chart is where a
   reader adds them up. And **the hierarchy is held in one place**, the engine,
   with the cards reading a projection of it resolved on every render; a second
   copy kept consistent by call ordering was written and then removed before it
   shipped.

   This is also where item 1's *gross* half landed, having had nowhere to live:
   above the rows it contains rather than as a figure of its own, so no entity
   and no permanent statistics (ADR-0003).
7. ~~Open question: where a nested circuit's untracked residual belongs by
   area~~ (HEA-154) - **settled 2026-10-05: physical location stays.** The
   question assumed the two hierarchies had to be reconciled, and they do not: a
   circuit's residual keeps the area it already has, and electrical topology
   becomes a second *view* rather than a competing attribution (HEA-191, after
   everything else and only if a simulation says a switch is worth offering).

**The accounting was complete at 0.4.0; the presentation is complete at 0.7.0.**
Items 1-5 shipped between 2026-09-19 and 2026-09-25, and item 1 closed on
2026-10-06 once the gross entity was declined rather than left pending.

**This epic is closed (2026-10-06).** HEA-191 moved out of it rather than holding
it open: a speculative follow-on nobody has asked for, whose own first step is a
simulation that may conclude it is not worth building, was making six shipped
items look unfinished. It stands on its own now, still deliberately last.

**HEA-191 shipped 2026-10-15, as Home Assistant's design rather than a switch.**
The simulation found the second view worth having where a circuit crosses rooms
or nests deep, and adding little where it does not. Reading HA's own energy
Sankey then showed it already draws `included_in_stat` - a device under its
container, rooms and floors grouping only the top level, `group_by_floor` and
`group_by_area` as card options - so the flow card copies that, and both
options off is the electrical view. This revises item 7's "second view": the
residual still keeps its area for every other card, but the flow card draws an
appliance under its circuit wherever it stands. The simulation also found
HEA-218, the grouped table's one-level limit.

### Epic 11 - Stabilising on households that are not this one

Not planned. This is what the work has actually been since v0.1.1, and the plan
should say so rather than stopping at the release.

Between 2026-09-15 and 2026-10-01 the integration went from v0.1.0 to v0.5.2,
twelve releases, on **30 fixes against 9 features**. Almost all of it came from
**nine issues raised by eight households other than this one** - the first
outside eyes the project has ever had.

What they found, and what it says about the dogfooding that preceded them:

1. **Defects living in branches this house does not take.** ADR-0005 decomposes
   the house either from a consumption meter or from the full balance, and the
   reference home has a meter - so every fault in the other branch was invisible
   here. GitHub #19 and #25 were both that (HEA-133, HEA-155), and ADR-0015's
   2026-09-16 amendment says it plainly: *"Dogfooding one house cannot find a
   defect that lives in the branch that house does not take."*
2. **Hardware this house does not own.** A counter jittering down in its eighth
   decimal (HEA-139), a Wh sensor still unavailable at startup (HEA-149), a
   cloud-polled inverter that reveals seventeen hours at once (HEA-186).
3. **Process boundaries, not accounting.** The largest single defect of the
   period was never in the engine: the accounting snapshot was only ever written
   at a clean shutdown, so any reload or unclean restart re-read every meter and
   counted it twice (HEA-183). It took a household's diagnostics to surface, and
   the existing reload test had been passing while proving nothing.
4. **Our own corrections, published wrongly.** The battery work (HEA-173, 174,
   178) shipped a figure that could not tell a round-trip loss from a discharge
   the meter missed; 0.5.1 withdrew it and HEA-182 restored it measured rather
   than inferred.
5. **Silence, which is the fault that generates the reports.** Three of the
   issues were a household unable to see *why* a figure was missing rather than a
   figure being wrong. 0.7.0 is mostly the answer to that: the diagnostics
   download now carries the config entry's own settings (HEA-189), a household
   whose figures arrived switched off is told so and where (HEA-190), and a device
   carrying no figures at all is named (HEA-192). Every one of those existed as a
   silence first and a GitHub issue second.

Two things are deliberately *not* claimed here. The product is not stable because
the release count is high - several of those releases exist because an earlier one
was wrong. And a quiet week from one household is not evidence; HEA-123 still
holds that a winter battery regime has never been observed.

Carried forward rather than closed:

- **Next, in this order** (agreed 2026-10-17, extended 2026-10-19): two small
  fixes from what households and the reference dashboard showed - **HEA-227**, a
  battery capacity typed in Wh accepted as kWh, and **HEA-230**, a saving a
  fraction of a cent below zero shown as a red "-€0.00" - then **HEA-231**,
  Reconfigure unable to remove an input once set, and **HEA-233**, which asks how
  the battery charges and makes generation first the default (ADR-0002's
  2026-10-19 Update; it absorbs HEA-228). Those four went out together as
  **0.13.0b1** on 2026-10-19, the first beta (**HEA-232**: a GitHub
  pre-release that HACS offers only to a household that switches pre-releases
  on). The reference home and two Discussion 35 households are testing it; the
  stable 0.13.0 follows their reports. HEA-220 followed as **0.13.0b2** (below).
  Since then **HEA-235** (the HACS review's changes), **HEA-236** (the Energy
  Dashboard Repair listing a battery as it will be taken, from the Discussion 42
  household's report) and **HEA-229** have landed for 0.13.0. HEA-221 follows
  it.
- **HEA-234** - an optimiser's live "grid-charging now" signal for the charge
  source, for a battery that charges from spare solar most of the day and from
  the grid sometimes. **Decided against, 2026-10-23**, on the measurement it was
  parked for: four days of Predbat in control on the reference home (19-23 Oct)
  had its charge windows either before the panels start, where every answer
  agrees, or fully covered by solar with no import. The only overlap was 11-14
  Wh of morning charge, about €0.001 a day at a flat 9.3 c. Reopen for a
  household on a time-of-use tariff whose battery takes both grid and solar
  charge and whom one answer to How your battery charges does not describe.
- **Matching the Energy Dashboard's house configuration before 1.0** (Paul,
  2026-10-15). Generation already takes several meters (HEA-219). Following the
  Energy Dashboard live (**HEA-222**) was cancelled on 2026-10-19 in favour of
  prefilling it (**ADR-0030**): the households who entered things twice did so
  because this integration took one battery and one grid meter, and the
  reference household's two configurations differ on purpose, with better
  meters here. So **HEA-220**, several batteries, asked for directly in
  Discussion 42 (losses per battery, a charge source per battery), and
  **HEA-221**, several grid meters, which matters most for a dual-rate meter
  whose two registers are priced apart, each prefill in the Energy Dashboard's
  shape, and Reconfigure gains the same suggestions. ADR-0030's Update makes the
  Energy Dashboard the recommended place to enter meters, with a change there
  offered as a Repair (take them / keep mine) rather than followed.
- **HEA-220 is built** (ADR-0031): each battery a config subentry shaped like
  Home Assistant's battery system (config entry v6 moves the old fields into
  one), one pool with one stored-cost ledger and a pool-measured loss, a Battery
  Losses device per battery where there are two or more, apportioned by each
  battery's own bound and nested under the pool on the cards (the pool row is
  published `gross` and the cards net it once), and the Energy Dashboard change
  Repair for batteries. One charge source for the household stays; a battery
  that charges differently from its neighbour is ADR-0031's revisit condition.
  Released as **0.13.0b2** on 2026-10-20 and installed on the reference home the
  same day: the battery moved into its own entry with its level and capacity,
  totals and statistics carried through, and the Repair appeared once (its
  meters differ from the Energy Dashboard's on purpose), was answered Keep mine
  and stayed cleared across the reload. The Discussion 42 household's two
  batteries were the test that mattered: their report on 2026-10-23 matched
  their own reconciliation on three of four battery-days, and 0.13.0 was
  released the same day.
  HEA-221 extends the same Repair to grid meters.
- **HEA-221 is built** (ADR-0032): each grid source a config subentry, its
  price a sensor, Number helper or plain number, prefilled from the Energy
  Dashboard with a source that is not an energy counter (a standing charge)
  left out. Each interval's import is priced per register and blended, with the
  plain average where nothing imported. Export meters add up and the export
  price stays the one read live today. Config entry v7 moves the old meter and
  price into one grid entry, and the Energy Dashboard change Repair covers grid
  meters, with an answer given before the grid was compared counting for the
  grid as it stands. The demo house is dual-rate. Released in 0.13.0, after
  0.13.0b3 moved the reference home's grid meter into its own entry cleanly.
- **HEA-97** - closed 2026-10-23. Its third item, what self-consumed solar could
  have earned, was HEA-38, and **HEA-229** added the same for Battery Losses in
  0.13.0. The other two, standing charges and payback for exported energy, are
  **decided against** (see Out of scope below and ADR-0029's update).
- **HEA-129** - the HACS default store submission, made on 2026-09-22 and
  awaiting review. Epic 8 above says it waits for outside installs; it no longer
  does, and the households in this epic are the evidence that justified going.
  Reviewed on 2026-10-19 with changes requested (hacs/default #11192): **HEA-235**
  made them, 0.13.0 carries them, and review was requested again on
  2026-10-23. **Accepted 2026-10-24**: Home Energy Advisor is in the HACS
  default store.
- **HEA-240** - 1.0.0. 0.13.0 completed matching the Energy Dashboard's house
  configuration, the bar set for it above, and 1.0.0 waited for HEA-129's
  acceptance so it could be announced as being in the HACS store. The release
  workflow's "Cut 1.0.0" option is the route, since no commit reaches it.
  **Released 2026-10-25**; it changes nothing on an installed system, and its
  upgrade note says only that it is now in the store.
- **HEA-243** - discussion 47: a heat pump that is most of the house load was
  set aside for claiming 1.51 kWh against the house's 1.50. Two causes, each
  enough alone and each reproduced by replay: the house's meters round down to
  their step (0.1 kWh on an inverter register), and late house energy never
  reached the plausibility window while late device energy did. Both checks now
  allow one step per house meter, learned from its smallest movement, and the
  window takes late house energy (ADR-0010's 2026-10-26 update). **Released as
  1.0.1 on 2026-10-26.**
- **1.0.2, released 2026-10-29**, four fixes from households outside the
  reference one:
  - **HEA-246** (GitHub 49): a sensor in MWh was refused as though it had no
    unit. Every unit Home Assistant's energy sensors use is now counted,
    converted exactly, and held to Home Assistant's own converter by a test;
    a unit that is not energy is still refused (ADR-0010's 2026-10-27 update).
  - **HEA-249**: export prices were never pruned, so a tariff reporting every
    few minutes grew the series, the snapshot and every lookup without end.
    Pruned as import prices already were.
  - **HEA-250** (discussion 48): the export price is the Energy Dashboard's and
    has no field here, so the grid forms and Reconfigure now say which one is in
    use and where to change it.
  - **HEA-252** (discussion 51): Keep mine was asked again after every restart,
    because the check ran before every grid meter had reported. It now waits
    until Home Assistant has started.
- **HEA-251** (discussion 48): an export rate stuck at 0 traced to the
  household's price template, whose `float(0)` turned every outage of its source
  into a real price of 0. No engine change: 0 is a genuine price on many
  tariffs. Documented in troubleshooting instead.
- **HEA-244** (discussion 48, ADR-0035): a battery's usable capacity can come
  from a sensor its management system publishes, beside the typed figure, read
  through one reader. A change in capacity revalues what the battery holds
  rather than being booked as loss, which also stops a Reconfigure edit of the
  typed figure from doing so.
- **HEA-255** (discussion 58, ADR-0036): compare tariff plans. A plan is a typed
  schedule of time bands with a daily charge, priced against Home Assistant's
  recorded hourly grid statistics, so past months are answered at once. The
  first version re-prices the household's real imports and exports at every
  plan, the current one included, on a dashboard card. The no-installation
  baseline for Saved follows on the same plans.
- **HEA-259**: a tariff plan can start from a copy of another, keeping its bands,
  and its details and prices are then one screen with a field per distinct price
  rather than per band. Editing a plan is the same screen. Entering a real
  renewal offer band by band, nine bands for three prices, is what prompted it.
- **HEA-262**: a plan's prices are named, as offers name them, and entered first
  as a list on the details screen (Home Assistant's object selector); each band
  picks one by name. Copy and edit change the list, which replaced HEA-259's
  numbered fields before 1.3.0 went stable. Plans saved by the 1.3.0 betas keep
  their figures on the bands, read as they are and named when edited.
- **HEA-260** (discussion 58, ADR-0037): a plan's import, and separately its
  export, can follow a market price entity (Amber, Localvolts, Flow Power).
  Priced five minutes at a time where the recorder keeps 5-minute statistics,
  hourly means before; a gap carries the last price, and a plan is priced from
  the market's first recorded price. Released as a beta first. HEA-267
  (ADR-0042) turns the other way: the current plan is priced at Paid's prices,
  with only its daily charge and cap given, so the household keeps its prices
  once, where the Energy Dashboard reads them.
- **HEA-268** (discussion 58, ADR-0038): a band applies to any of Monday to
  Sunday and public holidays, with weekdays, weekends and holidays, and every
  day kept as shortcuts. A holiday is a day of its own only in a plan with a
  band for holidays, and otherwise priced as its day of the week. It gives
  holidays prices of their own, and a weekend that starts on Friday evening.
- **HEA-265** (discussion 58, ADR-0039): an export price can pay only on the
  first kWh exported in a day: the plan's, with a price beyond it, and a named
  price's, within its hours. Every published allowance found is per day; the
  Energy Manager files' `_kwh` fields are its battery control defaults, not an
  offer's terms, so HEA-266 does not read them as allowances.
- **HEA-273**: a plan's market price can be adjusted from wholesale to what the
  supplier charges, `(market + add) x multiply`, for import and export each.
  Nord Pool, EnergyZero and easyEnergy publish wholesale prices; a template
  sensor would have no history. Found checking HEA-260 against European
  households, before 1.4.0b1.
- **HEA-248** (discussion 48): the self-sufficiency card is a row of gauges,
  one per source (generation incl. stored solar, stored solar, battery bought
  from the grid, grid), each capped at Home Assistant's 250px and coloured
  from its energy tokens. All four hold under a filter; the battery's two only
  where the rows used battery energy. HA's self-consumed solar and grid
  neutrality were passed over: whole-home only.
- **HEA-264** (ADR-0041): a named price can charge its import price only on the
  first kWh of a day, week or month, its hours charged another named price
  beyond it. Free hours without a limit were already a band at 0. Researched
  across AU, UK and ES; event-based free sessions (Octopus, EDF) are not a
  schedule, so not a plan.
- **HEA-258** (ADR-0040): a plan's export can be capped at each calendar month's
  energy cost, with the excess lost or carried to the next month. New plans
  default to capped; plans entered before stay paid in full. The card says what
  export went unpaid or is carried and unused.
- **HEA-261**: cards say they are loading rather than drawing their empty
  state, and cards asking the recorder the same question share one request
  (three months on the reference home: ~10.5 s to ~1 s).
- **HEA-271** (discussion 58): the diagnostics list the nesting in force and
  every Energy Dashboard pair skipped, with why. A pair naming another sensor
  of a Home Assistant device HEA tracks exactly one device of raises a Repair
  per device; it is matched, never netted, since one device can carry several
  meters.
- **HEA-263** (demand charges) parked: of Spain, the UK, France, Germany and the
  Netherlands none bills households on a measured peak; their capacity charges
  are fixed, so belong in the daily charge. Only some Australian networks and
  Flanders do, each differently, and both need sub-hourly data HEA keeps for
  about ten days.
- **HEA-276** (discussion 58): the diagnostics carry the tariff plans as
  entered, and each price sensor a plan follows with when its statistics start.
- **HEA-277** (discussion 58): the comparison names its figures (Import cost,
  Export income shown positive), writes the currency as a household does ($,
  not A$) and the daily charge per day, and marks the current plan.
- **HEA-278**: energy a device drew ahead of the house meters takes the source
  of the energy that repays it, rather than having none.
- **HEA-279** (discussion 58): a `total` house meter is accepted where the Energy
  Dashboard already uses it in the same role.
- **1.4.0, released 2026-11-11**, carrying HEA-248, HEA-258, HEA-260, HEA-261,
  HEA-264, HEA-265, HEA-268, HEA-271, HEA-273 and HEA-276 to HEA-279.
- **HEA-269** (discussion 58): $0.79 paid for 0.1 kWh imported. Two faults found
  by replay are fixed (late house energy repays a device's debt, and a late
  house reading is counted once), though neither was the cause on that house,
  whose own meters disagree. Open until the household confirms Paid holds.
- **HEA-280** (discussion 58): the comparison is a table, each plan's prices
  beside its import cost, daily charges, export income and total, then its
  difference from the current plan.
- **HEA-294** (discussion 58): every plan is compared over the same days, from
  when all of them can be priced, and the card says which dates. A market plan
  had been priced only from its sensor's first statistics while a typed plan
  covered the whole period, so Cheapest could not be trusted over a year.
- **HEA-293** (discussion 58): each plan is also priced as if the house had no
  solar or battery, with what the installation saves on it.
- **HEA-296** (discussion 58): one sign rule across the table. What the household
  pays is -$ in red, what is in its favour $ in green, and the badges are
  coloured.
- **HEA-297** (discussion 58): the unreconciled-energy Repair allows for the
  device meters' own accuracy. It raises at the larger of 1% and 3% of the share
  of the house they track, and says how much is tracked before suggesting double
  counting.
- **1.5.0b1 to 1.5.0b3, 2026-11-11 to 2026-11-12**, carrying HEA-280, HEA-293,
  HEA-294, HEA-296 and HEA-297. b3 is the last beta: 1.5.0 follows once
  discussion 58 confirms the table and the Repair, with nothing else added.
- **1.5.0, released 2026-11-16**, the code 1.5.0b3 ran.
- **HEA-299** (discussion 58, ADR-0043): an hour the comparison has no data for,
  price or energy, is left out of every plan with its daily charges, and the
  card names the sensor. Gaps of up to two hours are bridged. It replaces the
  one-day carried price, and HEA-294's common start becomes the case where the
  left-out hours come first.
- **HEA-300**: selecting a plan opens its bill, line by line, so a household can
  match each line to a bill. The average import rate is shown on the bill and
  under each plan's import cost, coloured on the device table's verdict ramp
  from the plan's dearest price to its cheapest; the ramp is now shared. The
  no-installation column became "Buying everything from the grid", and says
  what "your installation saves you".
- **HEA-302** (discussion 58): `home_energy_advisor.compare_plans`, an action
  returning the comparison for a start and end, for scripts and other tools. A
  sensor per plan was declined: a comparison is for a period asked, and the
  table is too big for attributes. An exports-earned sensor was dropped too:
  Home Assistant's Energy Dashboard already makes one, its compensation sensor.
- **HEA-301** (discussion 58, ADR-0044, ADR-0045): an hour a meter recorded more
  than 100 kWh in, either way, is left out of the comparison and named. A daily
  check of every meter the comparison reads and every Energy Dashboard meter
  raises a Repair per impossible hour, saying what probably happened and what it
  should have been, from its five minutes where kept, else the same hour either
  side. The Energy Dashboard's cost or compensation for the hour has a Repair
  of its own, so the household chooses which to correct; a correction is two
  steps and adjusts that one hour of that one statistic. The ceiling stays fixed.
- **1.6.0, released 2026-11-18**, carrying HEA-299 to HEA-302, straight to
  stable.
- **HEA-303** (ADR-0046), found by 1.6.0's first check on the reference home:
  three Repairs, all the first row after an integration's data stopped during
  commissioning in 2024. A row is now judged by its rate across the time since
  the meter's previous row, so energy recorded late raises nothing; the row that
  ends a gap of more than two hours is left out of the comparison with it; a
  running total falling to zero is named a statistics restart and suggested 0;
  and every Repair opens on a choice to correct the hour or leave it as it is,
  since Home Assistant shows no Ignore on a Repair with a fix flow. For 1.6.1.
- **1.6.1, released 2026-11-18**, carrying HEA-303.
- **HEA-267** (discussion 58, ADR-0042): the integration keeps the household's
  current plan, priced at Paid's prices: each grid meter's import at its own
  price and export at the Energy Dashboard's, all from recorded statistics, so
  across a plan switch it shows what was charged. Only its daily charge and
  export cap are given, the daily charge typed or following the recorded cost
  of an Energy Dashboard grid source the household picks, since the Energy
  Dashboard has none of its own. A Repair asks for them, and the card holds every
  difference until it has one. A typed plan marked current on 1.6 stays as an
  ordinary plan, its charge and cap carried over. Typed and fixed values keep no
  history (option 1, 2026-11-20): HEA-307 answers that. Sources silent over the
  same stretches are named in one line. For 1.7.0.
- **Raised from discussion 58 on 2026-11-20:** HEA-306 (mark the plan a
  household would be on without its installation; the saving is returned by the
  action, not a sensor, ADR-0047), HEA-305 (the generation's and battery's
  shares, parked), HEA-307 (switch to this plan: a typed plan provides the price
  sensors), HEA-304 (the Prices column duplicates the bill), and HEA-308 (the
  reference home's standing charge rebuilt, local).
- **1.7.0, released 2026-11-20**, carrying HEA-267 and HEA-310 (GitHub 64:
  Home Assistant froze after 1.6.1).
- **1.7.1, released 2026-11-22**, carrying HEA-311: Price history from, a typed
  plan that prices the hours the price sensors have no statistics for.
- **HEA-307** (ADR-0048): a household can tick **Provide my price sensors from
  the plans I've been on**, and HEA provides import, export and daily charge
  sensors that follow the plan in force. Price history from became **Plans
  you've been on**, a plan per period. Plans get badges and an Archived choice,
  and the carry-in action writes an old sensor's history behind a new one.
  HEA-308 rehearsed the carry-in on the reference home. HEA-316 added the known
  homes every change is tested against, and windowed the carry-in and the
  impossible-hours check. HEA-317 (discussion 65): the current plan's daily
  charge can come from a sensor.
- **HEA-314** (discussion 55): the plan table is signed as a bill is, with no
  minus on a charge, "in credit" for a total in the household's favour, and
  "cheaper" or "dearer" against the current plan.
- **1.8.0, released 2026-11-24**, carrying HEA-307, HEA-314, HEA-316 and HEA-317.
- **1.8.1, released 2026-11-25**, carrying HEA-320 (an hour with no 5-minute
  prices is priced at its hourly mean), HEA-313 (a home on the grid alone shows
  no export), HEA-321 (GitHub 66: one sensor as grid import and house
  consumption stopped costs) and HEA-304 (the Prices column dropped, since each
  bill lists them).
- **Open after 1.8.1:** grouped into Epics 13 to 16, below.
- **HEA-216** (ADR-0033): count the battery's solar share towards
  self-sufficiency, from Discussion 35. The ledger keeps stored solar in kWh,
  each discharge hands its share to the device that used it, and a new Energy
  From Battery (Solar) per device (enabled only with a battery) feeds the
  gauge, whose headline then includes stored solar. The sources card does not
  change. One sensor per device was accepted reluctantly, over a household
  figure that would be approximate under a filter. Released in 0.13.0. The
  gauge says "including stored solar" only where the period had some, so a home
  without a battery is not told about one.
- **HEA-202** - the battery ledger holds far more than the pack does, and the
  ticket's own claim that it was still *gaining* did not survive being measured.
  Read directly rather than inferred from lifetime counters, `stored_kwh` has
  gone 15.69 on 2026-09-29, to 11.89 on 10-07, to **9.55 on 10-09** - against a
  pack holding 0.75 kWh at the time. Still twelve times its real contents, and
  falling rather than climbing.

  The measurement restarts from 0.8.1 whatever the trend, because HEA-206 found
  that HEA-196's loss bound had been **inert on every upgraded installation** for
  the whole period measured, and an uncapped loss is one of the inflows this was
  looking for. `loss_refused_kwh` reads 0 at the restart and is the figure to
  watch: the bound is armed for the first time.

  On 0.8.1, **6.76 on 10-13** against 1.4 in the pack, and `loss_refused_kwh` at
  0.05 - the bound barely binds on this household's meters. The books close:
  over 10-07 to 10-13 the battery's meters put about 5.3 kWh net into it, and
  write-off plus published loss took 9.0 out, so the ledger falls by about 0.85
  kWh a day with nothing unexplained arriving. At that rate it reaches the pack's
  real contents in about a week. The published loss here is real, not
  overstated: the pack cycles 15 to 90% daily, so charge less discharge over a
  day is the loss, and it agrees with what was published (0.87 against 0.64,
  0.83 against 0.74).

  **Closed 2026-10-20 without a fix.** 5.28 on 10-20 against 0.80 in the pack,
  and the cause is this home's history. The write-down is capped at the house
  meters' unexplained balance less everything written off, and here the lifetime
  write-offs (15.89) include HEA-178's from before HEA-182 began accumulating that
  balance (14.18). So the cap reads zero until real losses refill it, which is
  the steady fall. A new install starts both at zero together and can never write
  off past the balance, so it cannot reach this state.

Closed since:

- **HEA-217, HEA-225 and HEA-226 - released as 0.12.0 on 2026-10-17.**
  HEA-217: a household whose solar all goes into the battery while the grid runs
  the house saw a morning saving that belonged to the evening. When import,
  generation and charging coincide the meters cannot say which supplied the
  charge, and the engine gave it the import first (ADR-0002's Update). A house
  setting, `solar_priority`, now says which way the inverter works, defaulting
  to the old order; ADR-0002's second Update records where import-first stops
  being right. The reporter's own diagnostics confirmed the case bucket by
  bucket and are the tests' fixture, and a second household with the same
  pattern raised HEA-228 and HEA-229. HEA-225: a device whose counter reports
  every hour or two was refused by the plausibility guard, because a late step
  was weighed against the newest hour alone. HEA-226: that guard's Repair
  stopped suggesting Reset totals, which clears every figure's history, and now
  says what it was judged on. 0.12.0 was verified on the reference instance the
  same day.
- **GitHub #22, #29 and #34 closed** by the maintainer on 2026-10-17. #34 was
  closed as fixed in 0.9.0, with an invitation to reopen with data, rather than
  confirmed by its reporter.
- **HEA-223 and HEA-224 - every card leads with what was paid** (released as
  0.11.0 on 2026-10-16; on the reference dashboard, checked on 0.12.0, the
  table's total equals the summary on every figure). Reviewing the dashboard after 0.10.0, Paul found the
  summary reading Paid €0.78 and the device table beneath it €1.24: since 0.8.0
  the table had added forgone export into its cost column by default for every
  household that exports, and a row's Saved no longer followed from the figures
  beside it. **ADR-0029** makes Paid the headline of every card and everything
  else an add-on with its own name; configuration may add an add-on but never
  changes what a column means. The table now shows Paid, with **Could have
  earned** as its own column, and the setting that merged them is gone. A
  page-wide switch to fold it in was considered and rejected as more confusing
  than distinct columns.

  The generated dashboard gives the summary and the table the full width, and
  the table chooses its shape from the screen: every column where there is room,
  with the range as its own column, and a reduced table on a phone, with the
  range behind Paid and Could have earned left out. The verdict colour moved from
  Would have paid onto Paid, the figure being judged, and the two figures that
  are not money anyone paid are grey. On the way, the nested rows' coloured edge
  turned out to have been lost since HEA-218: two `style` attributes on one cell,
  of which the browser keeps the first.

- **HEA-191, HEA-218 and HEA-219 - released as 0.10.0 on 2026-10-15.** The flow
  card draws nested devices as Home Assistant's own does (see Epic 10); the
  grouped table follows nesting to any depth; and generation takes every meter a
  household has, prefilled from every solar source in the Energy Dashboard, with
  the config entry moving to version 4. HEA-219 came from Discussion 35, where
  one of two solar inputs had never been configured and a Group helper meant to
  add them was refused.

- **HEA-210 and HEA-212 - the diagnostics download answers what GitHub 34 kept
  asking for.** It now carries the import and export rate in force and since
  when, so a new rate can be confirmed without waiting for generation to be used
  at it; the battery level entity and capacity, said as none where not set; the
  level's own readings where they change, about two days of a cycling battery;
  and where the loss measurement stands, from its anchor to what the hold is
  holding. `loss_refused_kwh` became `meter_disagreement`, with a sentence beside
  the figure. HEA-210 went in as `feat`, which makes the release 0.9.0 rather
  than 0.8.2 - accepted, with 1.0.0 in view. **Released as 0.9.0 on
  2026-10-14**, carrying everything in this list down to HEA-211.

- **HEA-214 and HEA-201 - Cost of use, and what the range is a range of.** The
  cost column has counted forgone export by default since 0.8.0, and its rollover
  still showed the range of what was *paid*, so on a device running mostly on
  sunshine the whole range sat below the figure it was qualifying: 1.32 against
  0.00 to 0.79 on the reference instance. The rollover now breaks the figure
  down - what was paid with its range, plus what the household's generation could
  have earned - and the note under the table says where the range is and which
  part it covers. Shifting the range up by the forgone amount was rejected: when a
  coarse counter's energy was used is the very thing the range is uncertain about,
  and it also decides whether that energy was sunshine.

  HEA-201 was then judged on the demo with all of that in place. **The rollover
  stays the default**; the band is still often wider than the figure. The column
  layout gains a Forgone export column straight after the range, because with
  the range as a column the cell's rollover goes and nothing on the row showed
  what lay between Cost of use and what was paid. And the totals row turned out
  to have shown a dash under Cost of use since 0.8.0: a derived column sums only
  the fields it names, and this one named none.

  The demo seed now writes forgone export, so the end-to-end suite hovers the
  breakdown - the longest rollover the table has - in both languages. The
  README says Forgone Export does not know about an export limit: it counts only
  generation the house used, but values all of it as though it could have been
  sold.

- **HEA-200 and HEA-188 - two open questions, answered.** HEA-200 asked whether a
  household should be told their meters disagree. After HEA-211 and HEA-213 the
  disagreement cannot reach any published figure, and nothing a household could
  change would move one, so it stays in the diagnostics; the threshold question
  got its first two data points, two orders of magnitude apart (0.2% of battery
  throughput on the reference instance, a quarter to a third on GitHub 34's).
  HEA-188 asked whether a battery charge should be priced at the margin rather
  than reprice a load already running on sunshine. **It already is**: the house
  balance gives a charge the interval's import first and shares the blend only
  after, which is the forum's rule exactly, measured through the engine with and
  without a charge beside the load. The ticket's premise was wrong when it was
  written, and ADR-0002 now carries an Update saying so.

- **HEA-215** - GitHub 40 and Discussion 36: a household whose recorder keeps only
  a chosen list of entities saw every sensor with a value and every card at zero,
  because the cards read long-term statistics. The troubleshooting page now says
  so, and to copy the integration's entity ids rather than write a pattern,
  because entity ids follow the instance's language.

- **HEA-211 and HEA-213 - the battery loss, a third and fourth time.** `xamrex`
  came back on 0.8.1 with the figure still climbing. The bound HEA-206 armed was
  running, and barely binding.

  **HEA-211: the bound was floored tick by tick.** It is measured every five
  seconds, and a battery's counters (0.1 kWh steps) and its level (1% steps)
  move at different moments. A tick where the charge counter moved and the level
  had not allowed the whole step; the tick where the level caught up owed it
  back, and flooring at zero forgave it. Against his own readings the floored
  bound allowed **7.6 kWh over a morning his meters allowed 0.23** - the whole
  ADR-0015 rectification, one layer down from where it was first fixed.

  **HEA-213: the level is not a reliable instant reading.** With HEA-211 the
  bound was carried, and the figure still came out at twice what his meters
  allowed over two days, because it was published at the *peak* of the level's
  drift against the meters - about 1 kWh either side over a day, low in the
  evening and caught up at full, which fits an LFP charge estimate. A figure that
  only counts upwards keeps a peak for ever. Both sides of the measurement are now
  running totals from one anchor, and what is published is the least the lower
  of them has read over the last 24 hours, so a drift shorter than a day never
  arrives. Battery Losses runs a day behind, and holds still for a day after an
  upgrade, a fresh install or first filling in the level. Holding a full charge
  as the reference point instead was rejected because a battery capped below
  full, the reference household's included, would never publish.

  Replayed against his 48 hours: **0.875 kWh, exactly what his meters allow**,
  against 5.52 published by 0.8.1 and 1.77 by HEA-211 alone.

  How it went is worth recording as well as what shipped. **Two diagnoses were
  wrong before the data came in**: the overnight rise was first put down to the
  bound and then, wrongly, retracted - it was a steady ~95 W the house meters do
  not see (inverter standby is the likely cause) getting through the same floored
  bound. A reply had already told the household the night was "something
  different". **The replay harness had a bug** that gave every reconcile the same
  clock, and produced a confident zero. And the engine tests' `max_quiet_span=0`
  counts only part of a step that follows a quiet run, which is what HEA-206's
  test comment had mistaken for a property of the snapshot.

  HEA-212 was raised alongside: the diagnostics carry neither the battery level
  nor its capacity, which is why every round of this needed another CSV.

- **HEA-196, HEA-197 and HEA-198** - the three fixes awaiting release as 0.7.2,
  all of them downstream of one household's report and one afternoon's
  measurement. Worth reading together, because each changed what the next was
  about.

  **HEA-196: battery loss overstated fourfold.** GitHub #34, raised 2026-10-04 and
  recorded nowhere for two days. Their own inverter counters bound the loss at
  0.70 kWh over a window where we published 2.82. The cause was not their
  configured capacity, which was the reporter's hypothesis and then mine - it is
  that the loss is a **residual of four house meters**, so every disagreement
  between them is attributed to the battery. A 4% over-read on one of them moves
  the published figure by 50%, and it scales with generation rather than with the
  battery, which is why a large array and a small battery produce a large
  multiple. Now capped at `charge - discharge - gain`, from the metered totals
  rather than the ledger's write-down: that write-down looks like the same
  quantity and is not, because `_loss_ceiling` already caps it against the same
  house balance, and `reconcile` being down-only leaves it at zero for ever on a
  battery that was not empty at install. Both were tried and measured first. The
  excess is **refused rather than carried**, against ADR-0015's instinct, because
  it is a metering disagreement and not energy that arrived late; what was refused
  is counted in the diagnostics, which tells a household with inconsistent meters
  apart from one whose accounting is wrong.

  **HEA-197: the cost range was infeasible, not merely wide.** A device reporting
  hourly spans twelve slices, and the range priced its whole step at the cheapest
  and at the dearest. But a step is spread in proportion to what each slice
  consumed, so a slice where the house used 0.1 kWh never receives a whole
  kilowatt-hour - the old floor described a distribution the allocation excludes.
  Measured at 0.0030 against a published 0.27030. Now bounded over feasible
  spreads, which lifted that floor ninety-fold and left the ceiling untouched,
  because it binds only where capacity binds.

  **HEA-198: the range moved to a rollover on Paid, with the column a choice.**
  0.7.1 made the column appear for the first time and it read as a second
  headline. A focusable span, revealed on hover, focus **and tap**, because a tap
  gives focus where it can never produce a hover and a dashboard is read on a
  phone. Home Assistant's own tooltip element was rejected on ADR-0013's decision
  3: a component that fails to load would make the range unreachable rather than
  plain, and a chart earns that risk where a small reveal does not.

  Three things about how this went, rather than what shipped. **The reporter was
  right and I twice told them otherwise** - first that their battery settings were
  unconfigured, inferred from a diagnostics block that never carries them, and
  that draft was nearly sent. **Two guard tests caught real omissions** that the
  affected files' own tests had passed: the snapshot field classifier and the
  diagnostics key set. And **CI caught a stale bundle** after five local gates
  came back green, because `npm run build` is not among them - which
  `CONTRIBUTING.md` says plainly and I did not follow.

- **HEA-195** - a restart was thought to un-publish up to five minutes of the
  whole-home total. **Closed 2026-10-06 having measured the premise away.** Six
  demo restarts, one on the reference instance with 0.139972 kWh deliberately at
  stake, and the 0.7.1 HACS update itself: **none lost anything**, because Home
  Assistant rewrites its restore cache at stop. Only an outright SIGKILL loses,
  and that bound is 15 minutes of draw - `STATE_DUMP_INTERVAL`, confirmed
  empirically on the live instance. The original 0.179 kWh sample is closed
  unexplained rather than resolved, with the two observations that would reopen it
  written down.

- **HEA-193** - the demo harness could not tell a house still building from one
  that had stalled, so a slow container read as a broken one and the suite ran at
  one pass in five. **Shipped 2026-10-06.** It now names the devices that are not
  ready and splits them by cause, says "unchanged for 3m 1s" where nothing is
  moving instead of claiming progress, prints the entry's state, settings,
  snapshot age and entities per subentry on giving up, and says plainly when the
  house left behind by `--keep` is incomplete. The verdict is pure and tested,
  because the defect was a message. A full two-language run passed afterwards,
  including the Spanish pass that had not completed at all on the day it was
  raised.
- **HEA-151** - closed 2026-10-06 with nothing built. Everything it asked for had
  shipped under HEA-152, HEA-168, HEA-169 and HEA-153, tests included; its one
  remaining item, the gross entity, was declined. See Epic 10 item 1 above.

- **HEA-209 - 0.8.0 read the import price and called it export**, found against the
  reference instance's real Energy Dashboard minutes before it was updated, and
  only because Paul asked whether anything should be checked first. Released as
  0.8.1 the same hour.

  Home Assistant stores a grid source's flows two ways and **they do not name the
  prices the same**: on a `flow_to` entry the export price is
  `entity_energy_price`, while on the source itself - the shape from 2026.9, and
  the one most installations are on - that key means the *import* price and the
  export one carries a suffix. The reader treated the source as a flow when no
  `flow_to` was present, so it fell back onto the import price sitting beside it.

  The reference household is paid nothing for export, so their correct figure was
  zero throughout, and they would instead have had every self-consumed kWh valued
  at 0.093 - on the Paid column, which includes it by default, growing every sunny
  day and never correcting itself.

  **The meter reader beside it is right to do exactly what this did**, because
  `stat_energy_to` really is the same key in both shapes. Only the prices differ,
  and that pattern was carried across on the strength of a sentence in the
  fixture's own docstring claiming both shapes were "exercised elsewhere". They
  were not. Three green tests covered the shape that had been imagined; one look
  at a real `energy_sources` covered the shape households are on.

- **HEA-38 and HEA-208 - the last documented accuracy bias, closed.** ADR-0002
  priced self-consumed generation at zero and said openly that the saving figure
  was optimistic because of it. That held for three months and stopped being
  enough when `h227` derived the question independently on the forum, with
  figures: solar from the battery at 13.333p/kWh against cheap import at
  4.555p/kWh, which **reverses which source is worth storing**. A household
  scheduling a charge was getting opposite advice from a convention they never
  chose.

  It is published as **Forgone Export**, per device, beside the cost and never
  inside it, at the export rate the household already told the Energy Dashboard.
  Cost by device adds it to the cost column by default and changes the heading
  when it does, because a figure including forgone revenue is not what they
  paid. ADR-0026 and ADR-0027 carry the reasoning.

  **The shape of the answer is the interesting part.** HEA-208 was raised saying
  the battery half needed the engine to carry two ledgers at once. That is only
  true if the answer has to arrive by re-pricing the discharge; as a disclosure
  beside the cost it is one accumulator on the ledger that already exists. So no
  published cost moved, the reconciliation identity is untouched, and no
  household's history stopped matching what follows.

  Three things this turned up. The engine's one funnel for attributing energy to
  its sources, `add_by_source`, made a money figure impossible to miss on any of
  the four paths - where ADR-0025 threaded one by hand and silently lost
  EUR 0.0705 per settlement. **A guard that broke setup for every household with
  no Energy Dashboard** was caught by the diagnostics tests within a minute. And
  a **rate read on restore but never written** meant a restored bucket valued
  late generation at nothing - found a release after it shipped, by the work that
  reused the same path.

- **HEA-206 and HEA-207 - the household who came back.** `xamrex` updated to
  0.7.2, saw the same fourfold battery-loss figure, and said so. He was right
  twice over.

  **The bound HEA-196 added had never applied to anybody who already had the
  integration installed.** Both places that take its meter baseline sit behind a
  branch that runs once in a household's lifetime and had already run for them,
  so it waited for a starting point it would never be given. His diagnostics said
  nothing had ever been refused, which is how it was found. It is now armed in
  `restore`, from the meters as restored.

  **And `reset_totals` cleared the wrong counter**, so the one figure he was
  trying to reset carried on from where it was. The measured loss was split from
  the ledger's write-down by HEA-182 and the reset was left pointing at the old
  one - with its docstring updated to describe the behaviour it no longer had.

  The lesson is one line: **every test built a fresh accountant, and a restored
  snapshot is the only path a household is on after their first day.** Same shape
  as HEA-194, where a condition that could never be met had a green test
  asserting the met version.

- **HEA-203 and HEA-204 - the rollover, and why nothing caught it.** HEA-198's
  reveal was shown by switching `display` from `none` to `inline`, which puts the
  text into the cell and re-sizes every column in the table. It reached a release.
  It is now absolutely positioned, verified as a number rather than a look:
  identical column widths open and closed at 1600 px and at 390 px.

  Nothing caught it because **the demo had never rendered a cost range at all** -
  the figure is opt-in and `seed.mjs` wrote none, so no screenshot and none of the
  end-to-end checks could reach it. The demo now turns it on in both passes, and
  one of the two new checks is the assertion the fault needed and the unit suite
  cannot make.

- **HEA-199** - closed 2026-10-08, **and its own premise disproved.** The battery
  loss was not 17% low and nothing was being carried: `_loss_balance` read zero at
  every step of a traced replay, and flushing the tail published nothing. The
  trace pointed somewhere narrower. The balance headroom is set per *priced*
  interval and an interval where nothing moved is never priced, so it does not
  exist until something moves - and the interval that brings it into existence is
  already inside it when the baseline is finally taken. The baseline landed one
  interval late and that interval's loss was never published. **The shortfall is a
  flat 0.1 kWh at 3, 6, 12, 48 and 240 round trips**, so "17%" was 1 in 6, and
  `_loss_baseline` persists, so it bit once per household at first configuration.
  The fix takes the baseline at zero while the headroom is absent, which is what
  has accumulated; the branch protecting a household who configure their battery
  later is untouched and its test passes unchanged.

- **HEA-203** - the rollover HEA-198 shipped re-laid the whole table out on hover,
  which reached a release. `.revealed` went from `display: none` to
  `display: inline`, putting the range *into* the cell, and a table sizes its
  columns to their contents. Now absolutely positioned, out of flow, reading as a
  boxed overlay beside the figure - left rather than above or below, because
  `overflow-x: auto` makes the other axis clip, and left is the one side that does
  not land on Would have paid. Verified as a number in a real browser: identical
  column widths open and closed at 1600 px and at 390 px.

- **HEA-204** - **the demo had never rendered a cost range at all**, which is why
  nothing caught HEA-203. The range is opt-in, so `seed.mjs` wrote no bound
  statistics and neither a screenshot nor any of the end-to-end checks could reach
  it. `configure.mjs` now turns it on through the options flow once every device
  exists and waits for the bound sensors before seeding; the seeded bounds bracket
  the actual cost by construction rather than approximately. On in both passes,
  because the bound sensors carry translated entity ids and the Spanish pass is
  the only thing that would catch an id nothing reads. Two checks added, the
  second being the one HEA-203 needed and the unit suite cannot make: revealing
  the range changes no column's width.

- **HEA-205** - raised Urgent on 2026-10-08 and **cancelled the same day**, which
  is worth recording because the evidence runs the other way to the instinct. A
  device's cost sat 12.4x above its own published ceiling on one day in September,
  read inside a single bucket where all three accumulators were live, so not the
  baseline artefact it first looked like. Paul identified the input: both hot water
  heater plugs had their counters rescaled by firmware, and that device has not run
  in months. Checked across all thirteen bounded devices for September and October,
  every other one has its ceiling above its paid figure by 1.10x to 2.70x -
  including the device with the coarsest counter on the instance, which is the one
  most likely to accrue debt. One inversion, on the one corrupted counter. **The energy was
  fiction, so the cost is fiction, and a bound that "contained" it would present a
  fabricated figure as a well-bounded one** - the range failing to support it is
  the disclosure working. Already guarded for the future by HEA-157 and HEA-159:
  the step is refused against what the house meter saw over the same span, and a
  `rescaled_source` Repair names the entity and the factor.

- **HEA-187** - the generic-assertion audit, closed 2026-10-02 as mostly
  addressed, with the standard rather than a sweep as the live obligation.
  Re-measured on 2026-10-06 against the same classification: 53 of the original
  57 still match, but almost all of those are narrowing guards - either inside a
  helper whose caller asserts the value, or followed by an assertion on a value
  derived from the one guarded. **One was genuinely vacuous** and is fixed: the
  test claiming a household accounts normally when the Energy Dashboard cannot be
  read asserted only that its data existed, and never drove an interval, so it
  passed with every figure zero. The count is a search space, not a defect count,
  and that remains true in both directions.

### Epic 12 - Tariff catalogue and supplier shortlist (DECIDED AGAINST 2026-11-13)

HEA-281 proposed a shared catalogue of offers a household could import as
plans, and a shortlist ranking them against its history. Every route to one
needs something the project should not depend on:

- **Someone maintaining prices.** Offers, promotions and regulated charges
  change constantly: eight public sources gave eight different prices for one
  Spanish offer in November 2026. A stale price is worse than none, because it
  ranks offers wrongly while looking authoritative.
- **A regulator's licence.** Spain's comparator data is reserved to private and
  research use, and a request is likely to end in a charge or a refusal.
- **Prices reported by households.** Open to abuse, honest mistakes and
  retention deals agreed with one customer.

Australia's CDR feed is the one clean source, for one active household. So the
epic and HEA-282 to HEA-287, HEA-291 and HEA-292 are cancelled. Four
single-country tickets are parked: HEA-288 (compare on the CNMC, the first to
return to once nothing else is left), HEA-289 (CDR spike), HEA-266 (Energy
Manager files) and HEA-290 (supply-meter readings). Where accurate prices come
from is the household's own bill (HEA-298), which works in every country.

Since 2026-11-25 the parked tickets sit in the epics below: HEA-266 and HEA-289
in Epic 13, HEA-288 and HEA-290 in Epic 15.

### Epics 13 to 16 (grouped 2026-11-25)

The open backlog after 1.8.1, grouped so each area reads as one piece of work.
In Linear each epic is a parent ticket, in the project "Home Energy Advisor -
after 1.0". A part is built only when a household needs it.

- **Epic 13 - What a plan can price (HEA-323).** HEA-322, a demand or capacity
  charge from a household's sensor as its own bill line (discussion 67), shipped
  in 1.9.0: each plan can name the sensor, and "Buying everything from the grid"
  carries the same charge. hlps4 is checking it against their December invoice.
  Parked until a household needs them: HEA-315 (bands by season), HEA-309 (price
  sensors that follow an allowance, parked 2026-12-29), HEA-263 (a measured
  demand charge, after HEA-322), HEA-266 (Energy Manager files) and HEA-289
  (Australian plan data).
- **Epic 14 - What the installation earns (HEA-324).** HEA-306 (the plan a
  household would be on without its installation) shipped in 1.9.0: the card
  says what the installation saved against it, and `compare_plans` returns it.
  HEA-242 (payback) was first meant to go through BatteryLedger; with no word
  from its maintainer it was built here instead (5d66153, 1.14.0), worked out
  month by month from what the installation cost (ADR-0050). HEA-340 (a late
  battery discharge priced as if reported live, discussion 69) shipped with it.
  HEA-341 (1.15.0) measures the saving against the current plan
  unless another is ticked, so payback works without marking a plan. HEA-351 has
  the payback card lead with the month it pays for itself, and carries its chart
  on to that month. HEA-353 keeps payback's finished months in memory, so a load
  works out only the months still changing. HEA-305 (the generation's and battery's shares) is parked.
- **Epic 15 - Checking against the bill (HEA-325).** HEA-298 (prices and meters
  against a bill) is done: HEA-334 and HEA-335 (enter a bill and see it checked,
  ADR-0049) in 1.12.0, HEA-336 (every bill checked, side by side) in 1.13.0.
  HEA-290 (supply-meter readings) and HEA-288 (compare on the CNMC) are parked.
- **Epic 16 - Reference home upkeep (HEA-326), local only.** HEA-319 (tidy up
  after moving to HEA's price sensors, and an audit of every generation,
  electricity and pricing sensor) is done: the old price, standing charge and
  PEES entities are gone, and 232 orphaned statistics were cleared on
  2026-12-28. Left: HEA-123 (the post-winter battery review).

Outside any epic: HEA-295 (edit plans from the card, parked). HEA-272 (clear a
chosen period's figures, discussion 58) shipped in 1.9.0: a Configure step that
shows what it will remove, and an admin-only `clear_period` action. Every
figure's history for the period is cleared and money totals drop with it;
energy totals keep the period, because Home Assistant reads any fall in a
`total_increasing` counter as a loss or a meter reset. HEA-343 (1.15.0) prices a
public holiday as one when the holiday calendar loads after the price sensors.
HEA-345 added a setup guide a household can give its AI assistant, and HEA-346
has the demo enter plans, installation costs and a bill, so the README shows the
plan comparison, the bill check and payback. HEA-347 seeds the demo with a year
of the house's figures, with seasons, so the payback picture projects a date
and the bill check reads a whole month. All three are documentation only, and
reach HACS users with the next release. HEA-348 raised the `node-forge` override
to 1.5.0 for Dependabot alerts 46 to 48 (development scope only). HEA-352 runs
each table's row lines under the names as well as the figures, and keeps the
bills table only as wide as its figures need.

Sequencing: 1 → 2 → 3 → 4 → 5 → 6 → 8. Epic 3 had no HA dependencies and could
start as soon as Epic 1 landed. Epic 7 is cancelled, and Epic 9 closed with
nothing taken upstream. Epic 10 runs whenever there is appetite for it and
blocks nothing, because it is new capability rather than a fix. Epic 11 is not
scheduled at all: it is whatever households report next. Epic 12 was decided
against.

## Risks and open questions

- **Model complexity risk.** Full allocation from day one is meaningfully more
  work than the binary gate (interval ledger, battery ledger, cross-device
  allocation). Accepted deliberately: accuracy is the product. Fallback if
  blocked: deficit-capped per-device model (documented in ADR-0002).
- **Helper auto-creation feasibility.** ~~Programmatic utility_meter/Integral
  creation is proven in the wild (PowerCalc) but not first-party API; spike
  early in Epic 4, internal implementation as fallback.~~ **Resolved (2026-07-21,
  HEA-34):** the Integral path shipped - programmatic native-helper creation is
  proven against real HA (idempotent, and no phantom energy across `unavailable`
  spans). The internal-implementation fallback was not needed. The shared spike
  de-risks the native `utility_meter` path (HEA-23). See ADR-0004 → Update.
- **Sensor coarseness.** cycle-resetting aircon units report 0.25 kWh steps with no power
  sensor; spreading deltas across 5-min buckets is an approximation.
  **Observed (2026-07-23) and corrected (2026-07-27, HEA-48):** a coarse device's
  deltas span past the ~20-min finalisation watermark, and the engine originally
  *dropped* the older portions - silently reattributing an estimated 30-50 % of
  such a device's energy to Untracked (the aggregate invariant still held, which
  hid it). The earlier "energy totals stay correct" note here was wrong. Fixed by
  retained-context reallocation (ADR-0006): late portions correct their finalised
  bucket for 24 h, and only energy older than that is dropped - then logged.
  Per-bucket *cost* allocation remains the approximation; energy is now conserved.
  **Reopened and closed properly (2026-08-10/11, HEA-74/77).** "Energy is now
  conserved" was still too confident. HEA-48's fix let a coarse step be booked
  into the *single* bucket where the counter moved, and overnight one step can
  exceed everything the house consumes in five minutes - published whole-home
  energy ran 29-44 % above the metered house load, and tracked devices were
  priced at a quarter to a sixth of the tariff. Deltas now accrue from the
  counter's last *movement* rather than its last reading. What remains is a
  measured ~1 % inflation (HEA-77): the true accrual profile inside a quiet run
  is unknowable, so an even estimate can exceed one five-minute slice while
  reconciling across the span. Cost Savings is exactly invariant to it by
  ADR-0014. Weighting by a device's own run signal was measured and rejected
  (HEA-75, cancelled): it recovers only 0.96 % → 0.70 %.
  Reconciliation validation is HEA-28.
- **Finalisation lag (first-run UX).** The engine waits a ~20-minute margin
  (15-min lateness + 5-min bucket) before finalising an interval, so costs lag
  real time and a fresh install reads as "nothing is working" for ~20 min -
  observed on the first live install. Tuning / a "warming up" signal tracked in
  HEA-47.
- **Seasonality.** One summer week cannot validate the winter battery regime;
  explicit post-winter accuracy review required before claiming the model is
  proven.
- **Price sensor generality.** MVP assumes a sensor reporting current price in
  currency/kWh. Tariff-integration adapters (Nordpool, Octopus, PVPC) are
  post-MVP.
- **Linear free plan** caps the workspace at 250 non-archived issues and 2
  teams. HEA is the second team; archive Done issues if the cap approaches.

## Out of scope (MVP)

Per `PRD.md`: forecasting, optimisation, automation, scheduling recommendations.
Additionally deferred: tariff-integration adapters, devices with neither power
nor energy data, `total` state_class device sources. (Export opportunity cost
was on this list and is now built, as Could have earned: HEA-38, HEA-229.)

### Decided against

Recorded so a request for one of these finds the reasoning rather than starting
it again. Each has a closed Linear ticket with the detail.

- **Standing charges** (HEA-97, closed 2026-10-23). A fixed daily fee is not a
  cost of running any device, and this integration counts what each device's
  use cost. A household whose Energy Dashboard prices one as a grid source
  already sees it there; setup leaves such a source out (HEA-221). It would
  take a very good case to reopen this (maintainer).
- **Payback for exported energy** (HEA-97, closed 2026-10-23). Money received
  for energy that no device used, so not a cost of running anything either. Not
  to be confused with Could have earned, which is what solar the house used
  could have earned had it been exported, and is built. **Reconsidered
  2026-10-25** as one part of a whole-home return on the installation, never a
  device figure (HEA-241, with payback on top in HEA-242). Built as **Exports
  earned** on the What your installation earned card, read from the Energy
  Dashboard's own compensation statistic (ADR-0034); it is still no device's
  figure and never part of Actual Cost.
- **Following an optimiser's grid-charging signal** (HEA-234, closed
  2026-10-23). Measured on the reference home and worth about €0.001 a day; see
  its entry above for what would reopen it.
- **A setting to raise the 100 kW credible-step limit** (HEA-138, closed
  2026-10-23). For a farm, workshop or small commercial site, not a home: 100 kW
  is about 1.4 times the largest domestic supply. Nobody has asked, and a
  setting on a guess is one to maintain for ever and a way to switch the guard
  off. A site that does exceed it sees the refusal in a Repair naming the input,
  so it is not silent. Reopen when such a household asks. Decided the same way
  for the 100 kWh ceiling on the statistics (ADR-0044, maintainer 2026-11-18).
- **A sensor per tariff plan** (HEA-302, 2026-11-17). Its state would need one
  fixed period and a timed re-read of every plan's history, and the table does
  not fit in attributes. The `compare_plans` action answers on demand instead.
- **Flagging a power-only device whose upstream has died** (HEA-158, closed
  2026-10-23). An integration that publishes `0` W instead of `unavailable` when
  its backend fails makes a dead device look exactly like one switched off, and
  "zero for N hours" would fire on every seasonal device and teach households
  to ignore Repairs. The fault and its notice belong to the upstream
  integration: a failed login raises its own reauthentication there. Seen only
  once, on the reference home. Reopen if a household is misled by it with no
  upstream notice to go on.
- **Offering HEA's view in Home Assistant's add-view dialog** (HEA-108, closed
  2026-10-23). A change to Home Assistant's own frontend to save two lines of
  YAML on one of three ways to get the cards; the other two (a new dashboard,
  or cards added one at a time) need none, and `docs/dashboard.md` shows the
  two lines. Reopen if households keep asking how to add the view.
- **Fixing `utility_meter`'s unit adoption upstream** (HEA-62, closed
  2026-10-23). Still a bug in Home Assistant: a cycle reset or calibrate
  publishes a value before the meter has a unit, so a total over a device that
  has not run yet is recorded without one and Home Assistant later flags the
  change. But cycle totals have been opt-in since HEA-145, the rows involved
  hold only zeros, Home Assistant's own repair clears it in one click, the
  README's Known issues says so, and no household has reported it. Not worth an
  upstream PR that has to argue past PR #56112's design. The fix and its test
  are kept on the `utility-meter-adopt-source-unit` branch of a local core
  checkout. Reopen if households report the notices.

The README's "What Actual Cost does not include" tells households about the
first two.

> The custom Lovelace card was previously listed here as out of scope ("only if
> evidence demands it"). ADR-0008 moved it **into** scope as the flagship
> presentation deliverable: core cards cannot express an arbitrary date range
> with a device filter, which is the product's central question.

### Ideas, not planned

Worth doing one day, but not tickets: kept here so they are not lost, and out of
the backlog until someone asks or the case gets stronger.

- **Costing a stored fuel or water supply** (2026-10-25). A tank of heating oil,
  or a water tank filled from deliveries, a pumped well or rainwater, works like
  a battery. It fills from sources at different prices, and what is drawn off is
  costed at what it cost to put in, which the battery accounting already does.
  A pumped well's cost is a device HEA already tracks. Not planned: each
  delivery has its own price, so it has to be entered by hand. Telling the
  sources apart from a tank level is fragile, and a per-device water cost needs
  flow meters almost no home has. The likely value is a whole-home cost per
  litre, and it may be better as a separate integration that borrows the battery
  accounting. Gas is left out: one supply and almost no per-device gas meters,
  so the Energy Dashboard already gives its cost.
