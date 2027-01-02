/**
 * A table of devices, one row each, ranked - the shape more than one HEA card
 * turns out to want (HEA-50).
 *
 * Subclasses supply `columns` and `sorts` and nothing else: the rendering, the
 * ordering, the totals row and the sort validation live here. Extracted when a
 * second table card arrived, rather than copied - two near-identical tables is
 * the kind of duplication that goes on to drift.
 *
 * A column either names a `field`, which the totals row sums, or `derive`s its
 * value, which the totals row derives again from the summed fields. A rate is a
 * ratio, and ratios do not add up. A derived column may name the `fields` it is
 * built from, so the totals row can sum those and derive from the sums - a cost
 * range is two numbers that each add up, presented as one cell.
 *
 * Where every row carries an earlier self, those same fields are summed again
 * into a `before` sub-total, so a column comparing two periods totals like any
 * other instead of reporting a dash under a column of real figures.
 *
 * A column's `label` may be a function of the locale, returning `{text, unit}`,
 * for the one case where the unit depends on the household's currency.
 *
 * `columns` is static, but `_columns()` is what renders, so a card can drop a
 * column the period's data cannot support rather than fill it with dashes.
 */

import { HeaCard } from "./hea-card-base.js";
import { drawsOnDark } from "./hea-colour.js";
import { CONCEPT_STYLE, swatch } from "./hea-concepts.js";
import { groupedOf, leavesOf } from "./hea-hierarchy.js";
import { changeTone, escapeText, savingTone } from "./hea-format.js";
import { verdictScaleFor, verdictSentence } from "./hea-verdict-scale.js";

