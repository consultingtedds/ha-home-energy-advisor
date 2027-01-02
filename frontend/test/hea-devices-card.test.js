/**
 * @vitest-environment happy-dom
 *
 * Every tracked device for the picked period, ordered by what it cost - the
 * "which device costs most" answer, finally sortable (HEA-50).
 *
 * The lifecycle it shares with the totals card is covered by that card's suite;
 * what is tested here is the table: its ordering, its totals row, and the fact
 * that a device name is the household's own text and must be escaped.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULTS as LABELS } from "../hea-labels.js";

const RANGE_COLUMN_LABEL = LABELS.range_column;
import { TAG, register } from "../hea-devices-card.js";
import {
  aDeviceRow,
  aGridOnlyRow,
  aHass,
  anEnergyCollection,
  boundsFor,
  bucketsFor,
  forgoneFor,
  JULY,
  MAY,
  mountCard,
  settled,
  text,
} from "./doubles.js";

/** Three devices whose costs deliberately do not share an order with savings. */
const THREE_DEVICES = [
  aDeviceRow("slow_poll_aircon", "Slow Poll Aircon"),
  aDeviceRow("fine_meter_aircon", "Fine Meter Aircon"),
  aDeviceRow("untracked_energy_devices", "Untracked Energy Devices", true),
];

const THREE_RESPONSE = {
  // energy, actual, at grid price → saved is the difference
  ...bucketsFor("slow_poll_aircon", 38.6, 0.11, 5.78), // saved 5.67
  ...bucketsFor("fine_meter_aircon", 12.0, 3.0, 4.0), // saved 1.00
  ...bucketsFor("untracked_energy_devices", 100, 1.5, 9.5), // saved 8.00
};

/** The window the picker announces as the one to compare against. */
const COMPARE_WINDOW = {
  startCompare: new Date(2026, 2, 20),
  endCompare: new Date(2026, 4, 15),
  compareMode: "previous",
};

/** A date inside that window, so a bucket dated here lands in the earlier one. */
const EARLIER = new Date(2026, 3, 1);

/**
 * The same three devices with an earlier self apiece.
 *
 * The three changes deliberately disagree in sign - -1.20, +2.00, +1.00 - so a
 * total of +1.80 cannot be produced by summing magnitudes, by taking any one
 * row, or by comparing the totals against each other in the wrong order.
 */
const COMPARED_RESPONSE = {
  ...THREE_RESPONSE,
  "sensor.slow_poll_aircon_actual_cost": [
    { start: MAY.getTime(), change: 0.11 },
    { start: EARLIER.getTime(), change: 1.31 },
  ],
  "sensor.fine_meter_aircon_actual_cost": [
    { start: MAY.getTime(), change: 3.0 },
    { start: EARLIER.getTime(), change: 1.0 },
  ],
  "sensor.untracked_energy_devices_actual_cost": [
    { start: MAY.getTime(), change: 1.5 },
    { start: EARLIER.getTime(), change: 0.5 },
  ],
};

const mount = (hass, config) => mountCard(TAG, hass, config);
const ready = (card) => settled(expect, card);

const rows = (card) =>
  [...card.shadowRoot.querySelectorAll("tbody tr")].map((row) =>
    [...row.querySelectorAll("th, td")].map((cell) => cell.textContent.trim()),
  );

const deviceOrder = (card) => rows(card).map(([name]) => name);

/** The rollover on one named device's Paid cell, or null if it has none. */
const revealIn = (card, device) =>
  [...card.shadowRoot.querySelectorAll("tbody tr")]
    .find((row) => row.textContent.includes(device))
    ?.querySelector(".reveal") ?? null;

/** The sentence under the table, or null where it says nothing. */
const disclosureOf = (card) =>
  card.shadowRoot.querySelector(".disclosure")?.textContent.trim() ?? null;

/** The totals row's cells as elements, since some of them carry a verdict. */
const totalCells = (card) => [
  ...card.shadowRoot.querySelectorAll("tfoot th, tfoot td"),
];

beforeEach(() => {
  document.body.replaceChildren();
  // The verdict ramp reads the theme's text colour to decide which ground it
  // is drawing on, so a theme set by one test would change every table after
  // it. Cleared here rather than at the end of the test that sets one: a
  // failing assertion never reaches its own cleanup.
  document.documentElement.style.removeProperty("--primary-text-color");
});

describe("registration", () => {
  it("is registered, and offers itself in the card picker", () => {
    // Given / When / Then
    expect(customElements.get(TAG)).toBeDefined();
    expect(globalThis.customCards).toEqual(
      expect.arrayContaining([expect.objectContaining({ type: TAG })]),
    );
  });

  it("survives the resource being added to a dashboard twice", () => {
    // Given / When / Then
    expect(() => register()).not.toThrow();
  });
});

describe("the line under each row", () => {
  const lineUnder = (cell) => getComputedStyle(cell).borderBottomStyle;

  it("runs under the name as well as the figures, and not under the last row", async () => {
    // Given - the name is a heading cell, which the line used to leave out
    const card = mount(aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE }));

    // When
    await ready(card);

    // Then
    const lines = [...card.shadowRoot.querySelectorAll("tbody tr")].map((row) => [
      ...new Set([...row.children].map(lineUnder)),
    ]);
    expect(lines).toEqual([["solid"], ["solid"], ["none"]]);
  });
});

describe("what each concept wears", () => {
  /** The mark in one column's heading, from the shared vocabulary (HEA-104). */
  const markIn = (card, concept) =>
    card.shadowRoot.querySelector(`thead .swatch.${concept}`);

  it("marks the three cost columns in the colours the charts draw them", async () => {
    // Given - Paid means blue and Saved means green on the over-time chart, and
    // meant nothing at all in this table's headings
    const card = mount(aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE }));

    // When
    await ready(card);

    // Then
    expect(getComputedStyle(markIn(card, "paid")).backgroundColor).toBe("#03a9f4");
    expect(getComputedStyle(markIn(card, "saved")).backgroundColor).toBe("#4caf50");
    expect(getComputedStyle(markIn(card, "would-have-paid")).border).toContain(
      "#212121",
    );
  });

  it("marks nothing that is not a cost concept", async () => {
    // Given - Device, Energy and the unit price are not quantities in this
    // vocabulary, and a mark against them would invent a meaning the reader
    // would then go looking for
    const card = mount(aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE }));

    // When
    await ready(card);

    // Then - three columns marked out of the six this table renders
    expect(card.shadowRoot.querySelectorAll("thead .swatch")).toHaveLength(3);
  });

  it("leaves the rate column's own heading alone", async () => {
    // Given - the one column whose label is a function of the locale, because
    // its unit follows the household's currency. Handed to the vocabulary as a
    // key it must not resolve to a mark rather than throwing
    const card = mount(aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE }));

    // When
    await ready(card);

    // Then - still built, still carrying its unit outside the uppercasing
    const headings = [...card.shadowRoot.querySelectorAll("thead th")];
    const rate = headings.at(-1);
    expect(rate.querySelector(".swatch")).toBeNull();
    expect(rate.querySelector(".unit").textContent).toBe("c/kWh");
  });

  it("keeps the marks out of what a screen reader announces", async () => {
    // Given / When - the heading text is already the whole meaning
    const card = mount(aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE }));
    await ready(card);

    // Then
    for (const mark of card.shadowRoot.querySelectorAll("thead .swatch")) {
      expect(mark.getAttribute("aria-hidden")).toBe("true");
    }
  });
});

describe("a home on the grid alone", () => {
  /**
   * Two devices and the remainder, publishing only what they used and paid: no
   * source but the grid, so nothing compares one source with another (HEA-175,
   * HEA-253).
   */
  const GRID_ONLY = aHass({
    devices: [
      aGridOnlyRow("slow_poll_aircon", "Slow Poll Aircon"),
      aGridOnlyRow("fine_meter_aircon", "Fine Meter Aircon"),
      aGridOnlyRow("untracked_energy_devices", "Untracked Energy Devices", true),
    ],
    wholeHome: aGridOnlyRow("whole_home", "Whole Home"),
    response: THREE_RESPONSE,
  });

  it("has no Would have paid or Saved to show", async () => {
    // Given / When
    const card = mount(GRID_ONLY);
    await ready(card);

    // Then - the one could only repeat Paid and the other could only be nought
    expect([...card.shadowRoot.querySelectorAll("thead th")].map((th) =>
      th.textContent.trim(),
    )).toEqual(["Device", "Energy", "Paid", "Rate c/kWh"]);
    expect(rows(card).find(([name]) => name === "Fine Meter Aircon")).toEqual([
      "Fine Meter Aircon",
      "12 kWh",
      "€3.00",
      "25.0",
    ]);
  });

  it("judges no device against a saving it had no way to make", async () => {
    // Given / When - every device saved nought of what it would have paid,
    // which on the verdict scale is the worst result there is
    const card = mount(GRID_ONLY);
    await ready(card);

    // Then - no colour, no band and no rate in words on any row
    for (const row of card.shadowRoot.querySelectorAll("tbody tr")) {
      const paid = row.querySelectorAll("td")[1];
      expect([paid.style.color, paid.title]).toEqual(["", ""]);
      expect(row.querySelector("th").style.boxShadow).toBe("");
    }
  });
});

