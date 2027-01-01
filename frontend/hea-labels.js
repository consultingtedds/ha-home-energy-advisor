/**
 * The words the cards use, from the integration's own translation files.
 *
 * Every card string was hardcoded English until HEA-88, against the project's
 * own day-one rule. `hea-format.js` localises *formats* - money, energy, dates,
 * all through `Intl` - so the numbers were already right in any locale and the
 * words around them were not.
 *
 * The strings live in `strings.json` and `translations/{en,es}.json` under the
 * `common` section with a `card_` prefix - the same files and the same
 * translator workflow as the config flow and the entity names. That works
 * because `frontend/get_translations` takes `category` as a free string and Home
 * Assistant derives the available categories from the translation files
 * themselves, so no second translation system is needed (ADR-0018).
 *
 * One concept had four spellings before this - "Paid" on two cards, "Actual
 * Cost" and "Actual cost" on two others - which is what happens when an idea is
 * written out afresh at each site that shows it. Naming them once removes the
 * drift rather than correcting it.
 *
 * The triad is three past-tense verbs. "Would have paid" carries the
 * counterfactual in its grammar, where "at grid price" left a household to infer
 * that the figure was imaginary. The pricing rule is unchanged and still never
 * named after absent hardware (ADR-0009); it moves into the range note and the
 * explanation card as the *reason* the two differ, which is where an explanation
 * belongs and a column header does not.
 *
 * These are card labels, not entity names. Entity names are nouns that stand
 * alone - `sensor.cloud_polled_pump_actual_cost` reads correctly in a template,
 * where no column header supplies the noun - and stay as ADR-0003 and ADR-0009
 * have them.
 */

/**
 * Where the strings live, and why here rather than in a section of their own.
 *
 * A `cards` section was the obvious shape and hassfest rejects it outright -
 * `gen_strings_schema` is a plain `vol.Schema`, so voluptuous forbids any
 * top-level key it does not name, and CI and HACS validation both run it.
 * `common` is on that list, typed as a flat `{slug: string}` map, which is
 * exactly the shape wanted; a category is whatever a translation file's
 * top-level keys happen to be, so it is fetchable unchanged. The `card_` prefix
 * keeps these apart from the backend strings sharing the section.
 */
const CATEGORY = "common";
const DOMAIN = "home_energy_advisor";
const PREFIX = `component.${DOMAIN}.${CATEGORY}.card_`;

/**
 * English, as the fallback before the fetch resolves and if it fails.
 *
 * Duplicated from `en.json` deliberately: a card must render words on its first
 * paint, and the key alone ("would_have_paid") is worse than the English. The
 * copies are pinned together by `hea-labels.test.js`, so they cannot drift -
 * `en.json` remains the canonical text a translator works from.
 *
 * Keyed without the `card_` prefix the files carry; `strip` removes it, so the
 * cards read `labels.paid` rather than `labels.card_paid`.
 */
