/**
 * Give the demo house what a household enters once it is set up: the current
 * plan's daily charge, offers to compare against it, what the installation
 * cost, and a bill to check (HEA-346).
 *
 *   import { addTariffsBillAndCosts } from "./tariffs.mjs";
 *
 * Without them the Tariffs tab and the payback card photograph empty, which is
 * how the README came to show nothing added since 1.0.0.
 *
 * Driven through the integration's own subentry flows, as `configure.mjs`
 * drives the devices, so what reaches the cards is what a household's answers
 * produce. Run after the seed: the bill is written from what its days were
 * charged, so they have to exist first.
 *
 * Idempotent: what is already there is left alone, so a rerun of the
 * screenshots does not stack a second set of plans on the first.
 */

import {
  BILL,
  CURRENT_DAILY_CHARGE,
  INSTALLATION_COSTS,
  PLANS,
  RECOVERED_BEFORE,
} from "./house.mjs";
import { HaSocket } from "./ha-client.mjs";
import { api, created } from "./configure.mjs";
import { localDay, seedWindow } from "./seasons.mjs";

const FLOW = "/api/config/config_entries/subentries/flow";

/** Add everything the Tariffs tab and the payback card read. */
export async function addTariffsBillAndCosts(token, entryId) {
  const days = seededDays();
  const kept = await subentries(token, entryId);

  await setCurrentDailyCharge(token, entryId, kept);
  for (const plan of PLANS) {
    if (titled(kept, "plan", plan.name)) continue;
    await addPlan(token, entryId, plan);
    console.log(`  + plan ${plan.name}`);
  }
  for (const cost of [...INSTALLATION_COSTS, recoveredBefore(days)]) {
    if (titled(kept, "installation_cost", cost.name)) continue;
    await addCost(token, entryId, cost);
    console.log(`  + ${cost.kind} ${cost.name}`);
  }
  if (!kept.some((subentry) => subentry.subentry_type === "bill")) {
    await addBill(token, entryId, days);
    console.log(`  + bill from ${days.first}, ${days.length} days`);
  }
}

/**
 * The bill's dates, and the day the typed recovery covers.
 *
 * The bill is last month's, as a household's usually is: with a year seeded
 * there is a whole month to bill (HEA-347). Not this month, which is
 * part-finished because the seed stops at the hour just gone: a bill over it
 * would say some of its hours had no data, which no household's bill does.
 *
 * The recovery covers the seed's first day, so the saving payback works out
 * starts on a 1st and its year is whole.
 */
function seededDays() {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const length = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
  return { first: localDay(first), length, before: seedWindow().recoveredDay };
}

async function subentries(token, entryId) {
  const socket = await HaSocket.connect(token);
  try {
    return await socket.send({ type: "config_entries/subentries/list", entry_id: entryId });
  } finally {
    socket.close();
  }
}

function titled(kept, type, title) {
  return kept.some((subentry) => subentry.subentry_type === type && subentry.title === title);
}

/** Start a subentry flow, new or opening one kept, and a way to answer it. */
async function startFlow(token, entryId, type, subentryId) {
  const started = await api(FLOW, token, {
    method: "POST",
    body: { handler: [entryId, type], ...(subentryId ? { subentry_id: subentryId } : {}) },
  });
  const answer = (body) =>
    api(`${FLOW}/${started.flow_id}`, token, { method: "POST", body });
  return { first: started, answer };
}

/**
 * Fail with the step's own errors where a form refused what it was given.
 *
 * A refused form comes back as the same form with `errors` set, which is a
 * perfectly successful HTTP response.
 */
function expectStep(result, stepId, what) {
  const refused = Object.keys(result.errors ?? {}).length > 0;
  if (result.type === "form" && result.step_id === stepId && !refused) return result;
  if (result.type === "menu" && result.step_id === stepId) return result;
  const reason = refused ? JSON.stringify(result.errors) : (result.reason ?? "");
  throw new Error(
    `${what}: expected step ${stepId}, got ${result.type} ${result.step_id ?? ""} ${reason}`,
  );
}

/**
 * Give the current plan its daily charge, unless it has one.
 *
 * The current plan follows the Energy Dashboard's prices, which hold no daily
 * charge, so a household gives it here; a bill cannot be checked without it.
 */
async function setCurrentDailyCharge(token, entryId, kept) {
  // The one plan the integration makes itself. Told apart from the offers by
  // being none of them: its title is translated, and the list carries no data.
  const offers = new Set(PLANS.map((plan) => plan.name));
  const current = kept.find(
    (subentry) => subentry.subentry_type === "plan" && !offers.has(subentry.title),
  );
  if (!current) throw new Error("The integration has made no current plan to price.");
  const flow = await startFlow(token, entryId, "plan", current.subentry_id);
  expectStep(flow.first, "current", "The current plan");
  const given = flow.first.data_schema.find((field) => field.name === "daily_charge");
  if (given?.description?.suggested_value !== undefined) {
    await api(`${FLOW}/${flow.first.flow_id}`, token, { method: "DELETE" });
    return;
  }
  const result = await flow.answer({ daily_charge: CURRENT_DAILY_CHARGE });
  if (result.type !== "abort") {
    throw new Error(`The current plan kept nothing: ${JSON.stringify(result)}`);
  }
  console.log(`  current plan charges ${CURRENT_DAILY_CHARGE} a day`);
}