describe("how well each device did", () => {
  /** Two devices that cost the same and did very differently (HEA-106). */
  const CONTRASTING = [
    aDeviceRow("coarse_step_aircon", "Coarse Step Aircon"),
    aDeviceRow("cloud_polled_pump", "Cloud Polled Pump"),
  ];
  const CONTRASTING_RESPONSE = {
    // Paid 0.40 of a 10.00 counterfactual: almost all of it avoided.
    ...bucketsFor("coarse_step_aircon", 40, 0.4, 10),
    // Paid 9.50 of a 10.00 counterfactual: almost none of it avoided.
    ...bucketsFor("cloud_polled_pump", 40, 9.5, 10),
  };

  /** One device's cells by column: Energy, Paid, Would have paid, Saved, rate. */
  const cellsOf = (card, name) =>
    [...card.shadowRoot.querySelectorAll("tbody tr")]
      .find((row) => row.querySelector("th").textContent.trim() === name)
      ?.querySelectorAll("td");

  /**
   * The Paid cell, which carries the verdict: it is the figure being judged,
   * and the first one on the row (ADR-0029).
   */
  const paidCell = (card, name) => cellsOf(card, name)?.[1];

  const mountContrasting = () =>
    mount(aHass({ devices: CONTRASTING, response: CONTRASTING_RESPONSE }));

  it("colours the two ends of the scale differently", async () => {
    // Given - both devices would have cost EUR 10 at grid price, and one paid
    // EUR 0.40 of it while the other paid EUR 9.50. The figures say so and the
    // household had to do the division per row to see it
    const card = mountContrasting();

    // When
    await ready(card);

    // Then - what each paid, judged against what the grid would have charged
    const good = paidCell(card, "Coarse Step Aircon").style.color;
    const bad = paidCell(card, "Cloud Polled Pump").style.color;
    expect(good).toMatch(/^hsl/);
    expect(bad).toMatch(/^hsl/);
    expect(good).not.toBe(bad);
  });

  it("states the rate in words as well as in colour", async () => {
    // Given - colour is never the only cue. The two figures it is derived from
    // are on the row already, and this says the division outright
    const card = mountContrasting();

    // When
    await ready(card);

    // Then
    expect(paidCell(card, "Coarse Step Aircon").title).toMatch(/96\s*%/);
    expect(paidCell(card, "Cloud Polled Pump").title).toMatch(/5\s*%/);
  });

  it("bands the row in the same verdict as the figure", async () => {
    // Given - a continuous vertical edge is what a reader scans a list by,
    // where colour on a figure has to be fixated on one row at a time
    const card = mountContrasting();

    // When
    await ready(card);

    // Then - on the name cell, which is the start of the row
    const band = [...card.shadowRoot.querySelectorAll("tbody th")].map(
      (cell) => cell.style.boxShadow,
    );
    expect(band.every((shadow) => shadow.includes("inset"))).toBe(true);
    expect(band[0]).not.toBe(band[1]);
  });

  it("says nothing about a device that never ran", async () => {
    // Given - no counterfactual means no rate. Zero would claim the device did
    // badly, which is a verdict on a device that did not run
    const hass = aHass({
      devices: CONTRASTING,
      response: {
        ...bucketsFor("coarse_step_aircon", 40, 0.4, 10),
        ...bucketsFor("cloud_polled_pump", 0, 0, 0),
      },
    });

    // When
    const card = mount(hass);
    await ready(card);

    // Then
    const quiet = paidCell(card, "Cloud Polled Pump");
    expect(quiet.style.color).toBe("");
    expect(quiet.title).toBe("");
  });

  it("leaves every other figure in the ordinary text colour", async () => {
    // Given - one column carries the verdict. Would have paid is the baseline
    // the verdict is measured against, and Energy and the rate are quantities;
    // colouring them too would make the table a wash of hues with nothing
    // standing out
    const card = mountContrasting();

    // When
    await ready(card);

    // Then - Paid alone, on every row
    for (const name of ["Coarse Step Aircon", "Cloud Polled Pump"]) {
      const tinted = [...cellsOf(card, name)]
        .map((cell, index) => [index, cell.style.color !== ""])
        .filter(([, coloured]) => coloured)
        .map(([index]) => index);
      expect([name, tinted]).toEqual([name, [1]]);
    }
  });

  it("turns the ramp over on a dark theme, so good news stays the loudest", async () => {
    // Given - a household running a dark Home Assistant theme, which sets its
    // text light. The same ramp unturned would put the strongest verdict in
    // the colour with the least contrast against the card. This is where the
    // device palette's yellow was lost, so it is asserted rather than
    // eyeballed - and it is read from the theme rather than from
    // `prefers-color-scheme`, which would answer for the operating system
    document.documentElement.style.setProperty("--primary-text-color", "#e1e1e1");

    // When
    const card = mountContrasting();
    await ready(card);

    // Then - light text on a dark card, and the device that avoided almost
    // everything is the brightest of it
    const lightnessOf = (cell) =>
      Number(/,\s*([\d.]+)%\)$/.exec(cell.style.color)[1]);
    const good = lightnessOf(paidCell(card, "Coarse Step Aircon"));
    const bad = lightnessOf(paidCell(card, "Cloud Polled Pump"));
    expect(good).toBeGreaterThan(bad);
    expect(bad).toBeGreaterThan(50);
  });

  it("gives the household's own line a verdict too", async () => {
    // Given / When - the totals row is the one line always worth reading, and
    // rendered plain it would be the one uncoloured figure in a coloured column
    const card = mountContrasting();
    await ready(card);

    // Then - on the total's Paid, and not on its Would have paid
    expect(totalCells(card).at(2).style.color).toMatch(/^hsl/);
    expect(totalCells(card).at(3).style.color).toBe("");
  });
});

describe("the card header", () => {
  it("names itself when no title is configured", async () => {
    // Given / When - added from the picker, with nothing filled in
    const card = mount(aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE }));
    await ready(card);

    // Then - so a table of figures beside other cards says what it ranks
    expect(card.shadowRoot.querySelector("ha-card").getAttribute("header")).toBe(
      "Cost by device",
    );
  });
});