export const TABLE_STYLE = `${CONCEPT_STYLE}
  /*
   * A table too wide for the card scrolls sideways - and said so nowhere, which
   * on a phone means the Saved and Rate columns simply do not exist as far as
   * the reader is concerned (HEA-103).
   *
   * Shadows at the edges, drawn only while there is something past them: the
   * two local-attachment gradients are painted in the content's own
   * coordinates and so slide away as it scrolls, uncovering the fixed shadows
   * beneath. Reaching the end hides that end's shadow, and a table that fits
   * shows neither - which is why this is CSS rather than a cue we would have
   * to remember to turn off.
   */
  .scroll {
    overflow-x: auto;
    background:
      linear-gradient(to right, var(--card-background-color, #fff), transparent) 0 0 / 32px 100% no-repeat local,
      linear-gradient(to left, var(--card-background-color, #fff), transparent) 100% 0 / 32px 100% no-repeat local,
      radial-gradient(farthest-side at 0 50%, rgba(0, 0, 0, 0.18), transparent) 0 0 / 12px 100% no-repeat scroll,
      radial-gradient(farthest-side at 100% 50%, rgba(0, 0, 0, 0.18), transparent) 100% 0 / 12px 100% no-repeat scroll;
  }
  /*
   * A figure carrying something extra, shown on hover, focus or tap (HEA-198).
   *
   * The focus rule is what makes it reachable at all on a touch screen and by
   * keyboard, so it is not decoration beside the hover one - it is the half that
   * works where most dashboards are read. The outline is left to the browser.
   *
   * Note for anyone editing this: a CSS comment here cannot quote a selector in
   * backticks, because this whole block is a template literal and a backtick
   * ends it. That mistake parsed as a syntax error in the module, not as CSS.
   */
  .reveal {
    position: relative;
    cursor: help;
    text-decoration: underline dotted
      var(--secondary-text-color, rgba(0, 0, 0, 0.54));
    text-underline-offset: 3px;
  }
  /*
   * Out of the layout entirely, which is the whole point: revealing this inline
   * widened the cell and reflowed the table, so every column jumped as the
   * pointer moved across it.
   *
   * It opens sideways and stays inside the row's own height. The table scrolls
   * horizontally, and setting one overflow axis to auto makes the other compute
   * to auto as well - so anything reaching above or below a row is clipped by
   * that container, however a tooltip would normally behave.
   */
  .revealed {
    display: none;
    position: absolute;
    right: 100%;
    top: 50%;
    transform: translateY(-50%);
    z-index: 2;
    margin-right: 8px;
    padding: 2px 8px;
    border-radius: 4px;
    white-space: nowrap;
    background: var(--card-background-color, #fff);
    box-shadow: 0 1px 6px rgba(0, 0, 0, 0.3);
    color: var(--secondary-text-color);
    font-size: 0.85em;
    font-weight: normal;
    font-variant-numeric: tabular-nums;
  }
  .reveal:hover .revealed,
  .reveal:focus .revealed,
  .reveal:focus-within .revealed {
    display: inline;
  }
  table { width: 100%; border-collapse: collapse; font-size: 0.95em; }
  th, td { padding: 6px 8px; text-align: right; white-space: nowrap; }
  th:first-child, td:first-child { text-align: left; white-space: normal; }
  /* Room for the verdict band, so it sits beside the name rather than under
     the first letter of it (HEA-106). On the head row, which carries no band,
     it keeps the heading aligned with the names beneath. */
  thead th:first-child, tbody th:first-child, tfoot th:first-child {
    padding-left: 14px;
  }
  /* A device that sits inside another one, indented under the row above it,
     one step further for each level it is nested (HEA-218). Added to the
     verdict band's own padding rather than replacing it, so the band stays
     where it is on every row and only the name moves (HEA-153). */
  tbody th.inside { padding-left: calc(14px + 16px * var(--depth, 1)); }
  /* A circuit's own meter, which contains the rows under it. Weighted like the
     totals line it behaves like, so a reader can see it is a subtotal and not
     another device competing with its own children. */
  tbody tr.subtotal th, tbody tr.subtotal td { font-weight: 500; }
  /* A figure that is not money anyone paid - the comparison, the money not
     received - read as context beside the figures that moved (ADR-0029). */
  td.muted { color: var(--secondary-text-color); }
  /*
   * A device name gets its own line on a phone. Wrapping it saves width the
   * table does not need - it already scrolls sideways - and spends height it
   * has none of: "Untracked Energy Devices" broke over three lines, making
   * every row 74px and the table 1461px on a 412px screen (HEA-103).
   */
  @media (max-width: 767px) {
    th:first-child, td:first-child { white-space: nowrap; }
  }
  thead th {
    color: var(--secondary-text-color);
    font-weight: 400;
    font-size: 0.85em;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    border-bottom: 1px solid var(--divider-color, #e0e0e0);
  }
  thead .unit { text-transform: none; letter-spacing: 0; }
  /* Under the name too, which is a heading cell rather than a td (HEA-352). */
  tbody th, tbody td { border-bottom: 1px solid var(--divider-color, #e0e0e0); }
  tbody tr:last-child > * { border-bottom: none; }
  tfoot th, tfoot td {
    font-weight: 500;
    border-top: 2px solid var(--divider-color, #e0e0e0);
  }
`;

/**
 * A cell's tone class, from either of the two things that carry one.
 *
 * They are different claims and both belong. An *absolute* Saved below zero is
 * a battery-arbitrage loss and must never read as a gain (HEA-39). A *change*
 * column carries a verdict on a direction instead, and which direction is good
 * depends on the concept it derives from - so a column declares that concept
 * in `tone` rather than the table guessing from a field it does not have
 * (HEA-99).
 */
const toneOf = (field, tone, value, locale) =>
  (field === "costSavings"
    ? savingTone(value, locale)
    : changeTone(tone, value, locale)) ?? "";

/**
 * A cell's classes and styles, each written as one attribute.
 *
 * A cell can need several of either - a nested name cell carries its depth and
 * its verdict edge, a muted figure its tone as well - and an element keeps only
 * the first of two attributes with the same name. Written separately, the second
 * was silently dropped, which is how every nested row lost its coloured edge.
 */
const attributes = ({ classes = [], styles = [] }) => {
  const named = classes.filter(Boolean);
  const styled = styles.filter(Boolean);
  return (
    (named.length ? ` class="${named.join(" ")}"` : "") +
    (styled.length ? ` style="${styled.join("; ")}"` : "")
  );
};

