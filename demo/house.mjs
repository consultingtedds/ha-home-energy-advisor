/**
 * The imaginary household, in one place.
 *
 * Every name and every number here is invented. Nothing traces to the reference
 * instance, and nothing here was measured - the figures are chosen so each card
 * shows the thing it exists to show, and the relationships between them are
 * arranged rather than computed (HEA-80).
 *
 * Naming is constrained, and the constraint is load-bearing. This repo is public
 * and `scripts/privacy_check.py` refuses a room word joined to another word,
 * because that shape is how the maintainer's floor plan leaked four times. So
 * the rooms here are bare - Bedroom and Guest Room, never a qualified bedroom -
 * and every device name in this file has been run through the checker, which
 * also compares against a local list of the maintainer's real hardware.
 *
 * That is what makes the screenshots safe as well as the source. Images are the
 * one thing the checker cannot read, so the guarantee has to come from the fact
 * that everything in them is generated from this file.
 *
 * To change what the screenshots show, change this file and rerun the harness.
 */

/** Two floors, so the cost distribution card has a hierarchy worth drawing. */
export const FLOORS = [
  { key: "ground", name: "Ground floor", level: 0 },
  { key: "upstairs", name: "Upstairs", level: 1 },
];

export const AREAS = [
  { key: "living_room", name: "Living Room", floor: "ground" },
  { key: "kitchen", name: "Kitchen", floor: "ground" },
  { key: "garage", name: "Garage", floor: "ground" },
  { key: "bedroom", name: "Bedroom", floor: "upstairs" },
  { key: "guest_room", name: "Guest Room", floor: "upstairs" },
  { key: "bathroom", name: "Bathroom", floor: "upstairs" },
];

/**
 * The house-level sensors, as `config/configuration.yaml` names them.
 *
 * Setup asserts each one exists rather than trusting the mapping, so renaming a
 * template sensor fails loudly instead of quietly producing a screenshot with an
 * empty card in it.
 */
export const HOUSE = {
  dayRate: "sensor.electricity_day_rate",
  exportPrice: "sensor.electricity_export_price",
  gridImportDay: "sensor.grid_import_day",
  gridImportNight: "sensor.grid_import_night",
  gridExport: "sensor.grid_export",
  generation: "sensor.solar_generation",
  batteryCharge: "sensor.battery_charge",
  batteryDischarge: "sensor.battery_discharge",
  houseConsumption: "sensor.house_consumption",
};

/**
 * Two batteries, as the Energy Dashboard holds them, each with a level and a
 * capacity (ADR-0031).
 *
 * Two because one hides everything this exists to show: the batteries are
 * counted as one pool, and only with a second does each get a Battery Losses of
 * its own, nested under the pool's. The levels and capacities are what let the
 * loss be measured at all, so without them neither device appears.
 *
 * `lossWeekKwh` is what each is seeded as losing in a usual week, unequal so
 * the two rows can be told apart. The pool's figure is their sum, which is how
 * the integration publishes it.
 */
export const BATTERIES = [
  {
    name: "Main Battery",
    charge: HOUSE.batteryCharge,
    discharge: HOUSE.batteryDischarge,
    level: "sensor.battery_level",
    capacity: 10,
    lossWeekKwh: 1.9,
  },
  {
    name: "Second Battery",
    charge: "sensor.second_battery_charge",
    discharge: "sensor.second_battery_discharge",
    level: "sensor.second_battery_level",
    capacity: 5,
    lossWeekKwh: 1.1,
  },
];

/**
 * The tariff the seeded year is priced against, matching the template sensors.
 * Two steps, because a flat rate makes the cost-over-time card a straight line
 * and takes the point out of "run it in the afternoon instead". The export rate
 * is what the seed values forgone export at.
 */
export const TARIFF = {
  peak: 0.312,
  offPeak: 0.114,
  peakFrom: 8,
  peakUntil: 22,
  export: 0.074,
};

/**
 * What the current plan charges a day. The Energy Dashboard holds no daily
 * charge, so the household gives it on the current plan, and a bill cannot be
 * checked without it.
 */
export const CURRENT_DAILY_CHARGE = 0.42;

/**
 * Offers the household is weighing against what it pays (HEA-346), so the
 * comparison has one that would have cost less and one that would have cost
 * more. Invented, and named for their shape rather than after any supplier:
 * a picture of a real offer would be an advert, and its prices a household's.
 *
 * Each band is `[from, until, price name]` and runs every day.
 */