describe("the table", () => {
  it("lists every device with its energy, costs and saving", async () => {
    // Given
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE });

    // When
    const card = mount(hass);
    await ready(card);

    // Then - the counterfactual and the saving beside what was actually paid,
    // and the unit price that ties the first two together
    expect(rows(card)).toContainEqual([
      "Slow Poll Aircon",
      "38.6 kWh",
      expect.stringMatching(/0[.,]11/),
      expect.stringMatching(/5[.,]78/),
      expect.stringMatching(/5[.,]67/),
      "0.28",
    ]);
  });

  it("orders devices by what they actually cost, dearest first", async () => {
    // Given - the question is "which device costs most"
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE });

    // When
    const card = mount(hass);
    await ready(card);

    // Then - 3.00, 1.50, 0.11
    expect(deviceOrder(card)).toEqual([
      "Fine Meter Aircon",
      "Untracked Energy Devices",
      "Slow Poll Aircon",
    ]);
  });

  it("orders by another figure when one is configured", async () => {
    // Given - "which device saved me most" is the same table, sorted differently
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE });

    // When
    const card = mount(hass, { sort_by: "cost_savings" });
    await ready(card);

    // Then - 8.00, 5.67, 1.00
    expect(deviceOrder(card)).toEqual([
      "Untracked Energy Devices",
      "Slow Poll Aircon",
      "Fine Meter Aircon",
    ]);
  });

  it("rejects a sort nobody can satisfy", () => {
    // Given - a hand-edited dashboard yaml
    const card = document.createElement(TAG);

    // When / Then - the message names the options, since the editor shows it
    expect(() => card.setConfig({ type: `custom:${TAG}`, sort_by: "vibes" })).toThrow(
      /sort_by/,
    );
  });

  it("totals the devices it lists", async () => {
    // Given
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE });

    // When
    const card = mount(hass);
    await ready(card);

    // Then - 0.11 + 3.00 + 1.50 actual, against 5.78 + 4.00 + 9.50 at grid price
    const total = [...card.shadowRoot.querySelectorAll("tfoot th, tfoot td")].map(
      (cell) => cell.textContent.trim(),
    );
    expect(total[2]).toMatch(/4[.,]61/);
    expect(total[3]).toMatch(/19[.,]28/);
    expect(total[4]).toMatch(/14[.,]67/);
  });

  it("shows that there is more table to the right", async () => {
    // Given - too wide for a phone, the table scrolls sideways and said so
    // nowhere, so Saved and Rate did not exist as far as the reader was
    // concerned (HEA-103)
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE });

    // When
    const card = mount(hass);
    await ready(card);

    // Then - edge shadows, drawn by the scroll container itself so a table
    // that fits shows none and one scrolled to its end hides that end's
    const styles = card.shadowRoot.querySelector("style").textContent;
    expect(styles).toMatch(/\.scroll\s*\{[^}]*overflow-x:\s*auto/);
    expect(styles).toContain("radial-gradient");
  });

  it("names the rate's unit in the header, not on every row", async () => {
    // Given
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE });

    // When
    const card = mount(hass);
    await ready(card);

    // Then - the unit is stated once. Repeated on eleven rows it made this the
    // widest column in the table and said nothing new after the first row.
    const headers = [...card.shadowRoot.querySelectorAll("thead th")].map(
      (cell) => cell.textContent.trim(),
    );
    expect(headers.at(-1)).toMatch(/c\/kWh/);
    expect(rows(card)[0][5]).not.toMatch(/kWh|€/);
  });

  it("keeps the unit out of the header's uppercasing", async () => {
    // Given - the header row is uppercased in CSS, which would turn c/kWh into
    // C/KWH and make a unit symbol wrong rather than merely shouty
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE });

    // When
    const card = mount(hass);
    await ready(card);

    // Then - the unit is carried in its own element the stylesheet exempts
    const unit = card.shadowRoot.querySelector("thead .unit");
    expect(unit.textContent).toBe("c/kWh");
    expect(card.constructor.cardStyle).toMatch(/\.unit[^}]*text-transform:\s*none/);
  });

  it("shows what each device actually paid per kWh", async () => {
    // Given - three devices whose unit prices differ by two orders of magnitude
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE });

    // When
    const card = mount(hass);
    await ready(card);

    // Then - the rate is cost over energy, per device. This is the figure that
    // exposed HEA-74: a device priced far under the tariff on a night when
    // every kWh came off the grid is visible here and nowhere else.
    const rates = Object.fromEntries(
      rows(card).map((row) => [row[0], row[5]]),
    );
    expect(rates["Fine Meter Aircon"]).toBe("25.0"); // 3.00 / 12.0 = 25c
    expect(rates["Slow Poll Aircon"]).toBe("0.28"); // 0.11 / 38.6 = 0.28c
    expect(rates["Untracked Energy Devices"]).toBe("1.5"); // 1.50 / 100 = 1.5c
  });

  it("totals the rate as the period's blended price, not a sum of rates", async () => {
    // Given - the same three devices
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE });

    // When
    const card = mount(hass);
    await ready(card);

    // Then - 4.61 over 150.6 kWh is 3.06 c/kWh. Adding the three rates would
    // give 26.78, which is not a price anything was bought at: a rate is a
    // ratio, and ratios do not sum.
    const total = [
      ...card.shadowRoot.querySelectorAll("tfoot th, tfoot td"),
    ].map((cell) => cell.textContent.trim());
    expect(total[5]).toBe("3.06");
    expect(total[5]).not.toBe("26.78");
  });

  it("shows no rate for a device that used no energy", async () => {
    // Given - a device that reported nothing over the period
    const hass = aHass({
      devices: [aDeviceRow("slow_poll_aircon", "Slow Poll Aircon")],
      response: bucketsFor("slow_poll_aircon", 0, 0, 0),
    });

    // When
    const card = mount(hass);
    await ready(card);

    // Then - a dash, not a zero. Dividing by no energy yields no price, and
    // "free" is a different claim from "we cannot say"
    expect(rows(card)[0][5]).toBe("-");
  });

  it("marks a device whose saving is really a loss", async () => {
    // Given - battery arbitrage cost more than the grid would have (HEA-39)
    const hass = aHass({
      devices: [aDeviceRow("slow_poll_aircon", "Slow Poll Aircon")],
      response: bucketsFor("slow_poll_aircon", 10, 5, 3),
    });

    // When
    const card = mount(hass);
    await ready(card);

    // Then
    const saving = card.shadowRoot.querySelector("tbody tr .loss");
    expect(saving.textContent).toMatch(/-/);
  });

  it("shows a saving that rounds to nothing as nothing", async () => {
    // Given - paid a third of a cent more than the grid would have charged, as
    // the reference dashboard's Untracked row did on 2026-10-17 (HEA-230)
    const hass = aHass({
      devices: [aDeviceRow("slow_poll_aircon", "Slow Poll Aircon")],
      response: bucketsFor("slow_poll_aircon", 10, 3.003, 3),
    });

    // When
    const card = mount(hass);
    await ready(card);

    // Then - no minus sign and no red on a figure that reads as zero
    expect(card.shadowRoot.querySelector("tbody tr .loss")).toBeNull();
    expect(rows(card)[0]).toContain("€0.00");
  });

  it("escapes a device name, which is the household's own text", async () => {
    // Given - a device a user named awkwardly
    const hass = aHass({
      devices: [aDeviceRow("slow_poll_aircon", "<img src=x onerror=alert(1)>")],
      response: bucketsFor("slow_poll_aircon", 1, 1, 1),
    });

    // When
    const card = mount(hass);
    await ready(card);

    // Then - shown as text, never parsed as markup
    expect(card.shadowRoot.querySelector("tbody img")).toBe(null);
    expect(text(card)).toContain("<img src=x onerror=alert(1)>");
  });

  it("counts only the devices a filter names", async () => {
    // Given
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE });

    // When
    const card = mount(hass, { devices: ["fine_meter_aircon"] });
    await ready(card);

    // Then
    expect(deviceOrder(card)).toEqual(["Fine Meter Aircon"]);
  });

  /**
   * A household with per-device ranges on, as the integration really publishes.
   *
   * **The Untracked row carries no bounds, and must not be given any here.** It
   * never has them - `sensor.py` creates no such sensors for it - and a fixture
   * that invents them is written from the same belief as the code rather than
   * from the product. That one line is why the Range column could never render
   * and why nothing noticed for seven weeks (HEA-194).
   */
  const BOUNDED = aHass({
    devices: THREE_DEVICES,
    response: {
      ...THREE_RESPONSE,
      ...boundsFor("slow_poll_aircon", 0.02, 0.4),
      ...boundsFor("fine_meter_aircon", 2.8, 3.1),
    },
  });

  it("keeps the range off the table when the rollover is chosen", async () => {
    // Given / When - every device bounded, and the rollover asked for, which is
    // also what a phone gets by default (HEA-224). A column puts an uncertainty
    // band at the same weight as the figure it qualifies (HEA-198)
    const card = mount(BOUNDED, { range: "rollover" });
    await ready(card);

    // Then - no column of its own
    const headings = [...card.shadowRoot.querySelectorAll("thead th")].map((cell) =>
      cell.textContent.trim(),
    );
    expect(headings.some((heading) => heading.includes("min"))).toBe(false);

    // ...and the range is on Paid instead, reachable rather than gone
    const reveal = revealIn(card, "Slow Poll Aircon");
    expect(reveal).not.toBeNull();
    expect(reveal.textContent).toMatch(/0[.,]02.+0[.,]40/);
  });

  it("offers the range to a reader who cannot hover", async () => {
    // Given / When - a phone, or a keyboard. A hover-only disclosure is simply
    // absent on a touch screen, which is where a dashboard is most read
    const card = mount(BOUNDED, { range: "rollover" });
    await ready(card);

    // Then - it takes focus, which is what a tap gives it and what a keyboard
    // reaches, and it carries the whole reading for a screen reader without any
    // interaction at all
    const reveal = revealIn(card, "Slow Poll Aircon");
    expect(reveal.getAttribute("tabindex")).toBe("0");
    expect(reveal.getAttribute("aria-label")).toMatch(/0[.,]02.+0[.,]40/);
  });

  it("does not offer a rollover on a row that can have no range", async () => {
    // Given / When - the Untracked remainder, which never carries bounds: it is
    // derived per interval from meters that reported, so it has no span to be
    // uncertain about
    const card = mount(BOUNDED);
    await ready(card);

    // Then - nothing to roll over, and nothing claiming otherwise
    const untracked = [...card.shadowRoot.querySelectorAll("tbody tr")].find((row) =>
      row.textContent.includes("Untracked"),
    );
    expect(untracked).toBeDefined();
    expect(untracked.querySelector(".reveal")).toBeNull();
  });

  it("shows the range once, never both ways at once", async () => {
    // Given / When - the column asked for explicitly
    const card = mount(BOUNDED, { range: "column" });
    await ready(card);

    // Then - no rollover duplicating the column beside it
    expect(card.shadowRoot.querySelector("tbody .reveal")).toBeNull();
  });

  it("shows what each device's cost could honestly have been", async () => {
    // Given - a household that opted into per-device ranges. A counter reporting
    // every 30-90 minutes used that energy somewhere inside the span and nothing
    // says where, so the cost is knowable only to a range (ADR-0016).
    const card = mount(BOUNDED, { range: "column" });
    await ready(card);

    // Then - money, never a percentage: 0.02 to 0.40 on a cost of 0.11 is
    // +345 %, a number that says only that division happened (HEA-75)
    const ranges = Object.fromEntries(rows(card).map((row) => [row[0], row[3]]));
    expect(ranges["Slow Poll Aircon"]).toMatch(/0[.,]02.+0[.,]40/);
    expect(ranges["Fine Meter Aircon"]).toMatch(/2[.,]80.+3[.,]10/);
  });

  it("still shows the column when a row that can have no range has none", async () => {
    // Given / When - the real shape, and the one the old fixture hid: every
    // device bounded, the Untracked remainder not, because it never is
    const card = mount(BOUNDED, { range: "column" });
    await ready(card);

    // Then - the column is there at all, which it was not for seven weeks
    const headings = [...card.shadowRoot.querySelectorAll("thead th")].map((cell) =>
      cell.textContent.trim(),
    );
    expect(headings.join("|")).toContain(RANGE_COLUMN_LABEL);

    // ...and that row shows a dash rather than a range of zero width, which
    // would claim an exactness about a figure that simply has no span
    const ranges = Object.fromEntries(rows(card).map((row) => [row[0], row[3]]));
    expect(ranges["Untracked Energy Devices"]).toBe("-");
  });

  it("counts a row with no range into the total's range at its cost", async () => {
    // Given / When - Untracked has no span to be uncertain about, so its bounds
    // are its cost. Left out, the household's range would come to less than what
    // they paid - and on a house where Untracked is half the energy, by half
    const card = mount(BOUNDED, { range: "column" });
    await ready(card);

    // Then - the total's range brackets the total paid rather than falling
    // below it. Paid 0.11 + 3.00 + 1.50 = 4.61; the range is 0.02 + 2.80 + 1.50
    // to 0.40 + 3.10 + 1.50
    const total = totalCells(card).map((cell) => cell.textContent.trim());
    expect(total[3]).toMatch(/4[.,]32.+5[.,]00/);
  });

  it("drops the range column rather than half-filling it", async () => {
    // Given - one device bounded and two not, which is what a household sees
    // mid-rollout or with the per-device option off for some period of the range
    const hass = aHass({
      devices: THREE_DEVICES,
      response: { ...THREE_RESPONSE, ...boundsFor("slow_poll_aircon", 0.02, 0.4) },
    });

    // When
    const card = mount(hass);
    await ready(card);

    // Then - no column of dashes, and no invitation to compare a bounded device
    // with an unbounded one
    const headers = [...card.shadowRoot.querySelectorAll("thead th")].map((cell) =>
      cell.textContent.trim(),
    );
    expect(headers).not.toContain(RANGE_COLUMN_LABEL);
  });

  it("adds a change column only when a comparison is asked for", async () => {
    // Given - comparison is off by default, which is the normal case
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE });

    // When
    const card = mount(hass);
    await ready(card);

    // Then - the table is exactly as it was
    const headers = [...card.shadowRoot.querySelectorAll("thead th")].map((cell) =>
      cell.textContent.trim(),
    );
    expect(headers).not.toContain(LABELS.change);
  });

  it("shows each device's change against the earlier period", async () => {
    // Given - the picker comparing against an earlier window. One bucket lands
    // in each, so the data layer separates them by which period it asked for
    const collection = anEnergyCollection();
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE, collection });
    const card = mount(hass);
    await ready(card);

    const may = new Date(2026, 4, 20);
    const april = new Date(2026, 3, 1);
    hass.callWS = vi.fn().mockResolvedValue({
      ...bucketsFor("slow_poll_aircon", 38.6, 0.11, 5.78, may),
      ...bucketsFor("fine_meter_aircon", 12.0, 3.0, 4.0, may),
      ...bucketsFor("untracked_energy_devices", 100, 1.5, 9.5, may),
      "sensor.slow_poll_aircon_actual_cost": [
        { start: may.getTime(), change: 0.11 },
        { start: april.getTime(), change: 1.31 },
      ],
    });

    // When
    collection.announce(may, new Date(2026, 6, 15), {
      startCompare: new Date(2026, 2, 20),
      endCompare: new Date(2026, 4, 15),
      compareMode: "previous",
    });

    // Then - the aircon cost EUR 1.20 less than it did before, signed so the
    // direction needs no working out
    await vi.waitFor(() => {
      const headers = [...card.shadowRoot.querySelectorAll("thead th")].map((cell) =>
        cell.textContent.trim(),
      );
      expect(headers).toContain(LABELS.change);
    });
    const byName = Object.fromEntries(rows(card).map((row) => [row[0], row]));
    expect(byName["Slow Poll Aircon"].join(" ")).toMatch(/[-−]\D*1[.,]20/);
  });

  it("colours a device's change by whether it is good news", async () => {
    // Given - the Change column derives from Paid, where down is good. The
    // column carries no `field`, so the table's existing loss rule - which
    // tests one - could never have reached it (HEA-99).
    const collection = anEnergyCollection();
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE, collection });
    const card = mount(hass);
    await ready(card);

    const may = new Date(2026, 4, 20);
    const april = new Date(2026, 3, 1);
    hass.callWS = vi.fn().mockResolvedValue({
      ...bucketsFor("slow_poll_aircon", 38.6, 0.11, 5.78, may),
      ...bucketsFor("fine_meter_aircon", 12.0, 3.0, 4.0, may),
      ...bucketsFor("untracked_energy_devices", 100, 1.5, 9.5, may),
      // The aircon spent less than before; the pump spent more.
      "sensor.slow_poll_aircon_actual_cost": [
        { start: may.getTime(), change: 0.11 },
        { start: april.getTime(), change: 1.31 },
      ],
      "sensor.fine_meter_aircon_actual_cost": [
        { start: may.getTime(), change: 3.0 },
        { start: april.getTime(), change: 1.0 },
      ],
    });

    // When
    collection.announce(may, new Date(2026, 6, 15), {
      startCompare: new Date(2026, 2, 20),
      endCompare: new Date(2026, 4, 15),
      compareMode: "previous",
    });
    // Waiting on the Change column itself, not on the first green cell
    // anywhere: an absolute saving is green too now (HEA-102), so "something
    // is green" stopped meaning "the comparison has arrived" and this raced
    // ahead to assert against a table that had no Change column yet.
    await vi.waitFor(() => {
      const headers = [...card.shadowRoot.querySelectorAll("thead th")].map((cell) =>
        cell.textContent.trim(),
      );
      expect(headers).toContain(LABELS.change);
    });

    // Then - the two rows disagree, in one column, on the same day
    const toneOf = (name) => {
      const headers = [...card.shadowRoot.querySelectorAll("thead th")].map((cell) =>
        cell.textContent.trim(),
      );
      // Named rather than "the first cell carrying a verdict", for the same
      // reason. The leading device name is a `th`, so the `td` list is one short.
      const column = headers.indexOf(LABELS.change) - 1;
      const row = [...card.shadowRoot.querySelectorAll("tbody tr")].find((tr) =>
        tr.textContent.includes(name),
      );
      return [...row.querySelectorAll("td")][column].className;
    };
    expect(toneOf("Slow Poll Aircon")).toContain("gain");
    expect(toneOf("Fine Meter Aircon")).toContain("loss");
  });

  it("totals the change column instead of leaving it blank", async () => {
    // Given - the picker comparing against an earlier window, every device
    // carrying an earlier self
    const collection = anEnergyCollection();
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE, collection });
    const card = mount(hass);
    await ready(card);

    hass.callWS = vi.fn().mockResolvedValue(COMPARED_RESPONSE);

    // When
    collection.announce(MAY, JULY, COMPARE_WINDOW);

    // Then - 4.61 paid now against 2.81 then, so +1.80, which is exactly the
    // sum of the column above it. The totals card eight centimetres away has
    // always shown this figure; the table said "-", so one of the two was
    // wrong about whether a total change means anything (HEA-99)
    await vi.waitFor(() => {
      const headers = [...card.shadowRoot.querySelectorAll("thead th")].map((cell) =>
        cell.textContent.trim(),
      );
      expect(headers).toContain(LABELS.change);
    });
    expect(totalCells(card)[3].textContent.trim()).toMatch(/\+\D*1[.,]80/);
  });

  it("colours the total change by whether it is good news", async () => {
    // Given - the same three devices, whose changes sum to more spent
    const collection = anEnergyCollection();
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE, collection });
    const card = mount(hass);
    await ready(card);

    hass.callWS = vi.fn().mockResolvedValue(COMPARED_RESPONSE);

    // When
    collection.announce(MAY, JULY, COMPARE_WINDOW);

    // Then - the totals row reads like the column above it rather than being
    // the one uncoloured figure in it. Spending more is bad news, whatever the
    // individual rows did
    await vi.waitFor(() =>
      expect(card.shadowRoot.querySelector("tfoot td.loss")).not.toBeNull(),
    );
    expect(totalCells(card)[3].className).toContain("loss");
  });

  it("colours a real saving as good news, row and total alike", async () => {
    // Given - the table marked a negative saving red and said nothing about a
    // positive one, so the absence of red meant either "fine" or "no rule
    // here" (HEA-102). THREE_RESPONSE saves on every device
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE });

    // When
    const card = mount(hass);
    await ready(card);

    // Then - 5.67 + 1.00 + 8.00 saved, green on the rows and on the total.
    // The device name is a `th`, so Saved is the fourth `td` of five
    const saved = [...card.shadowRoot.querySelectorAll("tbody tr")].map(
      (row) => [...row.querySelectorAll("td")][3],
    );
    expect(saved.every((cell) => cell.classList.contains("gain"))).toBe(true);
    expect(totalCells(card)[4].className).toContain("gain");
  });

  it("leaves the energy and the money uncoloured", async () => {
    // Given - only the saving has an honest direction. Using energy is neither
    // good nor bad, and spending is the bill rather than bad news
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE });

    // When
    const card = mount(hass);
    await ready(card);

    // Then - energy, paid and would-have-paid carry no gain or loss tone;
    // Would have paid is muted, which is not a tone but a reading of it as
    // context (ADR-0029)
    const [firstRow] = [...card.shadowRoot.querySelectorAll("tbody tr")];
    const cells = [...firstRow.querySelectorAll("td")];
    expect([0, 1, 2].map((index) => cells[index].className)).toEqual(["", "", "muted"]);
  });

  it("colours a total saving below zero as the loss it is", async () => {
    // Given - a period the battery lost money on, so every device paid more
    // than the grid alone would have cost (HEA-39). The rule already reached
    // each row; the totals row was rendered with no class at all
    const hass = aHass({
      devices: THREE_DEVICES,
      response: {
        ...bucketsFor("slow_poll_aircon", 38.6, 5.78, 0.11),
        ...bucketsFor("fine_meter_aircon", 12.0, 4.0, 3.0),
        ...bucketsFor("untracked_energy_devices", 100, 9.5, 1.5),
      },
    });

    // When
    const card = mount(hass);
    await ready(card);

    // Then - 19.28 paid against 4.61 at grid price is a saving of -14.67, and
    // a negative saving must never read as a gain
    const saved = totalCells(card)[4];
    expect(saved.textContent.trim()).toMatch(/[-−]\D*14[.,]67/);
    expect(saved.className).toContain("loss");
  });

  it("reports a device with nothing in the earlier window as all increase", async () => {
    // Given - the comparison window holds no buckets at all for these devices,
    // because every bucket in the response is dated inside the current period
    const collection = anEnergyCollection();
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE, collection });
    const card = mount(hass);
    await ready(card);

    const may = new Date(2026, 4, 20);
    hass.callWS = vi.fn().mockResolvedValue(THREE_RESPONSE);

    // When
    collection.announce(may, new Date(2026, 6, 15), {
      startCompare: new Date(2026, 2, 20),
      endCompare: new Date(2026, 4, 15),
      compareMode: "previous",
    });

    // Then - the whole of this period's figure, as an increase against zero.
    //
    // Statistics cannot tell "the device did not run" from "the device was not
    // tracked yet", and the first is far the commoner - a seasonal heater, an
    // aircon in a cool month. Reporting the increase is right for that case and
    // overstates only for a device genuinely added since, which the household
    // is in a position to know
    await vi.waitFor(() => {
      const headers = [...card.shadowRoot.querySelectorAll("thead th")].map((cell) =>
        cell.textContent.trim(),
      );
      expect(headers).toContain(LABELS.change);
    });
    const byName = Object.fromEntries(rows(card).map((row) => [row[0], row]));
    expect(byName["Slow Poll Aircon"].join(" ")).toMatch(/\+\D*0[.,]11/);
  });

  it("names the range column for the figure it brackets", async () => {
    // Given - a household with every device bounded, who asked for the column
    const hass = aHass({
      devices: THREE_DEVICES,
      response: {
        ...THREE_RESPONSE,
        ...boundsFor("slow_poll_aircon", 0.02, 0.4),
        ...boundsFor("fine_meter_aircon", 0.1, 0.9),
        ...boundsFor("untracked_energy_devices", 0.3, 1.1),
      },
    });

    // When
    const card = mount(hass, { range: "column" });
    await ready(card);

    // Then - the header says which of the three figures it is a range of. The
    // bounds bracket what was paid and nothing else, and a column headed simply
    // "Range" sitting between Paid and Would have paid could be read as either
    // (HEA-88)
    const headers = [...card.shadowRoot.querySelectorAll("thead th")].map((cell) =>
      cell.textContent.trim(),
    );
    expect(headers).toContain(RANGE_COLUMN_LABEL);
    expect(RANGE_COLUMN_LABEL).toContain(LABELS.paid);
    expect(headers).not.toContain("Range");
  });

  it("still states the household's range when no device carries one", async () => {
    // Given - per-device ranges are opt-in, but the whole-home range never is:
    // every install is honest by default (ADR-0016)
    const hass = aHass({
      devices: THREE_DEVICES,
      response: { ...THREE_RESPONSE, ...boundsFor("whole_home", 4.2, 5.9) },
    });

    // When
    const card = mount(hass);
    await ready(card);

    // Then - the disclosure survives the column being dropped, so a household is
    // never told nothing, and it says which figure it qualifies rather than
    // leaving "these figures" to cover all three (HEA-88)
    expect(text(card)).toMatch(/4[.,]20.+5[.,]90/);
    expect(text(card)).toMatch(/not a typical error/);
    expect(text(card)).toMatch(/What you paid could honestly sit between/);
    expect(text(card)).not.toMatch(/These figures could/);
  });

  /**
   * Every device bounded. Summing each delta's worst case assumes every device's
   * energy landed in its own dearest slice at once - an outer bound, not a
   * confidence interval, which must never read as "the error is 28 %"
   * (ADR-0016 decision 4).
   */
  const EVERY_DEVICE_BOUNDED = aHass({
    devices: THREE_DEVICES,
    response: {
      ...THREE_RESPONSE,
      ...boundsFor("slow_poll_aircon", 0.02, 0.4),
      ...boundsFor("fine_meter_aircon", 2.8, 3.1),
      ...boundsFor("untracked_energy_devices", 1.5, 1.5),
    },
  });

  it("says where the range is, and what it is, under a rollover", async () => {
    // Given / When - the range as a rollover on Paid. The note was written for
    // the column and named it, under a table with no such column, so nothing
    // said the figures could be hovered at all (HEA-214)
    const card = mount(EVERY_DEVICE_BOUNDED, { range: "rollover" });
    await ready(card);

    // Then - where to find it, and that it is an outer bound, not an error bar
    expect(disclosureOf(card)).toBe(
      "Hover over or tap a figure in Paid to see the range it could honestly " +
        "have been. That range is the widest these readings allow, not a typical " +
        "error: a meter that reports every 30-90 minutes leaves the exact moment " +
        "of use unknown.",
    );
  });

  it("explains the range column by name when it is asked for", async () => {
    // Given / When - the column, opted into
    const card = mount(EVERY_DEVICE_BOUNDED, { range: "column" });
    await ready(card);

    // Then - named for the column beside it, so the two are read together
    expect(disclosureOf(card)).toBe(
      "Paid (min-max) is the widest range these readings allow, not a typical " +
        "error: a meter that reports every 30-90 minutes leaves the exact moment " +
        "of use unknown.",
    );
  });

  it("says nothing about ranges on an integration too old to publish any", async () => {
    // Given - a dashboard resource can outrun the integration
    const hass = aHass({
      devices: THREE_DEVICES,
      response: THREE_RESPONSE,
      wholeHome: null,
    });

    // When
    const card = mount(hass);
    await ready(card);

    // Then - silence beats a range of zero, which would claim exactness
    expect(text(card)).not.toMatch(/typical error/);
  });

  /**
   * A circuit of 38.6 kWh: one metered device on it, and the rest its own.
   *
   * The integration publishes the circuit at what it used *itself*, so the
   * seeded figures are the aircon's 12.0 and the circuit's own 38.6. The clamp
   * on the breaker reads the two together, which is the figure the table has to
   * show at the top of the group.
   */
  const aCircuit = () =>
    aHass({
      devices: [
        aDeviceRow("slow_poll_aircon", "Slow Poll Aircon"),
        {
          ...aDeviceRow("fine_meter_aircon", "Fine Meter Aircon"),
          upstream: "slow_poll_aircon",
        },
      ],
      response: THREE_RESPONSE,
    });

  it("puts the circuit above the rows inside it, at what its own meter reads", async () => {
    // Given / When - ranked by cost, which would otherwise scatter the children
    // through the house and leave an indent pointing at the wrong row (HEA-153)
    const card = mount(aCircuit());
    await ready(card);

    // Then - the circuit, then what is inside it: the metered device and the
    // part of the circuit nothing else accounts for
    expect(deviceOrder(card)).toEqual([
      "Slow Poll Aircon",
      "Fine Meter Aircon",
      "Slow Poll Aircon Untracked",
    ]);

    // ...with only the two inner rows indented, and the circuit marked as the
    // subtotal it is rather than as another device competing with its children
    const inside = [...card.shadowRoot.querySelectorAll("tbody th.inside")];
    expect(inside.map((cell) => cell.textContent.trim())).toEqual([
      "Fine Meter Aircon",
      "Slow Poll Aircon Untracked",
    ]);
    expect(card.shadowRoot.querySelectorAll("tbody tr.subtotal")).toHaveLength(1);
  });

  it("keeps the coloured edge on the rows inside a circuit", async () => {
    // Given / When - the indent and the edge are both styles on the name cell,
    // and written as two `style` attributes the browser kept the indent and
    // dropped the edge, so every nested row lost its verdict (HEA-218's indent)
    const card = mount(aCircuit());
    await ready(card);

    // Then - every row keeps its edge, and the nested ones their depth as well
    const names = [...card.shadowRoot.querySelectorAll("tbody th")].map((cell) => [
      cell.textContent.trim(),
      cell.style.boxShadow.includes("inset"),
      cell.style.getPropertyValue("--depth"),
    ]);
    expect(names).toEqual([
      ["Slow Poll Aircon", true, ""],
      ["Fine Meter Aircon", true, "1"],
      ["Slow Poll Aircon Untracked", true, "1"],
    ]);
  });

  it("shows the circuit carrying its children's energy as well as its own", async () => {
    // Given / When
    const card = mount(aCircuit());
    await ready(card);

    // Then - 38.6 of its own plus the aircon's 12.0. That figure exists nowhere
    // as a sensor; it is the roll-up a clamp would show, added up here
    const [circuit, , residual] = rows(card);
    expect(circuit[1]).toMatch(/50[.,]6/);
    expect(residual[1]).toMatch(/38[.,]6/);
  });

  it("totals the leaves, so a circuit's energy is not counted twice", async () => {
    // Given / When - the one error ADR-0002 will not trade for anything. The
    // visible rows add to 101.2; the household used 50.6
    const card = mount(aCircuit());
    await ready(card);

    // Then - the totals line is the household, not the sum of what is drawn
    expect(totalCells(card)[1].textContent).toMatch(/50[.,]6/);
  });

  it("shows a circuit inside a circuit, each level indented further", async () => {
    // Given - the fine meter sits on the slow poll aircon's circuit, and a pump
    // sits on the fine meter's (HEA-218)
    const card = mount(
      aHass({
        devices: [
          aDeviceRow("slow_poll_aircon", "Slow Poll Aircon"),
          {
            ...aDeviceRow("fine_meter_aircon", "Fine Meter Aircon"),
            upstream: "slow_poll_aircon",
          },
          {
            ...aDeviceRow("cloud_polled_pump", "Cloud Polled Pump"),
            upstream: "fine_meter_aircon",
          },
        ],
        response: {
          ...THREE_RESPONSE,
          ...bucketsFor("cloud_polled_pump", 5.0, 1.0, 1.5),
        },
      }),
    );

    // When
    await ready(card);

    // Then - the pump is listed, under its own circuit, and each row says how
    // deep it sits so the indent can follow it. Within each circuit the rows
    // still rank by cost: the fine meter's own share cost 3.00, the pump 1.00
    const depths = [...card.shadowRoot.querySelectorAll("tbody th")].map((cell) => [
      cell.textContent.trim(),
      cell.style.getPropertyValue("--depth"),
    ]);
    expect(depths).toEqual([
      ["Slow Poll Aircon", ""],
      ["Fine Meter Aircon", "1"],
      ["Fine Meter Aircon Untracked", "2"],
      ["Cloud Polled Pump", "2"],
      ["Slow Poll Aircon Untracked", "1"],
    ]);
    // and the outer circuit carries all three: 38.6 + 12.0 + 5.0
    expect(rows(card)[0][1]).toMatch(/55[.,]6/);
  });

  it("leaves the table exactly as it was when no hierarchy is declared", async () => {
    // Given / When - every household today, and the case that must not move
    const card = mount(aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE }));
    await ready(card);

    // Then - nothing indented, no subtotal, and no row the household did not name
    expect(deviceOrder(card).join("|")).not.toContain("Untracked Untracked");
    expect(card.shadowRoot.querySelectorAll("tbody th.inside")).toHaveLength(0);
    expect(card.shadowRoot.querySelectorAll("tbody tr.subtotal")).toHaveLength(0);
  });

  it("grows its card size with the number of devices it shows", async () => {
    // Given - masonry lays out from this estimate, and a 15-device table is
    // nothing like the height of a one-device one
    const hass = aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE });

    // When
    const card = mount(hass);
    await ready(card);

    // Then
    expect(card.getCardSize()).toBeGreaterThan(3);
  });
});

