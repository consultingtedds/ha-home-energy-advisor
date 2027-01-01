/**
 * Money and dates as the household reads them (HEA-50).
 *
 * Home Assistant already knows the currency and the language, so nothing here
 * hardcodes a symbol or a date order: a euro household and a dollar one each
 * see their own, and 20/05 never becomes 05/20.
 */

/** What a figure shows before any statistics have arrived. */
const NO_FIGURE = "-";

const DATE_FORMAT = { day: "numeric", month: "short", year: "numeric" };

/**
 * The language, currency and clock Home Assistant is configured with.
 *
 * The clock is here because a household sets it in Home Assistant and expects
 * it everywhere: `time_format` decides whether one in the afternoon is written
 * "13:00" or "1:00 PM", and `time_zone` whether an instant is named in the
 * browser's zone or the server's. Both are settings of theirs, not of the
 * language's - an American household on a 24-hour clock is ordinary, and a card
 * that asked only the language would contradict the chart axis beside it, which
 * Home Assistant's own component labels from these two (HEA-141).
 */
export const localeFrom = (hass) => ({
  // Undefined lets Intl fall back to the browser's own default, which beats
  // guessing at English or dollars.
  language: hass?.locale?.language || undefined,
  currency: hass?.config?.currency || undefined,
  timeFormat: hass?.locale?.time_format || undefined,
  // Resolved here rather than carried raw, because "local" is the absence of a
  // zone as far as Intl is concerned and only Home Assistant knows the other.
  timeZone: hass?.locale?.time_zone === "server" ? hass?.config?.time_zone : undefined,
});

/**
 * Whether this household writes the afternoon as "1:00 PM" or as "13:00".
 *
 * Home Assistant's own rule, reproduced rather than imported: `am_pm` and
 * `twenty_four` say so outright, and its two deferring settings ask the
 * language itself by formatting ten at night and looking for a "10". Guessing
 * from the language alone would be wrong for every household that has set this,
 * and they are the ones who set it because they care.
 */
const usesAmPm = ({ timeFormat, language }) => {
  if (timeFormat === "language" || timeFormat === "system" || !timeFormat) {
    const asked = timeFormat === "system" ? undefined : language;
    return new Date("January 1, 2023 22:00:00").toLocaleString(asked).includes("10");
  }
  return timeFormat === "12";
};

/** An instant on the household's own clock - "13:00" or "1:00 PM". */
export const formatClockTime = (date, locale) =>
  new Intl.DateTimeFormat(locale.language, {
    hour: "numeric",
    minute: "2-digit",
    hourCycle: usesAmPm(locale) ? "h12" : "h23",
    timeZone: locale.timeZone,
  }).format(date);

/** The day a moment falls on, in the household's zone - "3 Jun 2026". */
export const formatDate = (date, locale) =>
  new Intl.DateTimeFormat(locale.language, {
    ...DATE_FORMAT,
    timeZone: locale.timeZone,
  }).format(date);

/**
 * The month a plain day falls in - "June 2026", or "Jun 2026" when short.
 *
 * In the browser's zone, where the day was given its midnight: moved to another
 * zone, the first of a month could name the month before.
 */
export const formatMonth = (day, { language }, month = "long") =>
  new Intl.DateTimeFormat(language, { month, year: "numeric" }).format(day);