/**
 * The band down the start of a row, carrying the same verdict as its figure.
 *
 * Said twice on purpose (HEA-106): a continuous vertical edge is what a reader
 * scans a list by, where colour on a figure has to be fixated on one row at a
 * time. The colour is ours - interpolated from numbers, never from anything the
 * household typed - so it is written into the attribute directly.
 *
 * An inset shadow rather than a border, because a border on a
 * `border-collapse: collapse` table shifts the column it is added to and the
 * shadow is painted inside the cell it already has.
 */
const edgeOf = (verdict) =>
  verdict ? `box-shadow: inset ${EDGE_WIDTH} 0 0 ${verdict.edge}` : "";

const EDGE_WIDTH = "4px";

export class HeaTableCard extends HeaCard {
  /** @type {Array<object>} set by the subclass. */
  static columns = [];
  /** @type {object} what `sort_by` may name, in the sensor's own vocabulary. */
  static sorts = {};
  static defaultSort = "";

  static cardStyle = TABLE_STYLE;

  setConfig(config) {
    const { sorts } = this.constructor;
    if (config.sort_by !== undefined && !(config.sort_by in sorts)) {
      throw new Error(
        `\`sort_by\` must be one of: ${Object.keys(sorts).join(", ")}`,
      );
    }
    super.setConfig(config);
  }

  /** A table of n devices is nothing like the height of a one-device one. */
  getCardSize() {
    return 3 + Math.ceil((this._result?.devices.length ?? 3) / 2);
  }

  /** The columns to render now - every one, unless a card says otherwise. */
  _columns() {
    return this.constructor.columns;
  }

  /**
   * The columns whose fields the totals row sums - the rendered ones, unless a
   * card lets a household hide some.
   *
   * Hiding a column takes it off the page, not out of the arithmetic: the total's
   * rate is Paid over Energy and its verdict is Saved over Would have paid,
   * whichever of those columns is showing (HEA-338).
   */
  _summedColumns() {
    return this._columns();
  }

  _body(locale) {
    const columns = this._columns();
    const verdict = this._verdictScale();
    return `
      <div class="scroll">
        <table>
          <thead><tr>${columns
            .map((column) => this._heading(column, locale))
            .join("")}</tr></thead>
          <tbody>${this._ranked()
            .map(({ device, depth }) => this._row(device, locale, verdict, depth))
            .join("")}</tbody>
          <tfoot>${this._total(locale, verdict)}</tfoot>
        </table>
      </div>`;
  }

  /**
   * How well each device did, weighted against the rows beside it (HEA-106).
   *
   * Built once per render rather than per cell, because the weighting is
   * relative: a device matters in proportion to the largest contributor *on
   * screen*, so a filtered card weights against what it is showing rather than
   * against a household total it is not claiming to represent.
   *
   * Asked of the card's own computed style for the ground it sits on, which is
   * why this is here and not in the scale: the ramp turns over on a dark theme
   * so the good end stays the highest contrast, and only the element knows.
   */
  _verdictScale() {
    // Nothing at all unless a column asked for it. The band and the tinted
    // figure are one claim said twice, so the band follows the column rather
    // than the table: built on the base alone it appeared down "Where the
    // energy came from", whose rows are kWh by source and have no saving rate
    // to carry a verdict about. Derived from the columns rather than from a
    // second flag a card would have to remember to set, so the two cannot come
    // apart.
    if (!this._columns().some((column) => column.carriesVerdict)) {
      return undefined;
    }
    return verdictScaleFor(this._result?.devices ?? [], {
      dark: drawsOnDark(this),
    });
  }

  /**
   * A column heading, with its unit kept out of the row's uppercasing.
   *
   * `text-transform: uppercase` would render c/kWh as C/KWH - which is not
   * merely shouty, it is the wrong symbol.
   *
   * A column naming a cost concept carries that concept's mark, so Paid means
   * blue here and on the chart above it rather than in one place only
   * (HEA-104). The vocabulary decides which columns those are, from the label
   * they already wear - Device, Energy and the rate get nothing, and a table
   * added later is marked without having to know this happens.
   */
  _heading({ label }, locale) {
    const labels = this._labels;
    // A plain label is a key into the household's own vocabulary (ADR-0018);
    // only the rate column, whose unit follows the currency, builds its own.
    if (typeof label !== "function") {
      return `<th>${swatch(label)}${labels[label]}</th>`;
    }
    const { text, unit } = label(locale, labels);
    return `<th>${text} <span class="unit">${escapeText(unit)}</span></th>`;
  }