export const DEFAULTS = Object.freeze({
  paid: "Paid",
  would_have_paid: "Would have paid",
  saved: "Saved",
  lost: "Lost",
  range_column: "Paid (min-max)",
  range_note:
    "Paid (min-max) is the widest range these readings allow, not a typical " +
    "error: a meter that reports every 30-90 minutes leaves the exact moment " +
    "of use unknown.",
  range_whole_home:
    "What you paid could honestly sit between {range} - the widest these " +
    "readings allow, not a typical error.",
  range_device: "What you paid could be between {range}.",
  range_note_rollover:
    "Hover over or tap a figure in Paid to see the range it could honestly " +
    "have been. That range is the widest these readings allow, not a typical " +
    "error: a meter that reports every 30-90 minutes leaves the exact moment " +
    "of use unknown.",
  forgone_column: "Could have earned",
  forgone_note:
    "Could have earned is what the generation each device used could have " +
    "earned had you exported it instead, at your export rate at the time. It is " +
    "money you did not receive, not money you paid, and it is not part of Paid.",
  forgone_hidden_note:
    "Could have earned, what the generation each device used could have earned " +
    "had you exported it instead, is shown on a wider screen.",
  device_costs_note:
    "The solid part of each bar is what the device cost. The whole bar is what " +
    "it would have cost had all its energy come from the grid, at your grid " +
    "price at the time.",
  compared: "{change} vs {before}",
  compared_period: "{period} vs {compared}",
  saved_share: "{percent} of what you would have paid was saved.",
  lost_share: "{percent} more was paid than the grid would have cost.",
  change: "Change",
  compared_series: "Earlier period",
  device: "Device",
  energy: "Energy",
  rate: "Rate",
  total: "Total",
  grid: "Grid",
  generation: "Generation",
  battery: "Battery",
  from_grid: "From the grid",
  from_generation: "From generation",
  from_battery: "From the battery",
  from_battery_grid: "From battery (grid)",
  of_which_stored_solar: "Of which stored generation",
  energy_used_came_from: "Where the {energy} of energy used came from",
  including_stored_solar: "including stored generation",
  energy_used: "Energy used",
  unaccounted: "Unaccounted",
  self_sufficiency_note:
    "Generation stored in the battery, such as solar, counts as your own. " +
    "Battery energy charged from the grid does not, and is shown on its own.",
  household: "Household",
  generation_saved: "Generation saved",
  battery_saved: "Battery saved",
  exports_earned: "Exports earned",
  installation_note:
    "For the whole home: your own generation, your battery and your exports, " +
    "measured against your current tariff. What the battery lost is taken off " +
    "what it saved.",
  no_installation:
    "There is no generation or battery here, so nothing for an installation to " +
    "have earned.",
  title_installation: "What your installation earned",
  title_plans: "Compare tariff plans",
  tab_summary: "Summary",
  tab_devices: "Devices",
  tab_tariffs: "Tariffs",
  plans_your_plan: "Current plan",
  plans_cheapest: "Cheapest",
  plans_on_now: "Your plan",
  plans_since: "Your plan since {date}",
  plans_until: "Your plan until {date}",
  plans_from: "Your plan from {date}",
  plans_archived_one:
    "{count} plan is archived and not shown. To bring it back, untick Archived in its settings.",
  plans_archived_many:
    "{count} plans are archived and not shown. To bring one back, untick Archived in its settings.",
  plans_energy: "Import cost",
  plans_export: "Export income",
  plans_daily: "Daily charges",
  plans_plan: "Plan",
  plans_you_pay: "What you pay",
  plans_you_earn: "What you earn",
  plans_market_price: "Market price",
  plans_export_rate: "Export",
  plans_per_day: "{amount}/day",
  plans_total: "Total",
  plans_without_group: "Buying everything",
  plans_without: "from the grid",
  plans_saves: "your installation saves you {amount}",
  plans_costs_more: "your installation costs you {amount} more",
  plans_vs_current: "vs current plan",
  plans_same_short: "The same",
  plans_in_credit: "{amount} in credit",
  plans_cheaper: "{amount} cheaper",
  plans_dearer: "{amount} dearer",
  plans_flows: "Imported {imported} and exported {exported} in this period.",
  plans_flows_compared: "Imported {imported} and exported {exported} in the hours compared.",
  plans_flows_import: "Imported {imported} in this period.",
  plans_flows_import_compared: "Imported {imported} in the hours compared.",
  plans_breakdown_hidden:
    "Import cost, export income and daily charges are shown on a wider screen.",
  plans_breakdown_hidden_import: "Import cost and daily charges are shown on a wider screen.",
  plans_breakdown_hidden_demand:
    "Import cost, export income, daily charges and demand charges are shown on a wider screen.",
  plans_breakdown_hidden_import_demand:
    "Import cost, daily charges and demand charges are shown on a wider screen.",
  plans_incomplete:
    "Not every hour has a price, so it cannot be compared. Edit the plan to " +
    "finish its bands.",
  plans_note:
    "For the whole home: each plan priced at the electricity you actually " +
    "imported and exported, as if your battery had run the same way. Prices are " +
    "compared as you entered them.",
  plans_no_readings:
    "Your grid meters recorded nothing in this period, so there is nothing to compare.",
  plans_no_current:
    "Your current plan could not be priced for this period, so no plan is compared with it.",
  plans_current_daily_missing:
    "Plans are compared with your current plan once it has its daily charge: " +
    "Settings > Repairs asks for it.",
  plans_your_prices: "The prices you pay",
  plans_your_export_price: "Your export price",
  plans_daily_missing: "Not given yet",
  plans_installation_saved:
    "Your installation saved you {saved}: on {plan}, buying everything from the grid, you'd have paid {without}, and you paid {paid}.",
  plans_installation_cost_more:
    "Your installation cost you {saved} more: on {plan}, buying everything from the grid, you'd have paid {without}, and you paid {paid}.",
  plans_installation_saved_current:
    "Your installation saved you {saved}: at your current plan's prices, buying everything from the grid, you'd have paid {without}, and you paid {paid}.",
  plans_installation_cost_more_current:
    "Your installation cost you {saved} more: at your current plan's prices, buying everything from the grid, you'd have paid {without}, and you paid {paid}.",
  plans_installation_hint:
    "To see what your installation saved you, tick The plan I'd be on without my installation in that plan's settings.",
  plans_demand: "Demand charges",
  plans_demand_missing: "No reading",
  plans_demand_note:
    "Demand charges are counted in Buying everything from the grid too, so what your installation saves leaves out what it saved by lowering your peak.",
  plans_no_price:
    "{sensors} recorded no statistics in this period, so it cannot be compared. " +
    "Check it in Developer Tools > Statistics: a price sensor needs the state " +
    "class measurement for Home Assistant to keep them.",
  plans_no_price_current:
    "{sensors} has no statistics for some of this period, so your current plan " +
    "cannot be priced. To price those hours, add the plans you were on, each " +
    "with the day it started, under Plans you've been on, in your current " +
    "plan's settings. To keep its statistics from now on, give the sensor the " +
    "state class measurement.",
  plans_current_history_from:
    "Hours your price sensors have no statistics for are priced at the plan " +
    "you were on that day: {plans}.",
  plans_export_unpaid: "{amount} of export not paid: capped at each month's energy cost.",
  plans_export_carried: "{amount} of export carried forward and not yet used.",
  plans_left_out_meters:
    "Left out of every plan, daily charges included: {when}. Your grid meters " +
    "recorded nothing then.",
  plans_left_out_price:
    "Left out of every plan, daily charges included: {when}. {sensor} recorded " +
    "no statistics then. Check it in Developer Tools > Statistics.",
  plans_left_out_many:
    "Left out of every plan, daily charges included: {when}. {sources} recorded " +
    "nothing then. Check any sensor named in Developer Tools > Statistics.",
  plans_your_grid_meters: "your grid meters",
  plans_stretch: "{from} to {to}",
  plans_stretch_kwh: "{from} to {to} ({kwh})",
  plans_left_out_impossible:
    "Left out of every plan, daily charges included: {when}. {sensor} recorded more than a home can use in an hour then. Correct it from Settings > Repairs.",
  plans_open: "Select a plan to see its total line by line, as a bill lists it.",
  plans_rate: "Rate",
  plans_used: "Used",
  plans_amount: "Amount",
  plans_day: "{days} day",
  plans_days: "{days} days",
  plans_unnamed_price: "Price",
  plans_export_beyond: "Export beyond its allowance",
  plans_capped: "Not paid under the export cap",
  plans_average: "average {rate}",
  plans_average_title:
    "{average} on average: your cheapest price is {cheapest} and your dearest {dearest}.",
  plans_average_title_market:
    "{average} on average: the cheapest hour you imported in was {cheapest}, and the dearest {dearest}.",
  plans_average_note:
    "The average is the import cost divided by the kWh imported: worked out from your use, not one of the plan's prices.",
  plans_market_hourly: "Market prices are applied hour by hour, at each hour's average.",
  plans_market_five_minutes: "Market prices are applied five minutes at a time.",
  plans_market_from:
    "Market prices are applied five minutes at a time from {date}, and hour by " +
    "hour, at each hour's average, before that.",
  no_plans:
    "No tariff plans yet. Add one from the Home Energy Advisor integration, " +
    "with Add tariff plan.",
  title_totals: "Cost summary",
  title_devices: "Cost by device",
  title_device_costs: "What each device cost",
  title_cost_over_time: "Cost over time",
  title_sources: "Where the energy came from",
  title_self_sufficiency: "Self-sufficiency",
  title_distribution: "Where the cost went",
  title_distribution_energy: "Where the energy went",
  no_devices: "No devices are being tracked yet.",
  no_devices_in_filter: "No tracked device matches what the page is showing.",
  title_filter: "Show",
  filter_everything: "Everything",
  filter_rooms: "Rooms",
  filter_floors: "Floors",
  filter_labels: "Labels",
  filter_devices: "Devices",
  filter_unfiled: "Not in one",
  // Appended to a container's name to label the part of it nothing else
  // accounts for - "Kitchen Circuit Untracked". Home Assistant's own device
  // chart uses this word for the same quantity, which is reason enough to use
  // theirs; a household meeting both should meet one word.
  device_untracked: "Untracked",
  hourly_shape_estimate:
    "One device's hourly shape is an estimate: each meter reading is spread " +
    "across the hours it spanned, so cost may not land in the hour the energy " +
    "was used.",
  still_accruing:
    "The last interval is still being counted, so its bar will grow. Figures " +
    "are complete about twenty minutes behind the clock, which is how long " +
    "meters are given to report.",
  statistics_failed: "Statistics could not be loaded.",
  loading: "Loading…",
  no_picker: "Add an Energy date picker card to choose the range.",
  chart_not_loaded:
    "Home Assistant's chart component is not loaded. Adding any energy or " +
    "statistics card to this dashboard will load it.",
  no_cost_in_period: "No cost recorded in this period.",
  no_energy_in_period: "No energy recorded in this period.",
  editor_title: "Title",
  editor_collection_key: "Energy period (collection key)",
  editor_devices: "Devices (all, if none are chosen)",
  editor_sort_by: "Order by",
  editor_layout: "Layout",
  editor_metric: "Measure by",
  editor_group_by_floor: "Group by floor",
  editor_group_by_area: "Group by area",
  editor_range: "Show the cost range as",
  editor_range_auto: "Automatic: a column where there is room",
  editor_range_rollover: "A rollover on Paid",
  editor_range_column: "Its own column",
  editor_hide_columns: "Columns to hide (Device and Paid are always shown)",
  title_bills: "Bills checked",
  bills_none:
    "No bills yet. Add one from the Home Energy Advisor integration, with Add bill.",
  bills_period_energy: "{period}: energy",
  bills_period_price: "{period}: price",
  bills_energy: "Energy",
  bills_price: "Price",
  bills_daily: "Daily charges",
  bills_per_day: "{amount}/day",
  bills_total: "Total",
  bills_export_energy: "Export: energy",
  bills_export_price: "Export: price",
  bills_export_credit: "Export: credit",
  bills_both: "Bill {bill}, charged {charged}",
  bills_low: "HEA is low",
  bills_high: "HEA is high",
  bills_tolerance:
    "Each figure is how far what HEA charged is from the bill. ! marks one " +
    "further out than meter accuracy explains, 3% for energy and totals, or " +
    "more than 1% out for a price or the daily charges. Hover over or tap a " +
    "figure to see both.",
  bills_price_changed: "{bill}: HEA's recorded price for {period} changed on {day}.",
  bills_left_out: "{bill}: hours with no data were left out, so were not charged.",
  bills_no_current_plan: "{bill}: there is no current plan to check it against.",
  bills_no_price:
    "{bill}: the current plan has no price for some of its days, from {entities}.",
  bills_no_daily_charge:
    "{bill}: the current plan has no daily charge yet. Answer its Repair, or " +
    "give it on the current plan's settings.",
  title_payback: "Payback",
  payback_none:
    "Nothing entered yet. Add what the installation cost from the Home Energy " +
    "Advisor integration, with Add installation cost.",
  payback_spent: "Spent",
  payback_recovered: "Recovered",
  payback_to_recover: "Still to recover",
  payback_beyond: "Recovered beyond what it cost",
  payback_saved: "Saved, from your statistics",
  payback_typed: "Saved up to {day}, from your records",
  payback_rebates: "Rebates paid",
  payback_against: "What it saved is measured against {plan}.",
  payback_against_current:
    "What it saved is measured against your current plan, buying everything " +
    "from the grid. If you would be on another plan without your installation, " +
    "mark it in that plan's settings.",
  payback_paid_back: "Paid for itself in",
  payback_projected: "Pays for itself around",
  payback_after: "{years} after your first purchase",
  payback_so_far: "recovered so far",
  payback_share: "{share} recovered",
  payback_of: "{recovered} of {spent}",
  payback_today: "Today",
  payback_estimate:
    "An estimate: the last 12 months' saving carried on, counting rebates still " +
    "to come on their days. It knows nothing of price changes, wear or repairs " +
    "to come.",
  payback_not_on_course:
    "At the last 12 months' saving, it is not on course to pay for itself.",
  payback_too_soon:
    "A date it pays for itself by needs 12 whole months of saving, so it " +
    "appears on {day}.",
  payback_unpriced_year:
    "No date it pays for itself by yet: some of the last 12 months could not be " +
    "worked out.",
  payback_no_plan:
    "To work out what it saved, mark the plan you would be on without your " +
    "installation, in that plan's settings.",
  payback_no_data:
    "{period}: no statistics, so no saving is counted. To cover it, add what " +
    "the installation recovered before Home Energy Advisor.",
  payback_not_priced:
    "{period}: what it saved could not be worked out, because a plan could not " +
    "be priced. The Tariffs tab says why.",
});

