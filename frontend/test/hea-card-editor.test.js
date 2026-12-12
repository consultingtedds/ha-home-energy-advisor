/**
 * @vitest-environment happy-dom
 *
 * The visual editors (HEA-73). Without one, a custom card drops the user into
 * raw YAML and expects them to know that a device is called
 * `fine_meter_aircon` - a slug that appears nowhere in the interface.
 *
 * `ha-form` belongs to Home Assistant and is never defined in these tests, so
 * what is asserted is the contract we hand it: the schema, the data, and the
 * `config-changed` event we raise from what it reports back.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

import { TAG as DEVICE_COSTS_TAG } from "../hea-device-costs-card.js";
import { TAG as DEVICES_TAG } from "../hea-devices-card.js";
import { TAG as DISTRIBUTION_TAG } from "../hea-distribution-card.js";
import { TAG as TOTALS_TAG } from "../hea-totals-card.js";
import { aDeviceRow, aHass } from "./doubles.js";

const TWO_DEVICES = [
  aDeviceRow("fine_meter_aircon", "Fine Meter Aircon"),
  aDeviceRow("slow_poll_aircon", "Slow Poll Aircon"),
];

/** The editor Home Assistant would obtain and set up for a card. */
const anEditorFor = (tag, config = {}, hass = aHass({ devices: TWO_DEVICES })) => {
  const editor = customElements.get(tag).getConfigElement();
  document.body.append(editor);
  editor.setConfig({ type: `custom:${tag}`, ...config });
  editor.hass = hass;
  return editor;
};

const formOf = (editor) => editor.shadowRoot.querySelector("ha-form");
const fieldOf = (editor, name) =>
  formOf(editor).schema.find((field) => field.name === name);

/** Act as `ha-form` does when the user changes something. */
const userEdits = (editor, value) =>
  formOf(editor).dispatchEvent(
    new CustomEvent("value-changed", { detail: { value } }),
  );

beforeEach(() => {
  document.body.replaceChildren();
});

describe("a card's editor", () => {
  it("is offered by the card, so Home Assistant stops showing raw yaml", () => {
    // Given / When / Then
    for (const tag of [TOTALS_TAG, DEVICES_TAG]) {
      expect(customElements.get(tag).getConfigElement()).toBeInstanceOf(HTMLElement);
    }
  });

  it("lets the household pick which way the device-cost bars run", () => {
    // Given - neither layout wins outright on a wide screen: standing up keeps
    // the legend and with it the only way to hide a device, while sideways
    // spends that height on the plot and puts the names on the axis. So the
    // choice is offered rather than made for them (HEA-100)
    const editor = anEditorFor(DEVICE_COSTS_TAG);

    // When / Then - `auto` first, because it is the default: on a phone the
    // standing chart is unreadable and there is no trade-off left to weigh
    const field = fieldOf(editor, "layout");
    expect(field.selector.select.options).toEqual(["auto", "vertical", "horizontal"]);
  });

  it("shows the configuration the card actually has", () => {
    // Given / When
    const editor = anEditorFor(TOTALS_TAG, { title: "Running costs" });

    // Then - ha-form renders from this, so it is what the user sees pre-filled
    expect(formOf(editor).data).toEqual(
      expect.objectContaining({ title: "Running costs" }),
    );
  });

  it("labels its fields in words, not in config keys", () => {
    // Given - ha-form asks the editor what to call each field, and
    // "collection_key" means nothing to a household
    const editor = anEditorFor(TOTALS_TAG);

    // When / Then
    const label = (name) => formOf(editor).computeLabel({ name });
    expect(label("devices")).toMatch(/device/i);
    expect(label("collection_key")).toMatch(/period/i);
    expect(label("something_new")).toBe("something_new");
  });

  it("waits for its configuration when hass arrives first", () => {
    // Given - Home Assistant sets hass and setConfig in whichever order suits
    // it, and an editor that rendered without a config would crash the panel
    const editor = customElements.get(TOTALS_TAG).getConfigElement();
    document.body.append(editor);

    // When
    editor.hass = aHass({ devices: TWO_DEVICES });
    expect(formOf(editor)).toBe(null);
    editor.setConfig({ type: `custom:${TOTALS_TAG}` });

    // Then
    expect(fieldOf(editor, "devices").selector.select.options).toHaveLength(2);
  });

  it("offers the title and the energy period", () => {
    // Given / When
    const editor = anEditorFor(TOTALS_TAG);

    // Then
    expect(fieldOf(editor, "title")).toBeDefined();
    expect(fieldOf(editor, "collection_key")).toBeDefined();
  });
});