  /** Largest first, and by name where two devices tie. */
  _rank(rows) {
    const { sorts, defaultSort } = this.constructor;
    const { field } = sorts[this._config?.sort_by ?? defaultSort];
    return [...rows].sort(
      (left, right) =>
        right[field] - left[field] || left.name.localeCompare(right.name),
    );
  }

  /**
   * The rows to draw, each with how deep it sits.
   *
   * Grouped before ranked, so a device inside a circuit is drawn under *that*
   * circuit rather than wherever its cost puts it. Ranking alone and indenting
   * the children says something false: the reader sees the row above, and the
   * row above is whatever happened to cost a similar amount (HEA-153).
   */
  _ranked() {
    return groupedOf(this._result?.devices ?? [], this._labels, (rows) =>
      this._rank(rows),
    );
  }

  _row(device, locale, verdict, depth) {
    // A subtotal carries the rows beneath it, so it must not be read as one of
    // them: it is the circuit's own meter, and adding it to its children would
    // count that energy twice.
    const kind = device.subtotal ? ' class="subtotal"' : "";
    return `<tr${kind}>${this._columns()
      .map((column) => this._cell(column, device, locale, verdict?.(device), depth))
      .join("")}</tr>`;
  }

  _cell(column, device, locale, verdict, depth) {
    const { field, derive, format, reveal } = column;
    // A device name is the household's own text, so it is escaped rather than
    // trusted; the figures are Intl output and carry no markup.
    if (!format) {
      // How deep, as a property the indent is computed from, so a circuit inside
      // a circuit steps in again rather than lining up with its parent (HEA-218).
      const cell = attributes({
        classes: [depth ? "inside" : ""],
        styles: [depth ? `--depth: ${depth}` : "", edgeOf(verdict)],
      });
      return `<th scope="row"${cell}>${escapeText(device.name)}</th>`;
    }
    const value = derive ? derive(device) : device[field];
    const body = this._revealed(
      format(value, locale),
      reveal?.(device, locale, this._labels),
    );
    return `<td${this._figureAttributes(column, value, verdict, locale)}>${body}</td>`;
  }

  /**
   * A figure's tone, whether it is muted, and its verdict, as one set of
   * attributes.
   *
   * Muted is for a figure that is not money anyone paid - the comparison and
   * the money not received - so it reads as context beside the figures that
   * moved (ADR-0029). Grey rather than a hue of its own, because a second colour
   * on the row would compete with the verdict on Paid.
   */
  _figureAttributes({ field, tone, muted, carriesVerdict }, value, verdict, locale) {
    const judged = carriesVerdict ? this._verdictOn(verdict, locale) : null;
    return (
      attributes({
        classes: [toneOf(field, tone, value, locale), muted ? "muted" : ""],
        styles: [judged?.style],
      }) + (judged ? ` title="${escapeText(judged.title)}"` : "")
    );
  }

  /**
   * A figure with something a reader can ask for, without a second column.
   *
   * Focusable rather than hover-only: a dashboard is read on a phone as much as
   * a desktop, and a tap gives a `tabindex` element focus where it can never
   * produce a hover. The whole of it is also in the label, so a screen reader is
   * told without having to interact at all (HEA-198).
   *
   * No state is kept, deliberately. These cards re-render from a string on every
   * update, so anything toggled in JavaScript would be lost mid-read; `:hover`
   * and `:focus` survive that because the browser owns them.
   */
  _revealed(shown, extra) {
    if (!extra) return shown;
    return (
      `<span class="reveal" tabindex="0" aria-label="${escapeText(extra.label)}">` +
      `${shown}<span class="revealed" aria-hidden="true">${escapeText(extra.text)}</span>` +
      "</span>"
    );
  }