/**
 * The in-flight fetch per language, and the answer once it lands.
 *
 * The *promise* is cached, not just the result: a dashboard mounts its cards
 * together, so they all ask before any answer exists, and caching only the
 * resolved value gives one request per card. The second map serves the
 * synchronous render path, which cannot await a promise.
 */
const pending = new Map();
const resolved = new Map();

const languageOf = (hass) => hass?.locale?.language || hass?.language || "en";

/** Fetch this household's language, once per language per page. */
export const loadLabels = (hass) => {
  const language = languageOf(hass);
  if (!pending.has(language)) {
    pending.set(
      language,
      fetchLabels(hass, language).then((labels) => {
        resolved.set(language, labels);
        return labels;
      }),
    );
  }
  return pending.get(language);
};

/**
 * Failure is not an error worth surfacing: the household gets English, which is
 * what it got before any of this existed. A card whose words are a fallback is
 * still a working card, where one that refused to render would not be.
 */
const fetchLabels = async (hass, language) => {
  try {
    const { resources } = await hass.callWS({
      type: "frontend/get_translations",
      language,
      category: CATEGORY,
      integration: [DOMAIN],
    });
    return Object.freeze({ ...DEFAULTS, ...strip(resources) });
  } catch (error) {
    console.warn("home-energy-advisor: falling back to English labels", error);
    return DEFAULTS;
  }
};

/**
 * What is already loaded, for the synchronous render path.
 *
 * `_render` cannot await, so the words come from whatever `loadLabels` has
 * banked. A card's first paint is its loading state, and the fetch is awaited
 * before the first paint that shows figures.
 */
export const labelsFor = (hass) => resolved.get(languageOf(hass)) ?? DEFAULTS;

/** Home Assistant returns fully-qualified keys; the cards use the bare ones. */
const strip = (resources) =>
  Object.fromEntries(
    Object.entries(resources ?? {})
      .filter(([key, value]) => key.startsWith(PREFIX) && value)
      .map(([key, value]) => [key.slice(PREFIX.length), value]),
  );

/** `{range}`-style placeholders, filled the way Home Assistant fills its own. */
export const fill = (template, values) =>
  Object.entries(values).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, value),
    template,
  );

/** Test seam: a fresh page has no cache, and neither should a fresh test. */
export const resetLabels = () => {
  pending.clear();
  resolved.clear();
};