describe("choosing devices", () => {
  it("lists devices by the name the household gave them", () => {
    // Given - the whole point: `fine_meter_aircon` appears nowhere in the
    // interface, so nobody should have to type it
    const editor = anEditorFor(TOTALS_TAG);

    // When
    const options = fieldOf(editor, "devices").selector.select.options;

    // Then - the name is shown, the key is what gets written
    expect(options).toEqual([
      { value: "fine_meter_aircon", label: "Fine Meter Aircon" },
      { value: "slow_poll_aircon", label: "Slow Poll Aircon" },
    ]);
  });

  it("lets more than one be chosen", () => {
    // Given / When / Then - "this device, or these devices, cost x"
    expect(fieldOf(anEditorFor(TOTALS_TAG), "devices").selector.select.multiple).toBe(
      true,
    );
  });

  it("offers nothing rather than breaking when the integration is absent", () => {
    // Given - a card being configured before HEA is set up
    const editor = anEditorFor(TOTALS_TAG, {}, aHass({ devices: null }));

    // When / Then
    expect(fieldOf(editor, "devices").selector.select.options).toEqual([]);
  });

  it("follows the device list as it changes", () => {
    // Given - a device added while the editor is open
    const editor = anEditorFor(TOTALS_TAG, {}, aHass({ devices: [TWO_DEVICES[0]] }));
    expect(fieldOf(editor, "devices").selector.select.options).toHaveLength(1);

    // When
    editor.hass = aHass({ devices: TWO_DEVICES });

    // Then
    expect(fieldOf(editor, "devices").selector.select.options).toHaveLength(2);
  });
});

describe("the devices card's own options", () => {
  it("offers the orderings the card supports, and no others", () => {
    // Given / When
    const sort = fieldOf(anEditorFor(DEVICES_TAG), "sort_by");

    // Then - the same four the card validates, so the editor cannot produce a
    // config the card would reject
    expect(sort.selector.select.options.map((option) => option.value)).toEqual([
      "actual_cost",
      "cost_at_grid_price",
      "cost_savings",
      "energy_used",
    ]);
  });

  it("offers the range automatically first, then either layout everywhere", () => {
    // Given / When
    const range = fieldOf(anEditorFor(DEVICES_TAG), "range");

    // Then - Automatic leads because it is the default: a column where there is
    // room and a rollover on a phone (HEA-224). There is no choice about
    // folding anything into Paid any more (ADR-0029)
    expect(range.selector.select.options).toEqual([
      { value: "auto", label: "Automatic: a column where there is room" },
      { value: "rollover", label: "A rollover on Paid" },
      { value: "column", label: "Its own column" },
    ]);
    expect(fieldOf(anEditorFor(DEVICES_TAG), "forgone")).toBeUndefined();
  });

  it("offers every column but Device and Paid to hide, in the table's order", () => {
    // Given / When
    const editor = anEditorFor(DEVICES_TAG);
    const hide = fieldOf(editor, "hide_columns");

    // Then - named as the headings name them, written as stable keys (HEA-338)
    expect(hide.selector.select.multiple).toBe(true);
    expect(hide.selector.select.options).toEqual([
      { value: "energy", label: "Energy" },
      { value: "change", label: "Change" },
      { value: "range", label: "Paid (min-max)" },
      { value: "would_have_paid", label: "Would have paid" },
      { value: "saved", label: "Saved" },
      { value: "could_have_earned", label: "Could have earned" },
      { value: "rate", label: "Rate" },
    ]);
    expect(formOf(editor).computeLabel({ name: "hide_columns" })).toBe(
      "Columns to hide (Device and Paid are always shown)",
    );
  });

  it("is not offered on the totals card, which has nothing to sort", () => {
    // Given / When / Then
    expect(fieldOf(anEditorFor(TOTALS_TAG), "sort_by")).toBeUndefined();
  });
});

