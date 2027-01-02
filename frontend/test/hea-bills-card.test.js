/**
 * @vitest-environment happy-dom
 *
 * Every saved bill's check, side by side (HEA-336).
 *
 * The checking is the integration's (`bill_check.py`); what is tested here is
 * what the card makes of it: a column per bill, newest first, a row per figure,
 * each cell how far apart the two figures are with both of them on tap, and a
 * mark on any figure outside the tolerance.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  formatDate,
  formatEnergy,
  formatPeriod,
  formatRate,
  localeFrom,
  rateUnit,
} from "../hea-format.js";
import { DEFAULTS as LABELS, fill, resetLabels } from "../hea-labels.js";
import { TAG, register } from "../hea-bills-card.js";
import { aHass, mountCard, settled, stateOf, text } from "./doubles.js";

/** One figure as the integration answers it. */
const aFigure = (figure, period, bill, charged, verdict = "agrees") => ({
  figure,
  period,
  bill,
  charged,
  difference: bill ? (charged - bill) / Math.abs(bill) : null,
  verdict,
});

const NOVEMBER = {
  id: "november",
  first_day: "2026-10-25",
  last_day: "2026-11-24",
  unchecked: null,
  no_price_entities: [],
  figures: [
    aFigure("energy", "Valle", 200, 195),
    aFigure("price", "Valle", 0.1, 0.1008),
    aFigure("energy", "Punta", 100, 102.8),
    aFigure("price", "Punta", 0.2, 0.2101, "hea_high"),
    aFigure("daily", null, 0.5, 0.497),
    aFigure("total", null, 115.79, 115.12),
  ],
  price_changes: [{ period: "Punta", day: "2026-11-24" }],
  left_out: [],
};

/** A month earlier, billing a period November's plan no longer has. */
const OCTOBER = {
  id: "october",
  first_day: "2026-09-25",
  last_day: "2026-10-24",
  unchecked: null,
  no_price_entities: [],
  figures: [
    aFigure("energy", "Valle", 180, 178),
    aFigure("price", "Valle", 0.1, 0.1003),
    aFigure("energy", "Llano", 50, 49),
    aFigure("daily", null, 0.5, 0.497),
    aFigure("total", null, 98.4, 97.41),
  ],
  price_changes: [],
  left_out: [["2026-10-03T10:00:00+02:00", "2026-10-03T14:00:00+02:00"]],
};

/** A bill there was no current plan to check against. */
const SEPTEMBER = {
  id: "september",
  first_day: "2026-08-25",
  last_day: "2026-09-24",
  unchecked: "no_current_plan",
  no_price_entities: [],
  figures: [],
  price_changes: [],
  left_out: [],
};

const BILLS = { currency: "EUR", bills: [NOVEMBER, OCTOBER, SEPTEMBER] };

/** Answers the card's requests as the integration does. */
const answering = (bills = BILLS) =>
  vi.fn(async ({ type }) => {
    if (type === "home_energy_advisor/check_bills") return bills;
    if (type === "frontend/get_translations") return { resources: {} };
    throw new Error(`unexpected ${type}`);
  });

const aHome = (bills) => aHass({ callWS: answering(bills) });
const mount = (hass) => mountCard(TAG, hass);
const ready = (card, state) => settled(expect, card, state);

const heads = (card) =>
  [...card.shadowRoot.querySelectorAll("thead th")].map((cell) => cell.textContent.trim());

const rowNames = (card) =>
  [...card.shadowRoot.querySelectorAll("tbody th")].map((cell) => cell.textContent.trim());

/** One figure's cell in one bill's column. */
const cell = (card, figure, bill) =>
  card.shadowRoot.querySelector(`[data-figure="${figure}"][data-bill="${bill}"]`);

/** The figure shown in a cell, without what is revealed on tap. */
const shown = (card, figure, bill) =>
  cell(card, figure, bill)?.querySelector(".apart")?.textContent.trim() ??
  cell(card, figure, bill)?.textContent.trim();

const notes = (card) =>
  [...card.shadowRoot.querySelectorAll(".notes li")].map((note) => note.textContent.trim());

const LOCALE = localeFrom(aHass());
const dates = (bill) =>
  formatPeriod(
    { start: new Date(`${bill.first_day}T00:00`), end: new Date(`${bill.last_day}T00:00`) },
    LOCALE,
  );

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

