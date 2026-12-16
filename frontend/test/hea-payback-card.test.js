/**
 * @vitest-environment happy-dom
 *
 * Payback: what the installation cost, against what it has recovered (HEA-242).
 *
 * The working out is the integration's (`payback.py`); what is tested here is
 * what the card makes of it: spent, recovered and what is left, what recovered
 * is made of, where the installation stands on paying for itself, why a month
 * could not be counted, and a chart of the two totals over the installation's
 * life.
 */

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { formatDate, formatMoney, formatPeriod, localeFrom } from "../hea-format.js";
import { DEFAULTS as LABELS, fill, resetLabels } from "../hea-labels.js";
import { TAG, register } from "../hea-payback-card.js";
import { aHass, mountCard, settled, text } from "./doubles.js";

/** Panels, a grant, and a rebate, with a year and more of saving. */
const PROJECTED = {
  currency: "EUR",
  start: "2025-03-10",
  plan: "Flat offer",
  spent: 4700,
  recovered: 1580,
  typed: 0,
  typed_day: null,
  saved: 1400,
  rebates_paid: 180,
  outlook: "projected",
  payback_day: "2028-07-19",
  projection_from: null,
  unpriced: [],
  spent_line: [
    ["2025-03-10", 6200],
    ["2025-05-20", 4700],
  ],
  recovered_line: [
    ["2025-03-31", 100],
    ["2025-09-01", 780],
    ["2026-04-01", 1580],
  ],
};

const aHome = (payback = PROJECTED) =>
  aHass({
    callWS: vi.fn(async ({ type }) => {
      if (type === "home_energy_advisor/payback") return payback;
      if (type === "frontend/get_translations") return { resources: {} };
      throw new Error(`unexpected ${type}`);
    }),
  });

const mount = (hass) => mountCard(TAG, hass);
const ready = (card, state) => settled(expect, card, state);
const LOCALE = { ...localeFrom(aHass()), currency: "EUR" };
const money = (value) => formatMoney(value, LOCALE);
const day = (iso) => formatDate(new Date(`${iso}T00:00`), LOCALE);

const figure = (card, key) =>
  card.shadowRoot.querySelector(`[data-figure="${key}"]`)?.textContent.trim();
const outlook = (card) => card.shadowRoot.querySelector(".outlook")?.textContent.trim();
const notes = (card) =>
  [...card.shadowRoot.querySelectorAll(".notes li")].map((note) => note.textContent.trim());
const chartOf = (card) => card.shadowRoot.querySelector("ha-chart-base");
const seriesOf = (card, id) => chartOf(card).data.find((series) => series.id === id);

beforeAll(() => {
  // Home Assistant's component, stood in for so the card will render its chart.
  if (!customElements.get("ha-chart-base")) {
    customElements.define("ha-chart-base", class extends HTMLElement {});
  }
});

beforeEach(() => {
  resetLabels();
  document.body.replaceChildren();
});

afterEach(() => vi.unstubAllGlobals());

describe("registration", () => {
  it("is registered, and offers itself in the card picker", () => {
    // Given / When / Then
    expect(customElements.get(TAG)).toBeDefined();
    expect(globalThis.customCards).toEqual(
      expect.arrayContaining([expect.objectContaining({ type: TAG })]),
    );
    expect(() => register()).not.toThrow();
  });
});

describe("the figures", () => {
  it("shows spent, recovered, and what is still to recover", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then
    expect(figure(card, "spent")).toBe(money(4700));
    expect(figure(card, "recovered")).toBe(money(1580));
    expect(figure(card, "remaining")).toBe(money(3120));
    expect(text(card)).toContain(LABELS.payback_to_recover);
  });

  it("says what recovered is made of", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then - what was saved, and the rebates paid; nothing typed in
    expect(figure(card, "saved")).toBe(money(1400));
    expect(figure(card, "rebates_paid")).toBe(money(180));
    expect(figure(card, "typed")).toBeUndefined();
  });

  it("names the day a typed amount covers", async () => {
    // Given - what the panels saved before the statistics, typed in
    const card = mount(aHome({ ...PROJECTED, typed: 910, typed_day: "2026-06-30" }));
    await ready(card);

    // Then
    expect(figure(card, "typed")).toBe(money(910));
    expect(text(card)).toContain(fill(LABELS.payback_typed, { day: day("2026-06-30") }));
  });

  it("says which plan the saving is measured against", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then
    expect(text(card)).toContain(fill(LABELS.payback_against, { plan: "Flat offer" }));
  });

  it("says when the saving is measured against the current plan (HEA-341)", async () => {
    // Given / When - no plan marked, so the current plan measures it
    const card = mount(aHome({ ...PROJECTED, plan: "Your current plan", plan_current: true }));
    await ready(card);

    // Then - said as what it is, with how to choose another
    expect(text(card)).toContain(LABELS.payback_against_current);
    expect(text(card)).not.toContain(fill(LABELS.payback_against, { plan: "Your current plan" }));
  });

  it("says by how much an installation paid for itself has gone beyond", async () => {
    // Given - recovered more than it cost
    const card = mount(
      aHome({
        ...PROJECTED,
        recovered: 5000,
        outlook: "paid_back",
        payback_day: "2027-11-03",
      }),
    );
    await ready(card);

    // Then - the gain, never a negative amount still to recover
    expect(figure(card, "remaining")).toBe(money(300));
    expect(text(card)).toContain(LABELS.payback_beyond);
    expect(text(card)).not.toContain(LABELS.payback_to_recover);
  });
});