/** One offer: its details and named prices, then its bands one at a time. */
async function addPlan(token, entryId, plan) {
  const flow = await startFlow(token, entryId, "plan");
  let result = flow.first;
  if (result.step_id === "user") result = await flow.answer({ start_from: "none" });
  expectStep(result, "details", plan.name);
  result = await flow.answer({
    name: plan.name,
    daily_charge: plan.dailyCharge,
    plan_export_price: plan.exportPrice,
    prices: plan.prices.map((price) => ({ name: price.name, import_price: price.importPrice })),
  });
  for (const [index, [from, until, price]] of plan.bands.entries()) {
    if (index > 0) {
      expectStep(result, "bands", plan.name);
      result = await flow.answer({ keep: keepAll(index), action: "add_band" });
    }
    expectStep(result, "band", plan.name);
    result = await flow.answer({
      days: "every_day",
      start_hour: from,
      end_hour: until,
      price,
    });
  }
  expectStep(result, "bands", plan.name);
  created(
    await flow.answer({ keep: keepAll(plan.bands.length), action: "save" }),
    plan.name,
  );
}

/** Every band entered so far, kept: the review lists them by position. */
const keepAll = (count) => Array.from({ length: count }, (_, index) => String(index));

/** One entry of what the installation cost, of its own kind. */
async function addCost(token, entryId, cost) {
  const flow = await startFlow(token, entryId, "installation_cost");
  expectStep(flow.first, "user", cost.name);
  const form = await flow.answer({ next_step_id: cost.kind });
  expectStep(form, cost.kind, cost.name);
  created(
    await flow.answer({ name: cost.name, day: cost.day, amount: cost.amount }),
    cost.name,
  );
}

/**
 * What the panels saved from the day they went in to the seed's first day, at
 * `RECOVERED_BEFORE.perDay`, to the nearest ten.
 */
function recoveredBefore(days) {
  const panels = INSTALLATION_COSTS.find((cost) => cost.kind === "cost").day;
  const elapsed = (Date.parse(days.before) - Date.parse(panels)) / 86_400_000 + 1;
  const amount = Math.round((elapsed * RECOVERED_BEFORE.perDay) / 10) * 10;
  return { kind: "recovered", name: RECOVERED_BEFORE.name, day: days.before, amount };
}

/**
 * Last month's bill, written from what that month was charged.
 *
 * Twice, because the integration is the only thing that knows what it charged:
 * kept first with placeholder figures, then read back through the bills card's
 * own check and corrected to figures a real bill for that month would print.
 */
async function addBill(token, entryId, days) {
  const placeholder = {
    figures: {
      first_day: days.first,
      days_charged: days.length,
      fixed_charges: 1,
      taxes: 0,
      total: 2,
      export_credit: 1,
      export_kwh: 1,
    },
    amount: 1,
    kwh: 1,
  };
  await enterBill(await startFlow(token, entryId, "bill"), placeholder, "create_entry");

  const charged = await chargedForBill(token, days.first);
  const kept = (await subentries(token, entryId)).find(
    (subentry) => subentry.subentry_type === "bill",
  );
  const flow = await startFlow(token, entryId, "bill", kept.subentry_id);
  expectStep(flow.first, "reconfigure", "The bill");
  const figures = await flow.answer({ next_step_id: "figures" });
  await enterBill({ first: figures, answer: flow.answer }, billFor(days, charged), "abort");
}

/** Answer the bill's figures, its one line and its check, ending as `ending`. */
async function enterBill(flow, bill, ending) {
  expectStep(flow.first, "figures", "The bill");
  const lines = await flow.answer(bill.figures);
  expectStep(lines, "lines", "The bill");
  const name = lines.data_schema.find((field) => field.name === "lines")?.default?.[0]?.name;
  const result = await flow.answer({
    lines: [{ name: name ?? "Energy", kwh: bill.kwh, amount: bill.amount }],
  });
  expectStep(result, "result", "The bill");
  const done = await flow.answer({});
  if (done.type !== ending) {
    throw new Error(`The bill ended as ${done.type}, not ${ending}: ${JSON.stringify(done)}`);
  }
}

/** What the integration charged for the bill's month, figure by figure. */
async function chargedForBill(token, firstDay) {
  const socket = await HaSocket.connect(token);
  try {
    const { bills } = await socket.send({ type: "home_energy_advisor/check_bills" });
    const bill = bills.find((candidate) => candidate.first_day === firstDay);
    if (!bill || bill.unchecked) {
      throw new Error(`The bill could not be checked: ${JSON.stringify(bill)}`);
    }
    const charged = (figure) =>
      bill.figures.find((row) => row.figure === figure && row.period === null)?.charged;
    return {
      kwh: charged("energy"),
      price: charged("price"),
      exportKwh: charged("export_energy"),
      exportPrice: charged("export_price"),
    };
  } finally {
    socket.close();
  }
}

/** The figures a real bill for the month would print. */
function billFor(days, charged) {
  const cents = (value) => Math.round(value * 100) / 100;
  const tenths = (value) => Math.round(value * 10) / 10;
  const kwh = tenths(charged.kwh * BILL.meterReadsHigh);
  const amount = cents(kwh * charged.price);
  const fixed = cents(days.length * BILL.dailyCharge);
  const exportKwh = tenths(charged.exportKwh / BILL.meterReadsHigh);
  return {
    figures: {
      first_day: days.first,
      days_charged: days.length,
      fixed_charges: fixed,
      taxes: 0,
      total: cents(fixed + amount),
      export_credit: cents(exportKwh * charged.exportPrice),
      export_kwh: exportKwh,
    },
    amount,
    kwh,
  };
}