describe("the battery's own losses", () => {
  /**
   * Battery Losses as the integration publishes it: energy, what it cost, and
   * what its sunshine could have earned - no Would have paid, because a loss
   * has no counterfactual of its own. Its energy was bought and is gone, so
   * what it would have cost is what it cost (HEA-174).
   */
  const LOSSES = aDeviceRow("battery_losses", "Battery Losses", false, {
    energy_used: "sensor.battery_losses_energy_used",
    actual_cost: "sensor.battery_losses_actual_cost",
    forgone_export: "sensor.battery_losses_forgone_export",
  });
  const WITH_LOSSES = aHass({
    devices: [...THREE_DEVICES, LOSSES],
    response: { ...THREE_RESPONSE, ...bucketsFor("battery_losses", 0.4, 0.05, 0) },
  });

  it("leaves Would have paid and Saved blank on its row", async () => {
    // Given / When
    const card = mount(WITH_LOSSES);
    await ready(card);

    // Then - a dash, the mark for a figure that does not exist. Zero would read
    // as a loss that could have cost nothing, and its Saved as money lost
    const losses = rows(card).find(([name]) => name === "Battery Losses");
    expect(losses.slice(0, 5)).toEqual(["Battery Losses", "0.4 kWh", "€0.05", "-", "-"]);
  });

  it("still adds up in the total, at what the loss cost", async () => {
    // Given / When
    const card = mount(WITH_LOSSES);
    await ready(card);

    // Then - Would have paid includes the loss at its own cost, so the total
    // saving is the devices' and nothing taken off for the loss: 5.67 + 1.00 +
    // 8.00. Leaving it out would make the total's Saved €0.05 too low
    const total = totalCells(card).map((cell) => cell.textContent.trim());
    expect(total.slice(2, 5)).toEqual(["€4.66", "€19.33", "€14.67"]);
  });
});

