/**
 * The seeded year's calendar: how far back it reaches, and how the seasons
 * reshape it (HEA-347).
 *
 * Payback projects a date only from the twelve whole calendar months before
 * the current one (ADR-0050), so the seed reaches back that far. A year of
 * identical weeks would make every longer chart a flat line, so the year has
 * seasons: a stronger sun and longer days in summer, heaters in winter,
 * cooling in summer.
 *
 * Every factor here averages to one over a year. A device's `weekKwh` in
 * `house.mjs` therefore stays what it always said, its usual week, and the
 * seasons only move energy between weeks.
 */

const YEAR_DAYS = 365.25;

/** The day of the year each season peaks on: mid-January and mid-July. */
const PEAK_DAY = { winter: 15, summer: 196 };

/** The longest day, when the sun is strongest and up longest. */
const MIDSUMMER = 172;

/** How far the sun's strength swings either side of its yearly average. */
const SUN_SWING = 0.4;

/**
 * Half the length of the day the panels see, in hours either side of 14:00:
 * seven in June, four and a half in December.
 */
const DAYLIGHT_HALF = { average: 5.75, swing: 1.25 };

/**
 * The day of the year, counted by calendar date. Rounded because a day that
 * crosses a clock change is an hour short or long.
 */
function dayOfYear(date) {
  const midnight = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const startOfYear = new Date(date.getFullYear(), 0, 1);
  return Math.round((midnight - startOfYear) / 86_400_000) + 1;
}

/** One at a season's peak, minus one half a year away, averaging nothing. */
function wave(date, peakDay) {
  return Math.cos((2 * Math.PI * (dayOfYear(date) - peakDay)) / YEAR_DAYS);
}

/**
 * How much of its usual week a device uses on this day.
 *
 * `season` is a device's own, from `house.mjs`: the season it peaks in, and how
 * far it swings. A device with none uses the same every day of the year.
 */
export function seasonal(season, date) {
  if (!season) return 1;
  return 1 + season.swing * wave(date, PEAK_DAY[season.peak]);
}

/** How strong the sun is on this day, against its yearly average. */
export function sunStrength(date) {
  return 1 + SUN_SWING * wave(date, MIDSUMMER);
}

/** How many hours either side of 14:00 the panels see the sun on this day. */
export function daylightHalfHours(date) {
  return DAYLIGHT_HALF.average + DAYLIGHT_HALF.swing * wave(date, MIDSUMMER);
}

/**
 * The hours the seed writes, and the day the typed recovery covers.
 *
 * From midnight on the last day of the month thirteen months back, to the hour
 * just gone. The recovery the household typed covers that first day, so the
 * saving payback works out starts on a 1st. Every month payback reads is then
 * whole, and the twelve before the current one are always there, on whatever
 * day the demo is rebuilt.
 *
 * It ends at the hour just gone, not the end of today: Home Assistant rejects an
 * imported statistic dated in the future, and rejects the whole series with it.
 */
export function seedWindow(now = new Date()) {
  const end = new Date(now);
  end.setMinutes(0, 0, 0);
  // Day 0 of a month is the last day of the month before it.
  const start = new Date(now.getFullYear(), now.getMonth() - 12, 0);
  const devicesFrom = new Date(now.getFullYear(), now.getMonth(), now.getDate() - DEVICE_DAYS);
  return { start, devicesFrom, end, recoveredDay: localDay(start) };
}

/**
 * How far back the devices' own figures go: five weeks, not the year.
 *
 * Home Assistant imports a statistic a row at a time, about a minute for a
 * year of hours, and the devices carry most of the seed's 160 statistics: a
 * year of them made every rebuild two and a half hours. Payback, the plan
 * comparison and the Energy Dashboard read only the house meters and prices,
 * which do get the year, so the devices need only the periods the pictures
 * show (HEA-347).
 */
const DEVICE_DAYS = 35;

/** A date as the household's calendar shows it, `YYYY-MM-DD`. */
export function localDay(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