describe("the distribution card's own options", () => {
  it("offers the layouts the card supports, named as Home Assistant names them", () => {
    // Given / When
    const layout = fieldOf(anEditorFor(DISTRIBUTION_TAG), "layout");

    // Then - the same three the Energy Dashboard's own Sankey card offers, so a
    // household meets one vocabulary rather than two (HEA-90)
    expect(layout.selector.select.options).toEqual([
      "auto",
      "horizontal",
      "vertical",
    ]);
  });

  it("labels it in words rather than as a config key", () => {
    // Given / When
    const label = formOf(anEditorFor(DISTRIBUTION_TAG)).computeLabel({
      name: "layout",
    });

    // Then - a field added without its entry in the vocabulary falls through to
    // the raw key, which is the defect this catches
    expect(label).toBe("Layout");
  });

  it("is not offered on a card with only one way to draw itself", () => {
    // Given / When / Then
    expect(fieldOf(anEditorFor(TOTALS_TAG), "layout")).toBeUndefined();
  });

  it("offers both measures, and labels the field in words", () => {
    // Given / When
    const editor = anEditorFor(DISTRIBUTION_TAG);

    // Then
    expect(fieldOf(editor, "metric").selector.select.options).toEqual([
      "cost",
      "energy",
    ]);
    expect(formOf(editor).computeLabel({ name: "metric" })).toBe("Measure by");
  });

  it("offers Home Assistant's two grouping switches, labelled as theirs are", () => {
    // Given / When
    const editor = anEditorFor(DISTRIBUTION_TAG);
    const label = (name) => formOf(editor).computeLabel({ name });

    // Then - the same names and meaning as the Energy Dashboard's Sankey (HEA-191)
    expect(fieldOf(editor, "group_by_floor").selector).toEqual({ boolean: {} });
    expect(fieldOf(editor, "group_by_area").selector).toEqual({ boolean: {} });
    expect(label("group_by_floor")).toBe("Group by floor");
    expect(label("group_by_area")).toBe("Group by area");
  });

  it("shows both switches on when the card has not set them, as the card draws it", () => {
    // Given / When - an unset switch drawn off would contradict the diagram
    const editor = anEditorFor(DISTRIBUTION_TAG, { group_by_area: false });

    // Then
    expect(formOf(editor).data).toEqual(
      expect.objectContaining({ group_by_floor: true, group_by_area: false }),
    );
  });

  it("writes a switch turned off, rather than dropping it as empty", () => {
    // Given
    const editor = anEditorFor(DISTRIBUTION_TAG);
    const changed = vi.fn();
    editor.addEventListener("config-changed", changed);

    // When
    userEdits(editor, { group_by_area: false });

    // Then - false is a choice; only an empty value means "not set"
    expect(changed.mock.calls[0][0].detail.config).toEqual({
      type: `custom:${DISTRIBUTION_TAG}`,
      group_by_floor: true,
      group_by_area: false,
    });
  });
});

describe("reporting a change", () => {
  it("tells Home Assistant the new configuration", () => {
    // Given
    const editor = anEditorFor(TOTALS_TAG, { title: "Running costs" });
    const changed = vi.fn();
    editor.addEventListener("config-changed", changed);

    // When - the user picks two devices
    userEdits(editor, {
      title: "Running costs",
      devices: ["slow_poll_aircon", "fine_meter_aircon"],
    });

    // Then
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed.mock.calls[0][0].detail.config).toEqual({
      type: `custom:${TOTALS_TAG}`,
      title: "Running costs",
      devices: ["slow_poll_aircon", "fine_meter_aircon"],
    });
  });

  it("crosses the shadow boundary, or the dashboard never hears it", () => {
    // Given - Home Assistant listens on an ancestor, not on the editor
    const editor = anEditorFor(TOTALS_TAG);
    const heard = vi.fn();
    document.body.addEventListener("config-changed", heard);

    // When
    userEdits(editor, { title: "Costs" });

    // Then
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("drops a field the user cleared instead of writing an empty one", () => {
    // Given - a card whose title the user has just deleted
    const editor = anEditorFor(TOTALS_TAG, { title: "Running costs" });
    const changed = vi.fn();
    editor.addEventListener("config-changed", changed);

    // When
    userEdits(editor, { title: "" });

    // Then - the yaml stays as small as what was actually chosen
    expect(changed.mock.calls[0][0].detail.config).toEqual({
      type: `custom:${TOTALS_TAG}`,
    });
  });

  it("treats choosing no devices as the whole house, not as an empty filter", () => {
    // Given - a card filtered to one device
    const editor = anEditorFor(TOTALS_TAG, { devices: ["slow_poll_aircon"] });
    const changed = vi.fn();
    editor.addEventListener("config-changed", changed);

    // When - the user unticks it
    userEdits(editor, { devices: [] });

    // Then - an empty list would show an empty card; absent means everything
    expect(changed.mock.calls[0][0].detail.config).toEqual({
      type: `custom:${TOTALS_TAG}`,
    });
  });
});