describe("what the household's own generation gave up", () => {
  /**
   * A solar household who export, so using a unit at home costs them the export
   * they did not earn (ADR-0026). Only the two tracked devices here; the Untracked
   * remainder has its own forgone-export sensor too, and is given one below where
   * a test turns on it.
   */
  const FORGOING = aHass({
    devices: THREE_DEVICES,
    response: {
      ...THREE_RESPONSE,
      ...forgoneFor("slow_poll_aircon", 0.25),
      ...forgoneFor("fine_meter_aircon", 1.5),
    },
  });

  const headingsOf = (card) =>
    [...card.shadowRoot.querySelectorAll("thead th")].map((cell) =>
      cell.textContent.trim(),
    );

  const paidCellOf = (card, name) => {
    const row = [...card.shadowRoot.querySelectorAll("tbody tr")].find((candidate) =>
      candidate.textContent.includes(name),
    );
    return row.querySelectorAll("td")[1].textContent.trim();
  };

  it("keeps Paid as the headline for a household who export", async () => {
    // Given / When - a household who export, with the card left alone
    const card = mount(FORGOING);
    await ready(card);

    // Then - the money that left the bank account, under its own name, and the
    // export not earned beside it rather than inside it (ADR-0029)
    expect(headingsOf(card)).toContain(LABELS.paid);
    expect(paidCellOf(card, "Slow Poll Aircon")).toBe("€0.11");
    expect(headingsOf(card)).toContain("Could have earned");
  });

  it("ignores a stored setting that used to fold it into the cost", async () => {
    // Given / When - cards saved while the table could merge the two, either way
    for (const forgone of ["include", "exclude"]) {
      const card = mount(FORGOING, { forgone });
      await ready(card);

      // Then - the same table either way: no configuration changes what a
      // column means
      expect([forgone, headingsOf(card)]).toEqual([
        forgone,
        ["Device", "Energy", "Paid", "Would have paid", "Saved", "Could have earned", "Rate c/kWh"],
      ]);
      expect(paidCellOf(card, "Slow Poll Aircon")).toBe("€0.11");
    }
  });

  it("leaves a household who forgo nothing entirely alone", async () => {
    // Given / When - no panels, or panels and no export arrangement. Both
    // forgo nothing, and a column of zeros would read as a fault.
    const card = mount(aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE }));
    await ready(card);

    // Then - the table they had before this existed
    expect(headingsOf(card)).not.toContain("Could have earned");
    expect(paidCellOf(card, "Slow Poll Aircon")).toBe("€0.11");
  });

  /**
   * Both the range and something forgone, as a solar household who export sees
   * it with per-device ranges on. The Untracked remainder forgoes too - it has
   * its own sensor for it - but carries no bounds.
   */
  const FORGOING_AND_BOUNDED = aHass({
    devices: THREE_DEVICES,
    response: {
      ...THREE_RESPONSE,
      ...boundsFor("slow_poll_aircon", 0.02, 0.4),
      ...boundsFor("fine_meter_aircon", 2.8, 3.1),
      ...forgoneFor("slow_poll_aircon", 0.25),
      ...forgoneFor("fine_meter_aircon", 1.5),
      ...forgoneFor("untracked_energy_devices", 0.4),
    },
  });

  /** The text shown on hover, without the figure it sits under. */
  const revealedIn = (card, device) =>
    revealIn(card, device).querySelector(".revealed").textContent;

  it("ranges Paid alone, even on a row that forwent something", async () => {
    // Given / When - a device that paid 3.00, could honestly have paid anywhere
    // from 2.80 to 3.10, and forwent 1.50 of export, with the range on Paid
    const card = mount(FORGOING_AND_BOUNDED, { range: "rollover" });
    await ready(card);

    // Then - the rollover qualifies the figure it sits on and nothing else
    expect(paidCellOf(card, "Fine Meter Aircon")).toMatch(/^€3\.00/);
    expect(revealedIn(card, "Fine Meter Aircon")).toBe("€2.80 - €3.10");
    expect(revealIn(card, "Fine Meter Aircon").getAttribute("aria-label")).toBe(
      "€3.00 (€2.80 - €3.10)",
    );
  });

  it("shows what could have been earned as a column of its own", async () => {
    // Given / When
    const card = mount(FORGOING_AND_BOUNDED);
    await ready(card);

    // Then - after the three figures every card shares, one figure per row
    const headings = headingsOf(card);
    const earned = headings.indexOf("Could have earned");
    expect(earned).toBe(headings.indexOf("Saved") + 1);
    const byDevice = Object.fromEntries(rows(card).map((row) => [row[0], row[earned]]));
    expect(byDevice).toEqual({
      "Slow Poll Aircon": "€0.25",
      "Fine Meter Aircon": "€1.50",
      "Untracked Energy Devices": "€0.40",
    });

    // And - summed in the totals row like every other money column:
    // 0.25 + 1.50 + 0.40
    expect(totalCells(card)[earned].textContent.trim()).toBe("€2.15");
  });

  it("keeps every row adding up as it reads", async () => {
    // Given / When - a household who export, which is where the merged column
    // broke this: Would have paid less Cost of use was not the Saved beside it
    const card = mount(FORGOING_AND_BOUNDED);
    await ready(card);

    // Then - on every row, and on the total, Would have paid less Paid is Saved
    const headings = headingsOf(card);
    // The first amount in the cell: a Paid cell also holds its range, unrevealed
    const money = (text) => Number(text.match(/-?\d+\.\d+/)[0]);
    const [paid, wouldHave, saved] = ["Paid", "Would have paid", "Saved"].map((h) =>
      headings.indexOf(h),
    );
    const totals = totalCells(card).map((cell) => cell.textContent.trim());
    for (const row of [...rows(card), totals]) {
      expect([row[0], money(row[wouldHave]) - money(row[paid])]).toEqual([
        row[0],
        expect.closeTo(money(row[saved]), 2),
      ]);
    }
    // and the total paid is what the summary card shows: 0.11 + 3.00 + 1.50
    expect(totals[paid]).toMatch(/^€4\.61/);
  });

  it("mutes the two figures that are not money anyone paid", async () => {
    // Given / When - a wide table with every column
    const card = mount(FORGOING_AND_BOUNDED, { range: "column" });
    await ready(card);

    // Then - Would have paid and Could have earned are the comparison and the
    // money not received, so they are greyed, in every row and in the total;
    // Paid, the range of it and Saved are money that moved, and are not
    const headings = headingsOf(card);
    const mutedColumns = (cells) =>
      cells
        .map((cell, index) => [headings[index], cell.classList.contains("muted")])
        .filter(([, muted]) => muted)
        .map(([heading]) => heading);
    for (const row of card.shadowRoot.querySelectorAll("tbody tr, tfoot tr")) {
      expect(mutedColumns([...row.querySelectorAll("th, td")])).toEqual([
        "Would have paid",
        "Could have earned",
      ]);
    }
  });

  it("keeps a muted figure's own tone class beside it", async () => {
    // Given / When - a cell may carry a tone class too, and two `class`
    // attributes on one cell would drop one of them
    const card = mount(FORGOING_AND_BOUNDED, { range: "column" });
    await ready(card);

    // Then - every cell has at most one class attribute
    const html = card.shadowRoot.innerHTML;
    expect(html).not.toMatch(/class="[^"]*"[^>]*class="/);
    expect(html).not.toMatch(/style="[^"]*"[^>]*style="/);
  });

  it("shows the column whichever way the range is shown", async () => {
    // Given / When - the range as a column too
    const card = mount(FORGOING_AND_BOUNDED, { range: "column" });
    await ready(card);

    // Then - both add-ons, each under its own name
    expect(headingsOf(card)).toEqual(
      expect.arrayContaining(["Paid", RANGE_COLUMN_LABEL, "Could have earned"]),
    );
  });

  it("says what the column is, and that it is not money paid", async () => {
    // Given / When - a household who export, with the range on Paid
    const card = mount(FORGOING_AND_BOUNDED, { range: "rollover" });
    await ready(card);

    // Then - the range's own note, then one for the column
    expect(disclosureOf(card)).toBe(
      `${LABELS.range_note_rollover} Could have earned is what the generation ` +
        "each device used could have earned had you exported it instead, at " +
        "your export rate at the time. It is money you did not receive, not " +
        "money you paid, and it is not part of Paid.",
    );
  });

  it("explains the column even where no row carries a range", async () => {
    // Given / When - forgone export, and per-device ranges left off
    const card = mount(FORGOING);
    await ready(card);

    // Then - the note is about the column, so it does not wait on a range
    expect(disclosureOf(card)).toContain("Could have earned is what the generation");
  });

  /**
   * Every column where there is room, a reduced table where there is not
   * (HEA-224). The breakpoint is Home Assistant's own phone width, which the
   * chart cards already turn at.
   */
  describe("on a wide screen and a narrow one", () => {
    let screen;
    const onScreen = (narrow) => {
      screen = {
        matches: narrow,
        listeners: [],
        addEventListener(_type, listener) {
          this.listeners.push(listener);
        },
        removeEventListener() {},
      };
      vi.stubGlobal("matchMedia", vi.fn().mockReturnValue(screen));
    };

    afterEach(() => vi.unstubAllGlobals());

    const WIDE = [
      "Device",
      "Energy",
      "Paid",
      RANGE_COLUMN_LABEL,
      "Would have paid",
      "Saved",
      "Could have earned",
      "Rate c/kWh",
    ];
    const NARROW = ["Device", "Energy", "Paid", "Would have paid", "Saved", "Rate c/kWh"];

    it("shows every column on a wide screen", async () => {
      // Given / When - the card left on its defaults
      onScreen(false);
      const card = mount(FORGOING_AND_BOUNDED);
      await ready(card);

      // Then - the range as a column, beside every add-on
      expect(headingsOf(card)).toEqual(WIDE);
    });

    it("reduces the table on a narrow screen", async () => {
      // Given / When
      onScreen(true);
      const card = mount(FORGOING_AND_BOUNDED);
      await ready(card);

      // Then - the range back behind Paid, and Could have earned left out
      expect(headingsOf(card)).toEqual(NARROW);
      expect(revealedIn(card, "Fine Meter Aircon")).toBe("€2.80 - €3.10");
      // and the note says where the missing column went, so it is not read as gone
      expect(disclosureOf(card)).toBe(
        `${LABELS.range_note_rollover} Could have earned, what the generation ` +
          "each device used could have earned had you exported it instead, is " +
          "shown on a wider screen.",
      );
    });

    it("says nothing about a hidden column a household never had", async () => {
      // Given / When - a narrow screen and nothing forgone
      onScreen(true);
      const card = mount(aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE }));
      await ready(card);

      // Then
      expect(disclosureOf(card) ?? "").not.toContain("Could have earned");
    });

    it("redraws when the screen crosses the breakpoint", async () => {
      // Given - wide, then the window narrows
      onScreen(false);
      const card = mount(FORGOING_AND_BOUNDED);
      await ready(card);
      expect(headingsOf(card)).toEqual(WIDE);

      // When
      screen.matches = true;
      for (const listener of screen.listeners) listener();

      // Then - read once at load and held, the setting would seem to do nothing
      expect(headingsOf(card)).toEqual(NARROW);
    });

    it("keeps the range a column when asked to, even on a phone", async () => {
      // Given / When
      onScreen(true);
      const card = mount(FORGOING_AND_BOUNDED, { range: "column" });
      await ready(card);

      // Then - the range follows the setting; Could have earned still waits for room
      expect(headingsOf(card)).toEqual([
        "Device",
        "Energy",
        "Paid",
        RANGE_COLUMN_LABEL,
        "Would have paid",
        "Saved",
        "Rate c/kWh",
      ]);
    });

    it("keeps the range a rollover when asked to, even on a wide screen", async () => {
      // Given / When
      onScreen(false);
      const card = mount(FORGOING_AND_BOUNDED, { range: "rollover" });
      await ready(card);

      // Then
      expect(headingsOf(card)).toEqual(
        WIDE.filter((heading) => heading !== RANGE_COLUMN_LABEL),
      );
    });
  });
});

