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
  projected_line: [
    ["2026-04-01", 1580],
    ["2026-09-01", 2083.01],
    ["2026-09-01", 2263.01],
    ["2028-07-19", 4700],
  ],
};

/** The same installation once it has recovered more than it cost. */
const PAID_BACK = {
  ...PROJECTED,
  recovered: 5000,
  outlook: "paid_back",
  payback_day: "2027-11-03",
  projected_line: [],
};

/** And before there is a year of saving to go by. */
const TOO_SOON = {
  ...PROJECTED,
  outlook: "too_soon",
  payback_day: null,
  projection_from: "2026-04-01",
  projected_line: [],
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
const part = (card, selector) => card.shadowRoot.querySelector(selector)?.textContent.trim();
const outlook = (card) => part(card, ".outlook");
const barWidth = (card) => card.shadowRoot.querySelector(".bar > div")?.style.width;
const at = (iso) => new Date(`${iso}T00:00`).getTime();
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
    const card = mount(aHome(PAID_BACK));
    await ready(card);

    // Then - the gain, never a negative amount still to recover
    expect(figure(card, "remaining")).toBe(money(300));
    expect(text(card)).toContain(LABELS.payback_beyond);
    expect(text(card)).not.toContain(LABELS.payback_to_recover);
  });
});