export const PLANS = [
  {
    name: "Flat rate",
    dailyCharge: 0.38,
    exportPrice: 0.05,
    prices: [{ name: "Standard", importPrice: 0.235 }],
    bands: [[0, 24, "Standard"]],
  },
  {
    name: "Time of use",
    dailyCharge: 0.44,
    exportPrice: 0.08,
    prices: [
      { name: "Night", importPrice: 0.095 },
      { name: "Day", importPrice: 0.228 },
      { name: "Peak", importPrice: 0.385 },
    ],
    bands: [
      [0, 7, "Night"],
      [7, 17, "Day"],
      [17, 21, "Peak"],
      [21, 24, "Day"],
    ],
  },
  {
    name: "Overnight saver",
    dailyCharge: 0.41,
    exportPrice: 0.06,
    prices: [
      { name: "Overnight", importPrice: 0.072 },
      { name: "Standard", importPrice: 0.268 },
    ],
    bands: [
      [0, 5, "Overnight"],
      [5, 24, "Standard"],
    ],
  },
];

/**
 * The day the battery went in. The seed gives the house no battery before it,
 * so the saving before then is the panels' alone (HEA-347).
 */
export const BATTERY_INSTALLED = "2026-02-03";

/**
 * What the installation cost, for payback (HEA-242): the panels, a grant
 * towards them, and a battery added later, which is the step that starts the
 * climb again on the card's chart.
 */
export const INSTALLATION_COSTS = [
  { kind: "cost", name: "Solar panels", day: "2025-04-14", amount: 6800 },
  { kind: "grant", name: "Solar grant", day: "2025-06-02", amount: 1200 },
  { kind: "cost", name: "Battery", day: BATTERY_INSTALLED, amount: 4900 },
];

/**
 * What the panels had saved before the seeded year, which payback cannot work
 * out because there are no statistics for it. Entered up to the seed's first
 * day, at about what the panels alone save a day, so it grows as the window
 * moves on and payback stays the same number of years away.
 */
export const RECOVERED_BEFORE = { name: "Saved before the records", perDay: 4.5 };

/**
 * Last month's bill. Its energy is what the meters recorded, 2% higher as a
 * utility's meter often reads, at the plan's own price, so the energy agrees. Its daily charge is a few cents above the
 * current plan's, which is the disagreement a bill check exists to find.
 */
export const BILL = { meterReadsHigh: 1.02, dailyCharge: 0.45 };

/**
 * How much of what the battery gives back was sunshine it stored earlier, where
 * a device says nothing else. The rest was bought off-peak. Stored sunshine is
 * free in what was paid and gave up its export, as the engine has it, so the
 * self-sufficiency card can count it without the cost cards disagreeing
 * (ADR-0033).
 */
export const STORED_SOLAR_SHARE = 0.6;

/**
 * A dual-rate meter, as the Energy Dashboard holds it: one grid source per
 * register, each with its own price (ADR-0032). The day register is priced by a
 * sensor and carries the export meter; the night register's price is a plain
 * number, the other kind a household can give.
 */
export const GRID_METERS = [
  {
    name: "Day Rate",
    import: HOUSE.gridImportDay,
    priceEntity: HOUSE.dayRate,
    export: HOUSE.gridExport,
  },
  {
    name: "Night Rate",
    import: HOUSE.gridImportNight,
    fixedPrice: TARIFF.offPeak,
  },
];