describe("the bills, side by side", () => {
  it("gives each bill a column, newest first, headed by its dates", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then
    expect(heads(card)).toEqual([
      "",
      dates(NOVEMBER),
      dates(OCTOBER),
      dates(SEPTEMBER),
    ]);
  });

  it("is as wide as its figures, and scrolls once they pass the card", async () => {
    // Given / When - one bill, whose figures a full-width table put a screen
    // away from their labels
    const card = mount(aHome({ ...BILLS, bills: [NOVEMBER] }));
    await ready(card);

    // Then
    // with room for the two figures a tap opens beside a percentage
    const scroll = getComputedStyle(card.shadowRoot.querySelector(".scroll"));
    expect(scroll.width).toBe("fit-content");
    expect(scroll.minWidth).toBe("min(384px, 100%)");
    expect(scroll.maxWidth).toBe("100%");
    expect(scroll.overflowX).toBe("auto");
  });

  it("gives each figure a row, in the order a bill's check reads", async () => {
    // Given / When - October bills a period November does not
    const card = mount(aHome());
    await ready(card);

    // Then - every period's energy and price, then the daily charges and the
    // total, with the period only October has after the ones November gives
    expect(rowNames(card)).toEqual([
      "Valle: energy",
      "Valle: price",
      "Punta: energy",
      "Punta: price",
      "Daily charges",
      "Total",
      "Llano: energy",
    ]);
  });

  it("shows how far apart the two figures are, to a tenth of a percent", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then - 195 kWh charged against 200 billed, and 102.8 against 100
    expect(shown(card, "energy:Valle", "november")).toBe("-2.5%");
    expect(shown(card, "energy:Punta", "november")).toBe("+2.8%");
    // and a figure a bill does not have is a dash, not a nought
    expect(shown(card, "energy:Llano", "november")).toBe("-");
    expect(shown(card, "price:Punta", "october")).toBe("-");
  });

  it("puts both figures behind the percentage, in their own units", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then - the bill's and what was charged, as the bill would print them
    const energy = cell(card, "energy:Valle", "november").querySelector(".revealed");
    expect(energy.textContent).toBe(
      fill(LABELS.bills_both, {
        bill: formatEnergy(200, LOCALE),
        charged: formatEnergy(195, LOCALE),
      }),
    );
    const price = cell(card, "price:Valle", "november").querySelector(".revealed");
    expect(price.textContent).toBe(
      fill(LABELS.bills_both, {
        bill: `${formatRate(0.1, LOCALE)} ${rateUnit(LOCALE)}`,
        charged: `${formatRate(0.1008, LOCALE)} ${rateUnit(LOCALE)}`,
      }),
    );
  });

  it("marks a figure outside the tolerance, in words as well as colour", async () => {
    // Given / When - Punta's price is charged 5% above the bill's
    const card = mount(aHome());
    await ready(card);

    // Then
    const flagged = cell(card, "price:Punta", "november");
    expect(flagged.classList.contains("out")).toBe(true);
    expect(flagged.querySelector(".mark").textContent).toBe("!");
    expect(flagged.querySelector(".reveal").getAttribute("aria-label")).toContain(
      LABELS.bills_high,
    );
    // and one that agrees is left plain
    expect(cell(card, "price:Valle", "november").classList.contains("out")).toBe(false);
    expect(cell(card, "price:Valle", "november").querySelector(".mark")).toBeNull();
  });

  it("says what a mark means, under the table", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then
    expect(text(card)).toContain(LABELS.bills_tolerance);
  });
});

describe("what a bill's check says beside its figures", () => {
  it("names a day HEA's recorded price changed, against its bill", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then
    expect(notes(card)).toContain(
      fill(LABELS.bills_price_changed, {
        bill: dates(NOVEMBER),
        period: "Punta",
        day: formatDate(new Date("2026-11-24T00:00"), LOCALE),
      }),
    );
  });

  it("says when hours with no data were left out of a bill", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then - so a check reading low there is not taken for a wrong price
    expect(notes(card)).toContain(fill(LABELS.bills_left_out, { bill: dates(OCTOBER) }));
  });

  it("keeps a bill that could not be checked, and says why", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then - its column is dashes, and the reason is under the table
    expect(shown(card, "total", "september")).toBe("-");
    expect(notes(card)).toContain(
      fill(LABELS.bills_no_current_plan, { bill: dates(SEPTEMBER) }),
    );
  });

  it("names the price sensors a bill could not be priced from", async () => {
    // Given - a bill whose dates the current plan's price sensor has no price for
    const unpriced = {
      ...SEPTEMBER,
      unchecked: "no_price",
      no_price_entities: ["sensor.time_of_use_price"],
    };

    // When
    const card = mount(aHome({ currency: "EUR", bills: [unpriced] }));
    await ready(card);

    // Then
    expect(notes(card)).toContain(
      fill(LABELS.bills_no_price, {
        bill: dates(SEPTEMBER),
        entities: "sensor.time_of_use_price",
      }),
    );
  });
});

describe("the card's other states", () => {
  it("says where bills are added when there are none", async () => {
    // Given / When
    const card = mount(aHome({ currency: "EUR", bills: [] }));
    await ready(card, "empty");

    // Then
    expect(text(card)).toContain(LABELS.bills_none);
  });

  it("does not claim a period, since a bill carries its own dates", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then - the page's period would read as what the bills were checked over
    expect(card.shadowRoot.querySelector(".period")).toBeNull();
  });

  it("asks once, however often the period changes", async () => {
    // Given
    const hass = aHome();
    const card = mount(hass);
    await ready(card);

    // When - the card is handed the household again, as on every state change
    card.hass = hass;
    card.hass = hass;
    await Promise.resolve();

    // Then - each check reads statistics, so it is not asked for again
    const asked = hass.callWS.mock.calls.filter(
      ([{ type }]) => type === "home_energy_advisor/check_bills",
    );
    expect(asked).toHaveLength(1);
  });

  it("says the checks could not be loaded rather than showing nothing", async () => {
    // Given - an integration that refuses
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
    expect(stateOf(card)).toBe("error");
  });
});