describe("where it stands on paying for itself", () => {
  it("gives the projected day, as an estimate", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then
    expect(outlook(card)).toBe(fill(LABELS.payback_projected, { day: day("2028-07-19") }));
    expect(text(card)).toContain(LABELS.payback_estimate);
  });

  it("gives the day it paid for itself", async () => {
    // Given / When
    const card = mount(
      aHome({ ...PROJECTED, recovered: 5000, outlook: "paid_back", payback_day: "2027-11-03" }),
    );
    await ready(card);

    // Then - a day already passed is no estimate
    expect(outlook(card)).toBe(fill(LABELS.payback_paid_back, { day: day("2027-11-03") }));
    expect(text(card)).not.toContain(LABELS.payback_estimate);
  });

  it("says when a projection becomes possible, before a year has gone by", async () => {
    // Given / When
    const card = mount(
      aHome({
        ...PROJECTED,
        outlook: "too_soon",
        payback_day: null,
        projection_from: "2026-04-01",
      }),
    );
    await ready(card);

    // Then
    expect(outlook(card)).toBe(fill(LABELS.payback_too_soon, { day: day("2026-04-01") }));
  });

  it("says an installation saving nothing is not on course", async () => {
    // Given / When
    const card = mount(aHome({ ...PROJECTED, outlook: "not_on_course", payback_day: null }));
    await ready(card);

    // Then
    expect(outlook(card)).toBe(LABELS.payback_not_on_course);
  });

  it("holds the day where a month of the year could not be worked out", async () => {
    // Given / When
    const card = mount(aHome({ ...PROJECTED, outlook: "unpriced", payback_day: null }));
    await ready(card);

    // Then
    expect(outlook(card)).toBe(LABELS.payback_unpriced_year);
  });
});

describe("months that could not be counted", () => {
  it("asks for the plan without the installation where none is marked", async () => {
    // Given - every month unpriced for want of the plan
    const card = mount(
      aHome({
        ...PROJECTED,
        plan: null,
        saved: 0,
        unpriced: [
          { first_day: "2025-03-10", last_day: "2025-03-31", why: "no_plan" },
          { first_day: "2025-04-01", last_day: "2025-04-30", why: "no_plan" },
        ],
      }),
    );
    await ready(card);

    // Then - said once, not month by month
    expect(notes(card)).toEqual([LABELS.payback_no_plan]);
  });

  it("names the months before the statistics, from first to last", async () => {
    // Given
    const card = mount(
      aHome({
        ...PROJECTED,
        unpriced: [
          { first_day: "2025-03-10", last_day: "2025-03-31", why: "no_data" },
          { first_day: "2025-04-01", last_day: "2025-04-30", why: "no_data" },
        ],
      }),
    );
    await ready(card);

    // Then
    const period = formatPeriod(
      { start: new Date("2025-03-10T00:00"), end: new Date("2025-04-30T00:00") },
      LOCALE,
    );
    expect(notes(card)).toEqual([fill(LABELS.payback_no_data, { period })]);
  });
});

describe("the chart", () => {
  it("draws spent and recovered as steps through the installation's life", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then
    const spent = seriesOf(card, "spent");
    const recovered = seriesOf(card, "recovered");
    expect(spent.type).toBe("line");
    expect(spent.step).toBe("end");
    expect(spent.data.slice(0, 2)).toEqual([
      [new Date("2025-03-10T00:00").getTime(), 6200],
      [new Date("2025-05-20T00:00").getTime(), 4700],
    ]);
    expect(recovered.data[3]).toEqual([new Date("2026-04-01T00:00").getTime(), 1580]);
  });

  it("carries both lines on to today", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then - a line ending at its last event would read as nothing since
    const spentEnd = seriesOf(card, "spent").data.at(-1);
    const recoveredEnd = seriesOf(card, "recovered").data.at(-1);
    expect(spentEnd[1]).toBe(4700);
    expect(recoveredEnd[1]).toBe(1580);
    expect(spentEnd[0]).toBe(recoveredEnd[0]);
    expect(spentEnd[0]).toBeGreaterThanOrEqual(new Date("2026-04-01T00:00").getTime());
  });

  it("starts recovered at nothing on the installation's first day", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then - so both lines begin together
    expect(seriesOf(card, "recovered").data[0]).toEqual([
      new Date("2025-03-10T00:00").getTime(),
      0,
    ]);
  });

  it("offers a legend entry for each line", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then
    expect(chartOf(card).options.legend.data.map((entry) => entry.name)).toEqual([
      LABELS.payback_spent,
      LABELS.payback_recovered,
    ]);
  });
});

describe("the card's other states", () => {
  it("says where costs are added when there are none", async () => {
    // Given / When
    const card = mount(aHome({ ...PROJECTED, start: null }));
    await ready(card, "empty");

    // Then
    expect(text(card)).toContain(LABELS.payback_none);
  });

  it("does not claim a period, since payback covers the installation's life", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then
    expect(card.shadowRoot.querySelector(".period")).toBeNull();
  });

  it("asks once, however often the household is handed over", async () => {
    // Given
    const hass = aHome();
    const card = mount(hass);
    await ready(card);

    // When
    card.hass = hass;
    card.hass = hass;
    await Promise.resolve();

    // Then - it reads a month of statistics at a time, back to the start
    const asked = hass.callWS.mock.calls.filter(
      ([{ type }]) => type === "home_energy_advisor/payback",
    );
    expect(asked).toHaveLength(1);
  });

  it("says payback could not be loaded rather than showing nothing", async () => {
    // Given
    const hass = aHass({
      callWS: vi.fn(async ({ type }) => {
        if (type === "frontend/get_translations") return { resources: {} };
        throw new Error("no");
      }),
    });
    vi.spyOn(console, "error").mockImplementation(() => {});

    // When
    const card = mount(hass);
    await ready(card, "error");

    // Then
    expect(text(card)).toContain(LABELS.statistics_failed);
  });
});