/**
 * The devices the demo tracks.
 *
 * `weekKwh` is a device's usual week: the seed writes a year (HEA-347), and
 * `season` moves energy between its weeks without changing that average (see
 * `seasons.mjs`). `share` splits a device's energy across the three sources,
 * and the seed turns that into money at the tariff above. `hours` is the window
 * it runs in, given as `[from, to]` and allowed to wrap past midnight;
 * `baseline` is the share that never stops, for things that tick over all day.
 *
 * The window is what decides the saving, more than the shares do. A device
 * timed for the middle of the day meets generation at its strongest and saves
 * almost everything; the same device left to run at eight in the evening saves
 * nearly nothing, because there is no sun and the tariff is at its dearest.
 *
 * Between them they set what each device *saves*, and the spread across the
 * house is deliberate rather than decorative. The cards colour a device by how
 * its cost compares to grid price, so a house where everything saves a little
 * paints every row the same and shows a reader nothing. These range from a
 * water heater that runs almost entirely on the roof, through devices that save
 * a useful fraction, down to evening loads that save close to nothing, and one
 * that costs more than the grid would have.
 *
 * Battery energy saves the difference between the price at the time and what
 * the charge cost, so it saves well during peak hours and nothing off-peak -
 * which is what lets the car charger's saving go negative.
 *
 * They fall into groups on purpose: three devices on midday timers saving most
 * of their cost, a middle band that saves a useful fraction, an evening band
 * that saves next to nothing, and one device below the line.
 *
 * The car charger is the deliberate exception. It draws battery energy that was
 * stored when electricity was dearer than it was at the moment the car took it,
 * so it cost more than buying the same energy off the meter would have. That is
 * a real outcome of battery arbitrage, HEA-39 renders it below the axis, and a
 * screenshot is the only place a reader meets it before their own dashboard
 * shows them one.
 */
export const DEVICES = [
  {
    name: "Air Conditioner",
    source: "sensor.air_conditioner_energy",
    kind: "energy",
    area: "living_room",
    // Afternoon into the evening, so it starts on the roof and ends on the
    // grid. The middle of the range, and the biggest single cost in the house.
    weekKwh: 41.6,
    share: { grid: 0.32, generation: 0.52, battery: 0.16 },
    hours: [12, 21],
    // Cooling, so mostly a summer load: little in January, most in July.
    season: { peak: "summer", swing: 0.7 },
  },
  {
    name: "Wall Lights",
    // A power sensor, so the integration creates an Integral helper for it. The
    // README says that happens; one device here makes it visible.
    source: "sensor.wall_lights_power",
    kind: "power",
    area: "living_room",
    // On after dark, when the roof gives nothing and the tariff is at its
    // dearest. The floor of the range.
    weekKwh: 3.9,
    share: { grid: 0.96, generation: 0.0, battery: 0.04 },
    hours: [19, 24],
  },
  {
    name: "Dishwasher",
    source: "sensor.dishwasher_energy",
    kind: "energy",
    area: "kitchen",
    // Delayed until the early afternoon, which is the whole point of a delay
    // timer. One of the three that save most of what they cost.
    weekKwh: 9.4,
    share: { grid: 0.07, generation: 0.86, battery: 0.07 },
    hours: [13, 17],
  },
  {
    name: "Tumble Dryer",
    source: "sensor.tumble_dryer_energy",
    kind: "energy",
    area: "kitchen",
    // The classic evening load: dear hours, no sun left. The contrast with the
    // washing machine that fed it is the argument the README makes.
    weekKwh: 16.2,
    share: { grid: 0.84, generation: 0.02, battery: 0.14 },
    hours: [18, 22],
    // Used more when the washing can't go on the line.
    season: { peak: "winter", swing: 0.35 },
  },
  {
    name: "Washing Machine",
    source: "sensor.washing_machine_energy",
    kind: "energy",
    area: "kitchen",
    // Timed for the middle of the day, which is exactly what the README
    // suggests doing, and it shows.
    weekKwh: 7.1,
    share: { grid: 0.03, generation: 0.92, battery: 0.05 },
    hours: [12, 15],
  },
  {
    name: "Car Charger",
    source: "sensor.car_charger_energy",
    kind: "energy",
    area: "garage",
    // Overnight, off the battery, in the hours when the grid was cheapest
    // anyway. Buying it off the meter would have cost less.
    weekKwh: 34.5,
    share: { grid: 0.15, generation: 0.0, battery: 0.85 },
    hours: [1, 6],
    // Stored dear, drawn cheap. The saving comes out negative on purpose, so
    // none of it is sunshine: the battery was filled from the grid for it.
    storedCostPremium: 1.6,
    storedSolar: 0,
  },
  {
    name: "Ceiling Fan",
    source: "sensor.ceiling_fan_energy",
    kind: "energy",
    area: "bedroom",
    // Bedtime onwards, largely on stored energy, in hours that are still dear.
    // Saves a fair share without ever seeing the sun.
    weekKwh: 5.2,
    share: { grid: 0.60, generation: 0.05, battery: 0.35 },
    hours: [20, 24],
    season: { peak: "summer", swing: 0.8 },
  },
  {
    name: "Panel Heater",
    source: "sensor.panel_heater_energy",
    kind: "energy",
    area: "guest_room",
    // Heated on demand in the evening, at whatever the grid costs at the time.
    weekKwh: 11.3,
    share: { grid: 0.90, generation: 0.02, battery: 0.08 },
    hours: [18, 23],
    // Barely on in summer.
    season: { peak: "winter", swing: 0.9 },
  },
  {
    name: "Water Heater",
    source: "sensor.water_heater_energy",
    kind: "energy",
    area: "bathroom",
    // The best case the product has to show: an automation that heats it in
    // the five hours either side of noon, on the roof, for very nearly nothing.
    // This is the row a reader should notice, and the one worth copying.
    weekKwh: 28.7,
    share: { grid: 0.01, generation: 0.96, battery: 0.03 },
    hours: [11, 16],
    // Colder water in winter takes more heating, when the sun gives less.
    season: { peak: "winter", swing: 0.25 },
  },
  {
    name: "Kitchen Circuit",
    source: "sensor.kitchen_circuit_energy",
    kind: "energy",
    area: "kitchen",
    // A clamp on a breaker, with three of the devices above it on that circuit.
    // `contains` is what the Energy Dashboard is told, and the integration reads
    // the hierarchy from there rather than from anything of its own (HEA-168).
    //
    // **`weekKwh` here is what the circuit used *itself*** - its sockets and
    // lighting, not the appliances. That is what the integration publishes for a
    // device holding others, so it is what the seed has to write: the children
    // are counted under their own names, and counting them here too would make
    // every card disagree with the whole-home total.
    //
    // The clamp's own sensor reads the whole circuit, which is `configuration.yaml`'s
    // business and is where engine mode gets a gross figure to net.
    contains: ["Dishwasher", "Tumble Dryer", "Washing Machine"],
    weekKwh: 8.8,
    share: { grid: 0.54, generation: 0.34, battery: 0.12 },
    hours: [7, 23],
  },
  {
    name: "Garage Circuit",
    source: "sensor.garage_circuit_energy",
    kind: "energy",
    area: "garage",
    // The other half of the pair, and the control: a circuit with **nothing
    // tracked on it**. It is an ordinary device, and the cards must leave it
    // alone - no suffix, nothing indented under it - which is what makes the
    // treatment of the circuit above legible rather than decorative.
    //
    // The Car Charger is in this room and is *not* on this circuit: an EV
    // charger gets a dedicated one. Declaring it here would be the double count
    // the README warns about (HEA-170), which is the household's to avoid.
    weekKwh: 6.4,
    share: { grid: 0.71, generation: 0.18, battery: 0.11 },
    hours: [6, 22],
  },
];