/** A length of time in years - "6.9 years". */
export const formatYears = (years, { language }) =>
  new Intl.NumberFormat(language, {
    style: "unit",
    unit: "year",
    unitDisplay: "long",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(years);

/** A moment as a date and the household's clock - "3 Jun 2026, 14:00". */
export const formatDateTime = (date, locale) =>
  `${formatDate(date, locale)}, ${formatClockTime(date, locale)}`;

/** A day named the way a chart axis names one - "Thu, 17 Sep". */
const formatBucketDay = (date, locale) =>
  new Intl.DateTimeFormat(locale.language, {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: locale.timeZone,
  }).format(date);

/** How long a bucket is, for the periods the statistics layer asks for. */
const BUCKET_MS = { hour: 60 * 60 * 1000 };

/**
 * The span a bar covers, for the hover that would otherwise name an instant.
 *
 * A bar is plotted at its bucket's midpoint, because that is where ECharts
 * centres it - so the x value a tooltip is handed is 13:30 for the hour that
 * began at 13:00, and nothing happened at 13:30. Home Assistant's energy charts
 * name the span, and a household reading both should not have to work out that
 * the two charts mean the same hour (HEA-141).
 *
 * An hour on, rather than the next wall-clock hour: energy accrues in real time,
 * so the bucket Madrid begins at 02:00 the morning the clocks go forward ends at
 * 04:00, and that is what its label should say.
 *
 * A day is named rather than spanned. Midnight to midnight is the day, and
 * saying so at both ends is longer without being clearer.
 */
export const formatBucketSpan = (start, bucketPeriod, locale) => {
  const length = BUCKET_MS[bucketPeriod];
  if (!length) return formatBucketDay(start, locale);
  const end = new Date(start.getTime() + length);
  return `${formatClockTime(start, locale)} – ${formatClockTime(end, locale)}`;
};

/**
 * An amount in the household's currency, or a dash if there is no figure.
 *
 * A negative amount keeps its sign: battery arbitrage can turn Cost Savings
 * into a loss (HEA-39), and hiding that would be a lie in the user's favour.
 * But only one that is still negative once rounded: `signDisplay: "negative"`
 * leaves a third of a cent below zero as "€0.00", where the default prints
 * "-€0.00" and tells the household they lost money the figure says they did
 * not (HEA-230).
 */
export const formatMoney = (value, { language, currency }) => {
  if (typeof value !== "number" || !Number.isFinite(value)) return NO_FIGURE;
  return new Intl.NumberFormat(language, {
    ...moneyOptions(currency),
    signDisplay: "negative",
  }).format(value);
};

// A bare number beats a wrong symbol.
const moneyOptions = (currency) =>
  currency
    ? inCurrency(currency)
    : { minimumFractionDigits: 2, maximumFractionDigits: 2 };

/**
 * The symbol a household writes their money in, the same on every figure.
 *
 * Narrow, because Intl's default names the country wherever the language does
 * not assume it: "A$", "CA$", "NZ$" in English, where a household in any of
 * those countries writes "$" (HEA-277, discussion 58). The currency is already
 * Home Assistant's, so the country adds nothing. Every place money is written
 * asks here, so a change and an axis never disagree with the figure beside them.
 */
const inCurrency = (currency) => ({
  style: "currency",
  currency,
  currencyDisplay: "narrowSymbol",
});

/**
 * A money figure as `formatMoney` shows it: rounded to the currency's own
 * smallest unit - the cent, or nothing at all for the yen.
 *
 * What a tone judges. A colour is a claim about the figure beside it, so it is
 * made about that figure and not about the fractions of a cent behind it
 * (HEA-230).
 */
const asShown = (value, { language, currency } = {}) => {
  const digits = new Intl.NumberFormat(language, moneyOptions(currency))
    .resolvedOptions().maximumFractionDigits;
  const unit = 10 ** digits;
  return Math.round(value * unit) / unit;
};

/**
 * A change in money, always signed - "+€1.20", "-€0.80" (HEA-96).
 *
 * `signDisplay: "exceptZero"` because the direction *is* the information: a
 * comparison that renders "€1.20" leaves the reader to work out whether the
 * household did better or worse, which is the entire question they asked.
 * Zero stays unsigned, since "+€0.00" claims a change that did not happen.
 *
 * Deliberately not a percentage. `(now - then) / then` explodes as the base
 * approaches zero, which is most devices on most days - the same near-zero
 * denominator that sank run-signal weighting (HEA-75) and that ADR-0016
 * decision 5 forbids for the cost bounds.
 */
export const formatMoneyChange = (value, { language, currency }) => {
  if (typeof value !== "number" || !Number.isFinite(value)) return NO_FIGURE;
  const options = currency
    ? { ...inCurrency(currency), signDisplay: "exceptZero" }
    : {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
        signDisplay: "exceptZero",
      };
  return new Intl.NumberFormat(language, options).format(value);
};

/**
 * Which way each concept is good news, keyed by the row field it lands on.
 *
 * The whole point is that it is per concept. "Down is good" holds for every
 * cost and is false of the saving, so one rule applied to all of them would
 * say the opposite of the truth on whichever it got wrong: a household that
 * saved EUR 1.46 less than the week before has done worse, not better, and a
 * green figure would tell them otherwise (HEA-99).
 *
 * A concept absent from both sets has no polarity and is left alone. That is a
 * decision, not an oversight - the effective rate is a blended price, and
 * whether a fall in it is good depends on why it fell.
 */
const BETTER_WHEN_LOWER = new Set(["actualCost", "costAtGridPrice", "energyUsed"]);
const BETTER_WHEN_HIGHER = new Set(["costSavings"]);

/**
 * How a change should read: good news, bad news, or neither.
 *
 * Returns the class a card puts on the figure, and an empty string where there
 * is nothing to say - an unmoved period, a figure that is not a number, or a
 * concept the project has taken no view on. Colour is a claim, so silence is
 * the honest default.
 *
 * Note this is reinforcement, never the only cue: `formatMoneyChange` already
 * signs every figure, so a reader who cannot separate the two colours still
 * has the direction. What the colour adds is whether that direction is welcome.
 */
/**
 * How an *absolute* saving reads: good news, bad news, or neither.
 *
 * Distinct from `changeTone`, which judges a movement. A saving is the one
 * money figure with a direction of its own - more of it is better, and less
 * than none is a battery-arbitrage loss (HEA-39). What was paid has no such
 * direction: spending is the bill, not bad news, and only a change in it points
 * anywhere.
 *
 * Zero is uncoloured. Colour is a claim, and "you saved nothing" is neither -
 * and that includes a saving that only *shows* as zero, so it is judged as
 * shown, in the household's `locale` (HEA-230).
 *
 * Only bad news was marked before this, so the absence of red meant either
 * "fine" or "no rule applies here" and a reader could not tell which (HEA-102).
 */
export const savingTone = (saving, locale) => {
  if (typeof saving !== "number" || !Number.isFinite(saving)) return "";
  const shown = asShown(saving, locale);
  if (shown === 0) return "";
  return shown > 0 ? "gain" : "loss";
};

/** The concepts measured in money, whose changes are judged as shown. */
const MONEY = new Set(["actualCost", "costAtGridPrice", "costSavings"]);

export const changeTone = (concept, change, locale) => {
  if (typeof change !== "number" || !Number.isFinite(change)) return "";
  const shown = MONEY.has(concept) ? asShown(change, locale) : change;
  if (shown === 0) return "";
  if (BETTER_WHEN_LOWER.has(concept)) return shown < 0 ? "gain" : "loss";
  if (BETTER_WHEN_HIGHER.has(concept)) return shown > 0 ? "gain" : "loss";
  return "";
};

/**
 * The range a cost could honestly sit in - "€3.61 - €4.72" (ADR-0016).
 *
 * In money, never as a percentage. `(ceiling − floor) / actual` explodes as the
 * cost approaches zero: a device that cost under a cent reads as ±1252 %, which
 * says nothing except that division happened. That is the same near-zero
 * denominator that sank run-signal weighting in HEA-75, and currency has no such
 * failure mode.
 *
 * Composed here rather than by `Intl`'s own `formatRange`, which renders an
 * equal pair as "~€1.50" - an approximation sign on the one figure that is
 * exact. A remainder derived per interval has no span to be uncertain about, so
 * that case is common and reads as its single value.
 */
export const formatMoneyRange = (pair, locale) => {
  if (!Array.isArray(pair)) return NO_FIGURE;
  const [low, high] = pair;
  if (![low, high].every((value) => Number.isFinite(value))) return NO_FIGURE;
  if (low === high) return formatMoney(low, locale);
  // Ordered here so a floor and ceiling handed over the wrong way round still
  // reads as a range rather than as a backwards one.
  const [from, to] = low <= high ? [low, high] : [high, low];
  return `${formatMoney(from, locale)} - ${formatMoney(to, locale)}`;
};

/** An amount of energy, in the unit the sensors record it in. */
export const formatEnergy = (value, { language }) => {
  if (typeof value !== "number" || !Number.isFinite(value)) return NO_FIGURE;
  const number = new Intl.NumberFormat(language, {
    maximumFractionDigits: 1,
  }).format(value);
  return `${number} kWh`;
};

/**
 * Currencies whose minor unit has a symbol everyone writing a tariff uses.
 *
 * The one place in this file that names a symbol, and a deliberate exception:
 * `Intl` models major units only and has no notion of a subunit, so there is
 * nothing to ask. A tariff is universally advertised in the minor unit - 9.3
 * c/kWh, not €0.093/kWh - and a column of the latter reads as leading zeroes.
 *
 * Anything absent here keeps its major unit rather than inventing a symbol.
 */
const MINOR_UNITS = {
  EUR: { symbol: "c", per: 100 },
  USD: { symbol: "¢", per: 100 },
  GBP: { symbol: "p", per: 100 },
};

/**
 * A tick on a value axis measured in money - the figure alone.
 *
 * The currency is named once at the head of the axis instead of on every tick,
 * which is how Home Assistant labels its own energy axes and what a
 * phone-width card has room for (HEA-103, HEA-141).
 *
 * Zero is written as zero. The axis crosses at nothing, and "0.00" claims a
 * precision the one tick standing for "none" has no use for.
 */
export const formatAxisMoney = (value, { language }) => {
  if (typeof value !== "number" || !Number.isFinite(value)) return NO_FIGURE;
  return new Intl.NumberFormat(language, {
    minimumFractionDigits: value === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
};

/** What that axis is measured in, or nothing where the instance never said. */
export const currencyLabel = ({ language, currency }) =>
  currency ? currencySymbol(language, currency) : "";

/** The currency's own symbol, as Intl writes it. */
const currencySymbol = (language, currency) =>
  new Intl.NumberFormat(language, inCurrency(currency))
    .formatToParts(0)
    .find((part) => part.type === "currency")?.value ?? "";

/**
 * What one row of the unit-price column is measured in - for the header.
 *
 * Carried once at the top rather than on every row: this is the only column
 * that would otherwise hold both a currency prefix and a unit suffix, which
 * made it twice the width of every other and repeated six characters down the
 * table.
 */
export const rateUnit = ({ language, currency }) => {
  if (!currency) return "/kWh";
  const minor = MINOR_UNITS[currency];
  return `${minor ? minor.symbol : currencySymbol(language, currency)}/kWh`;
};

/**
 * A unit price - what a kWh actually cost - as a bare number, or a dash.
 *
 * In minor units where the currency has them, so the figure reads the way a
 * tariff is quoted. Two decimals at most: a device running on surplus
 * generation costs a fraction of a cent, and rounding that to zero would say
 * "free", which is a different claim.
 *
 * This is the figure that made HEA-74 visible - a device priced at a sixth of
 * the tariff on a night when every kWh came off the grid. Cost and energy each
 * looked ordinary; only their ratio did not.
 */
export const formatRate = (value, { language, currency }) => {
  if (typeof value !== "number" || !Number.isFinite(value)) return NO_FIGURE;
  const minor = currency ? MINOR_UNITS[currency] : undefined;
  return new Intl.NumberFormat(language, {
    minimumFractionDigits: minor ? 1 : 0,
    maximumFractionDigits: minor ? 2 : 3,
  }).format(minor ? value * minor.per : value);
};

/**
 * A share, given as a fraction - or a dash where there is no share to give.
 *
 * Whole percent: the underlying split is an allocation of a coarse counter's
 * energy, and a decimal place would claim a precision the estimate does not
 * have. `Intl` places the sign the locale expects rather than appending "%".
 */
export const formatPercent = (value, { language }) => {
  if (typeof value !== "number" || !Number.isFinite(value)) return NO_FIGURE;
  return new Intl.NumberFormat(language, {
    style: "percent",
    maximumFractionDigits: 0,
  }).format(value);
};

/**
 * Text safe to interpolate into markup.
 *
 * A device name is whatever the household typed into their own registry, and a
 * card builds its rows as a string, so it is escaped rather than trusted. An
 * apostrophe alone is reason enough.
 */
export const escapeText = (value) =>
  String(value)
    // The ampersand first, or the escapes below would be escaped in turn.
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

/**
 * The picked range, as one label - "20 May - 15 Jul 2026".
 *
 * `formatRange` collapses a range inside a single day to one date, which is
 * what the picker's "today" should read as.
 */
export const formatPeriod = (period, { language }) => {
  if (!period) return "";
  return new Intl.DateTimeFormat(language, DATE_FORMAT).formatRange(
    period.start,
    period.end,
  );
};
