/**
 * HEA-347: the seeded year must always cover the twelve whole months payback
 * projects from, whatever day the demo is rebuilt on. Its seasons must reshape
 * the year without changing what an average week costs, or every card's
 * figures would drift with the calendar.
 */

import { describe, expect, it } from "vitest";

import { daylightHalfHours, seasonal, seedWindow, sunStrength } from "../demo/seasons.mjs";

const at = (iso) => new Date(`${iso}T10:30:00`);
const ymd = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** Every day of one year, to average a factor over. */
const year = Array.from({ length: 365 }, (_, day) => new Date(2026, 0, 1 + day, 12));
const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

describe("seedWindow", () => {
  it.each([
    ["2026-12-28", "2025-11-30", "2025-12-01"],
    ["2027-01-01", "2025-12-31", "2026-01-01"],
    ["2026-03-31", "2025-02-28", "2025-03-01"],
    ["2028-03-01", "2027-02-28", "2027-03-01"],
  ])("rebuilt on %s, starts on %s so saving is worked out from %s", (today, start, savingFrom) => {
    const window = seedWindow(at(today));
    expect(ymd(window.start)).toBe(start);
    expect(window.start.getHours()).toBe(0);
    // The typed recovery covers the window's first day, so the worked-out
    // saving starts on a 1st and every month payback reads is whole.
    expect(window.recoveredDay).toBe(start);
    const next = new Date(window.start);
    next.setDate(next.getDate() + 1);
    expect(ymd(next)).toBe(savingFrom);
  });

  it("reaches back past the twelve whole months before the current one", () => {
    const today = at("2026-12-28");
    const { start } = seedWindow(today);
    const twelveBack = new Date(today.getFullYear(), today.getMonth() - 12, 1);
    expect(start < twelveBack).toBe(true);
  });

  it("gives the devices the last five whole weeks, from midnight", () => {
    const { devicesFrom } = seedWindow(at("2026-12-28"));
    expect(ymd(devicesFrom)).toBe("2026-11-23");
    expect([devicesFrom.getHours(), devicesFrom.getMinutes()]).toEqual([0, 0]);
  });

  it("ends at the hour just gone, because the recorder refuses a future hour", () => {
    const { end } = seedWindow(at("2026-12-28"));
    expect([end.getHours(), end.getMinutes()]).toEqual([10, 0]);
  });
});

describe("the seasons keep the average week", () => {
  it("leaves a device with no season alone all year", () => {
    expect(year.every((day) => seasonal(undefined, day) === 1)).toBe(true);
  });

  it.each(["summer", "winter"])("averages a %s device to its usual week", (peak) => {
    expect(mean(year.map((day) => seasonal({ peak, swing: 0.8 }, day)))).toBeCloseTo(1, 2);
  });

  it("runs a heater hardest in January and an air conditioner in July", () => {
    const heater = { peak: "winter", swing: 0.9 };
    const cooler = { peak: "summer", swing: 0.7 };
    const january = new Date(2026, 0, 15);
    const july = new Date(2026, 6, 15);
    expect(seasonal(heater, january)).toBeGreaterThan(1.8);
    expect(seasonal(heater, july)).toBeLessThan(0.2);
    expect(seasonal(cooler, july)).toBeGreaterThan(1.6);
    expect(seasonal(cooler, january)).toBeLessThan(0.4);
  });

  it("gives the sun its usual year, strong in June and weak in December", () => {
    expect(mean(year.map(sunStrength))).toBeCloseTo(1, 2);
    expect(sunStrength(new Date(2026, 5, 21))).toBeGreaterThan(1.35);
    expect(sunStrength(new Date(2026, 11, 21))).toBeLessThan(0.65);
  });

  it("gives a December day hours less daylight than a June one", () => {
    expect(daylightHalfHours(new Date(2026, 5, 21))).toBeCloseTo(7, 1);
    expect(daylightHalfHours(new Date(2026, 11, 21))).toBeCloseTo(4.5, 1);
  });
});