/**
 * Untracked energy: everything the household has not named. The integration
 * creates this pseudo-device itself, and it is what makes the shares add up to
 * the whole bill, so the seed has to give it a share worth showing.
 */
export const UNTRACKED = {
  // Everything else in the house averaged together, so it lands mid-range:
  // neither the best nor the worst row on the card, which is what a remainder
  // made of many unrelated things should look like.
  weekKwh: 63.5,
  share: { grid: 0.58, generation: 0.30, battery: 0.12 },
  hours: [7, 23],
  // Much of it never stops - standby, the router, the fridge - so a good part
  // of the day carries a floor rather than a window.
  baseline: 0.45,
  // Lighting and the rest of the house draw a little more in winter.
  season: { peak: "winter", swing: 0.1 },
};

/**
 * Sensors the demo deliberately leaves untracked, so the discovery screen has
 * something to list. Two genuine candidates, then two false friends: discovery
 * still offers a battery or a forecast but sorts it last, and the screenshot is
 * where a reader sees that behaviour before meeting it.
 */
export const UNTRACKED_SOURCES = [
  "sensor.fridge_freezer_energy",
  "sensor.oven_energy",
  "sensor.phone_battery_energy",
  "sensor.solar_forecast_today",
];

/**
 * The two cost-range concepts, named here because the seed and the setup both
 * need them and `seed.mjs` runs on import.
 *
 * They read "lowest/highest possible cost" rather than floor and ceiling because
 * that is what the sensors are keyed by - a mismatch between the two spellings
 * is what made the range unreachable once already (HEA-84, HEA-194).
 */
export const BOUND_CONCEPTS = ["lowest_possible_cost", "highest_possible_cost"];