  _total(locale, verdict) {
    const totals = this._sumOfShown();
    // The household's own verdict, on the same scale as the rows above it. Its
    // weight lands at the ceiling because the total outspends every device in
    // it, which is right: the summary line is the one row always worth reading.
    const overall = verdict?.(totals);
    const cells = this._columns()
      .map((column) => {
        const { field, derive, format } = column;
        if (!format) {
          const edge = attributes({ styles: [edgeOf(overall)] });
          return `<th scope="row"${edge}>${this._labels.total}</th>`;
        }
        // Derived from the summed fields, never from the rows' own derived
        // values: a table's rate is what the period came to overall.
        const value = derive ? derive(totals) : totals[field];
        // Through the same verdict as every row above it. Rendered plain, the
        // total was the one uncoloured figure in a coloured column (HEA-99).
        const cell = this._figureAttributes(column, value, overall, locale);
        return `<td${cell}>${format(value, locale)}</td>`;
      })
      .join("");
    return `<tr>${cells}</tr>`;
  }

  /**
   * The colour a verdict paints its figure, and the rate stated in words.
   *
   * Both, never colour alone. The two figures this rate is derived from sit on
   * the same row, so the colour already saves a division rather than carrying
   * something unavailable otherwise - and the `title` states it outright for a
   * reader who would rather not take a hue's word for it.
   */
  _verdictOn(verdict, locale) {
    if (!verdict) return null;
    return {
      style: `color: ${verdict.text}`,
      title: verdictSentence(verdict.rate, this._labels, locale),
    };
  }

  /**
   * The total of the rows on screen, not of the house.
   *
   * With no filter these are the same thing - the allocations sum to the real
   * cost (ADR-0002) - but a filtered card must add up to what it is showing.
   */
  _sumOfShown() {
    // A Set because two columns may want the same field - a change column and
    // the column it is a change in - and a field summed twice is doubled.
    const summed = [
      ...new Set(
        this._summedColumns().flatMap(({ field, fields, derive, format }) => {
          if (!format) return [];
          // A derived column sums the fields it names, if it names any;
          // otherwise it is a ratio and is derived again from the sums.
          if (derive) return fields ?? [];
          return field ? [field] : [];
        }),
      ),
    ];
    // The leaves, never the rows as drawn. A container is shown at what its own
    // meter reads, which already contains the rows beneath it, so adding the
    // table's visible rows would count a circuit's energy twice over - the one
    // error ADR-0002 will not trade for anything.
    const rows = leavesOf(this._result?.devices ?? [], this._labels);
    // How each field is read for summing. A column may say, because a figure a
    // row does not carry is not always nothing: a cost range absent from a row
    // whose cost is exact still contributes that cost to the total's range.
    const read = Object.fromEntries(
      this._summedColumns().flatMap(({ fields, field, readField }) =>
        readField ? (fields ?? [field]).map((name) => [name, readField]) : [],
      ),
    );
    const sum = (of) =>
      rows.reduce(
        (totals, device) => {
          for (const field of summed) {
            const row = of(device);
            totals[field] += read[field] ? read[field](row, field) : row[field];
          }
          return totals;
        },
        Object.fromEntries(summed.map((field) => [field, 0])),
      );

    const totals = sum((device) => device);
    // The earlier period's sub-total, on the same fields, so a change column
    // derives its total from sums the way the rate column does - the table used
    // to leave it blank because nothing here could reach a nested field.
    //
    // Only when every row has an earlier self. Summing just the rows that do
    // would leave a Total that disagrees with the column above it, and a change
    // that does not reconcile is worse than no change at all (HEA-99).
    if (rows.length > 0 && rows.every((row) => row.before)) {
      totals.before = sum((device) => device.before);
    }
    return totals;
  }
}

/** The ordering dropdown, built from the same table the card validates against. */
export const sortSchemaFor = (sorts, labels) => [
  {
    name: "sort_by",
    selector: {
      select: {
        mode: "dropdown",
        options: Object.entries(sorts).map(([value, { label }]) => ({
          value,
          label: labels[label],
        })),
      },
    },
  },
];