/**
 * Columns a household chose not to see (HEA-338). Beside other cards in a row,
 * the full table is too wide, so any column but Device and Paid can be hidden.
 * Paid leads every card (ADR-0029), so it cannot go and nothing can move.
 */
describe("hiding columns", () => {
  /** Every add-on present: ranges, forgone export, and a saving to judge. */
  const EVERYTHING = aHass({
    devices: THREE_DEVICES,
    response: {
      ...THREE_RESPONSE,
      ...boundsFor("slow_poll_aircon", 0.02, 0.4),
      ...boundsFor("fine_meter_aircon", 2.8, 3.1),
      ...forgoneFor("slow_poll_aircon", 0.25),
      ...forgoneFor("fine_meter_aircon", 1.5),
    },
  });

  const onScreen = (narrow) =>
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockReturnValue({
        matches: narrow,
        addEventListener() {},
        removeEventListener() {},
      }),
    );

  beforeEach(() => onScreen(false));
  afterEach(() => vi.unstubAllGlobals());

  const headingsOf = (card) =>
    [...card.shadowRoot.querySelectorAll("thead th")].map((cell) =>
      cell.textContent.trim(),
    );

  it("leaves out the columns chosen, and keeps the rest in their order", async () => {
    // Given / When - a wide screen, with the comparison and the saving hidden
    const card = mount(EVERYTHING, { hide_columns: ["would_have_paid", "saved"] });
    await ready(card);

    // Then
    expect(headingsOf(card)).toEqual([
      "Device",
      "Energy",
      "Paid",
      RANGE_COLUMN_LABEL,
      "Could have earned",
      "Rate c/kWh",
    ]);
  });

  it("can come down to Device, Energy, Paid and Rate, as discussion 75 asked", async () => {
    // Given / When
    const card = mount(EVERYTHING, {
      hide_columns: ["range", "would_have_paid", "saved", "could_have_earned"],
    });
    await ready(card);

    // Then - and every row is as wide as its heading
    expect(headingsOf(card)).toEqual(["Device", "Energy", "Paid", "Rate c/kWh"]);
    expect(rows(card).every((row) => row.length === 4)).toBe(true);
    expect(totalCells(card)).toHaveLength(4);
  });

  it("keeps judging Paid when the figures it is judged on are hidden", async () => {
    // Given - Paid's colour is how it compares with Would have paid. Hiding that
    // column takes it off the page, not out of the data
    const hass = aHass({
      devices: [
        aDeviceRow("coarse_step_aircon", "Coarse Step Aircon"),
        aDeviceRow("cloud_polled_pump", "Cloud Polled Pump"),
      ],
      response: {
        ...bucketsFor("coarse_step_aircon", 40, 0.4, 10),
        ...bucketsFor("cloud_polled_pump", 40, 9.5, 10),
      },
    });

    // When
    const card = mount(hass, { hide_columns: ["would_have_paid", "saved"] });
    await ready(card);

    // Then - each row's Paid in its own verdict, stated in words as well
    const paid = [...card.shadowRoot.querySelectorAll("tbody tr")].map(
      (row) => row.querySelectorAll("td")[1],
    );
    expect(paid.map((cell) => cell.title)).toEqual([
      expect.stringMatching(/5\s*%/),
      expect.stringMatching(/96\s*%/),
    ]);
    expect(paid[0].style.color).not.toBe(paid[1].style.color);
    // and the total's too: 0.40 + 9.50 paid of 20.00 is 50.5% avoided
    expect(totalCells(card)[2].style.color).toMatch(/^hsl/);
    expect(totalCells(card)[2].title).toMatch(/51\s*%|50[.,]5\s*%/);
  });

  it("still totals the rate when Energy is hidden", async () => {
    // Given / When - the rate is Paid over Energy, so its total needs the energy
    // summed whether or not the column is on the page
    const card = mount(aHass({ devices: THREE_DEVICES, response: THREE_RESPONSE }), {
      hide_columns: ["energy"],
    });
    await ready(card);

    // Then - 4.61 over 150.6 kWh
    expect(totalCells(card).at(-1).textContent.trim()).toBe("3.06");
  });

  it("moves a hidden range behind Paid rather than losing it", async () => {
    // Given / When - a wide screen, where the range would be a column
    const card = mount(EVERYTHING, { hide_columns: ["range"] });
    await ready(card);

    // Then - the rollover instead, and the note that says where it is
    expect(headingsOf(card)).not.toContain(RANGE_COLUMN_LABEL);
    expect(revealIn(card, "Fine Meter Aircon")).not.toBeNull();
    expect(disclosureOf(card)).toContain(LABELS.range_note_rollover);
  });

  it("says nothing under the table about a column the household hid", async () => {
    // Given / When
    const card = mount(EVERYTHING, { hide_columns: ["could_have_earned"] });
    await ready(card);

    // Then - "shown on a wider screen" would be untrue, and explaining a column
    // nobody can see is noise
    expect(disclosureOf(card) ?? "").not.toContain("Could have earned");
  });

  it("still hides them on a phone, from the columns a phone keeps", async () => {
    // Given / When
    onScreen(true);
    const card = mount(EVERYTHING, { hide_columns: ["saved", "could_have_earned"] });
    await ready(card);

    // Then
    expect(headingsOf(card)).toEqual([
      "Device",
      "Energy",
      "Paid",
      "Would have paid",
      "Rate c/kWh",
    ]);
  });

  it("refuses to hide Device or Paid, and names what can be hidden", () => {
    // Given - a hand-edited dashboard yaml
    const card = document.createElement(TAG);

    // When / Then
    for (const key of ["paid", "device", "vibes"]) {
      expect(() =>
        card.setConfig({ type: `custom:${TAG}`, hide_columns: [key] }),
      ).toThrow(/`hide_columns`.*would_have_paid/);
    }
  });

  it("refuses a single column not written as a list", () => {
    // Given / When / Then - a string would otherwise be read letter by letter
    expect(() =>
      document
        .createElement(TAG)
        .setConfig({ type: `custom:${TAG}`, hide_columns: "saved" }),
    ).toThrow(/`hide_columns`/);
  });
});