describe("where it stands on paying for itself", () => {
  it("leads with the month it is projected to, as an estimate", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then - 10 March 2025 to 19 July 2028 is 1227 days, 3.4 years
    expect(part(card, ".lead .what")).toBe("Pays for itself around");
    expect(part(card, ".lead .when")).toBe("July 2028");
    expect(part(card, ".lead .after")).toBe("3.4 years after your first purchase");
    expect(text(card)).toContain(LABELS.payback_estimate);
  });

  it("leads with the month it paid for itself", async () => {
    // Given / When
    const card = mount(aHome(PAID_BACK));
    await ready(card);

    // Then - 10 March 2025 to 3 November 2027 is 968 days, 2.7 years, and a
    // day already passed is no estimate
    expect(part(card, ".lead .what")).toBe("Paid for itself in");
    expect(part(card, ".lead .when")).toBe("November 2027");
    expect(part(card, ".lead .after")).toBe("2.7 years after your first purchase");
    expect(text(card)).not.toContain(LABELS.payback_estimate);
  });

  it("shows how much is recovered, as a share and a bar", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then - 1580 of 4700 is 33.6%, never rounded up to more than it is
    expect(part(card, ".share")).toContain("33% recovered");
    expect(part(card, ".share")).toContain("€1,580.00 of €4,700.00");
    expect(Number.parseFloat(barWidth(card))).toBeCloseTo(33.617, 3);
  });

  it("does not claim the whole cost is recovered a little before it is", async () => {
    // Given - 4690 of 4700 is 99.8%
    const card = mount(aHome({ ...PROJECTED, recovered: 4690 }));
    await ready(card);

    // Then
    expect(part(card, ".share")).toContain("99% recovered");
  });

  it("fills the bar and no further once more than the cost is recovered", async () => {
    // Given - 5000 of 4700 is 106.4%
    const card = mount(aHome(PAID_BACK));
    await ready(card);

    // Then
    expect(part(card, ".share")).toContain("106% recovered");
    expect(barWidth(card)).toBe("100%");
  });

  it("leaves the bar empty where the installation has lost money", async () => {
    // Given
    const card = mount(
      aHome({ ...PROJECTED, recovered: -47, outlook: "not_on_course", payback_day: null, projected_line: [] }),
    );
    await ready(card);

    // Then
    expect(part(card, ".lead .when")).toBe("-1%");
    expect(barWidth(card)).toBe("0%");
  });

  it("gives no share where grants covered the whole cost", async () => {
    // Given - nothing spent in the end, so nothing to take a share of
    const card = mount(
      aHome({ ...PAID_BACK, spent: 0, payback_day: null }),
    );
    await ready(card);

    // Then
    expect(card.shadowRoot.querySelector(".lead")).toBeNull();
    expect(figure(card, "remaining")).toBe(money(5000));
  });

  it("leads with the share, and says when a date comes, before a year has gone by", async () => {
    // Given / When
    const card = mount(aHome(TOO_SOON));
    await ready(card);

    // Then
    expect(part(card, ".lead .when")).toBe("33%");
    expect(part(card, ".lead .after")).toBe("recovered so far");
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

  it("carries both lines on, dashed, to where they meet", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then - recovered as the integration projects it, a rebate's step included
    const recovered = seriesOf(card, "recovered_ahead");
    expect(recovered.lineStyle.type).toBe("dashed");
    expect(recovered.data).toEqual([
      [at("2026-04-01"), 1580],
      [at("2026-09-01"), 2083.01],
      [at("2026-09-01"), 2263.01],
      [at("2028-07-19"), 4700],
    ]);
    const spent = seriesOf(card, "spent_ahead");
    expect(spent.lineStyle.type).toBe("dashed");
    expect(spent.data).toEqual([
      [at("2026-04-01"), 4700],
      [at("2028-07-19"), 4700],
    ]);
  });

  it("marks today, and the month the lines meet", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then
    const [foot, head] = seriesOf(card, "today").data;
    expect([foot.value[0], head.value[0]]).toEqual([at("2026-04-01"), at("2026-04-01")]);
    expect(head.label.formatter).toBe("Today");
    const [meeting] = seriesOf(card, "meeting").data;
    expect(meeting.value).toEqual([at("2028-07-19"), 4700]);
    expect(meeting.label.formatter).toBe("Jul 2028");
  });

  it("names today at the foot of its line when the meeting is close by", async () => {
    // Given - three years in, a month to go, where the two names would collide
    const card = mount(
      aHome({
        ...PROJECTED,
        payback_day: "2028-07-19",
        projected_line: [
          ["2028-06-19", 4600],
          ["2028-07-19", 4700],
        ],
      }),
    );
    await ready(card);

    // Then
    const [foot, head] = seriesOf(card, "today").data;
    expect(foot.label.formatter).toBe("Today");
    expect(head.label).toBeUndefined();
    // and the line stops at spent, under the month's name rather than through it
    expect(head.value[1]).toBe(4700);
  });

  it("draws nothing ahead where there is no date", async () => {
    // Given / When
    const card = mount(aHome(TOO_SOON));
    await ready(card);

    // Then
    expect(chartOf(card).data.map((series) => series.id)).toEqual(["spent", "recovered"]);
  });

  it("names a January by its year, and other ticks by month or day", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then - the day first, as this British household writes it
    const { formatter } = chartOf(card).options.xAxis.axisLabel;
    expect(formatter(at("2027-01-01"))).toBe("{year|2027}");
    expect(formatter(at("2027-04-01"))).toBe("Apr");
    expect(formatter(at("2027-04-15"))).toBe("15 Apr");
  });

  it("names each total once on the day the lines turn dashed", async () => {
    // Given - both of a total's lines, and the markers, have a point today
    const card = mount(aHome());
    await ready(card);
    const hover = (seriesId, seriesName, total) => ({
      seriesId,
      seriesName,
      color: "#000",
      value: [at("2026-09-01"), total],
    });

    // When
    const box = chartOf(card).options.tooltip.formatter([
      hover("spent", "Spent", 4700),
      hover("spent_ahead", "Spent", 4700),
      hover("recovered_ahead", "Recovered", 2083.01),
      hover("recovered_ahead", "Recovered", 2263.01),
      hover("today", "Today", 0),
    ]);

    // Then - and a rebate's day gives the total once it is paid
    expect(box.textContent.match(/Spent/g)).toHaveLength(1);
    expect(box.textContent.match(/Recovered/g)).toHaveLength(1);
    expect(box.textContent).toContain("€2,263.01");
    expect(box.textContent).not.toContain("Today");
  });

  it("hides a total's dashed line with it", async () => {
    // Given / When
    const card = mount(aHome());
    await ready(card);

    // Then - and the meeting point goes with recovered
    expect(chartOf(card).options.legend.data.map((entry) => entry.secondaryIds)).toEqual([
      ["spent_ahead"],
      ["recovered_ahead", "meeting"],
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
