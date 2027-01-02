/**
 * Every saved bill's check, side by side (HEA-336, ADR-0049).
 *
 * The integration checks each bill the household entered against what it
 * charged for the bill's dates, afresh, as reopening the bill does. This card
 * lays the checks out as a table: a column per bill, newest first, and a row per
 * figure, so reading along a row shows whether a figure has stayed close bill
 * after bill. Each cell is how far apart the two figures are, with both behind
 * it on tap, and a figure outside the tolerance is marked in words as well as
 * colour.
 *
 * Read-only. Bills are added and changed where they live, in the integration's
 * own settings, because a card cannot robustly open those (HEA-295).
 *
 * The page's period does not apply: a bill carries its own dates, so the card
 * asks once and shows no period under itself.
 */

import { HeaCard, registerCard } from "./hea-card-base.js";
import {
  escapeText,
  formatDate,
  formatEnergy,
  formatMoney,
  formatPeriod,
  formatRate,
  rateUnit,
} from "./hea-format.js";
import { fill, loadLabels } from "./hea-labels.js";
import { TABLE_STYLE } from "./hea-table-card.js";

export const TAG = "hea-bills-card";
const CHECK_BILLS = "home_energy_advisor/check_bills";

const NO_FIGURE = "-";

/** A day as the integration names it, at the household's local midnight. */
const dayOf = (iso) => new Date(`${iso}T00:00`);

const datesOf = (bill, locale) =>
  formatPeriod({ start: dayOf(bill.first_day), end: dayOf(bill.last_day) }, locale);

/** A figure's row, the same in every bill: the figure, and its period if any. */
const keyOf = ({ figure, period }) => (period == null ? figure : `${figure}:${period}`);

/** What each figure without a period is called, by its key. */
const WHOLE = {
  energy: "bills_energy",
  price: "bills_price",
  daily: "bills_daily",
  total: "bills_total",
  export_energy: "bills_export_energy",
  export_price: "bills_export_price",
  export_credit: "bills_export_credit",
};

/** A daily charge to the hundredth of a cent, which is how plans quote it. */
const dailyMoney = (value, { language, currency }) =>
  new Intl.NumberFormat(language, {
    ...(currency ? { style: "currency", currency } : {}),
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(value);

/** How far apart, signed and to a tenth of a percent, as the bill's form shows it. */
const formatApart = (difference, { language }) =>
  new Intl.NumberFormat(language, {
    style: "percent",
    signDisplay: "exceptZero",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(difference);

/** Why a bill could not be checked, by what the integration says. */
const UNCHECKED = {
  no_current_plan: "bills_no_current_plan",
  no_price: "bills_no_price",
  no_daily_charge: "bills_no_daily_charge",
};

class HeaBillsCard extends HeaCard {
  static titleKey = "title_bills";

  static cardStyle = `${TABLE_STYLE}
    /* As wide as the figures, not the card, as the plans table is: with one
       bill, they sat a screen away from their labels (HEA-352). Never so narrow
       that the two figures a tap opens, to the left of theirs, are cut off. */
    .scroll { width: fit-content; min-width: min(24em, 100%); max-width: 100%; }
    /* Beyond the tolerance: the warning colour, never the loss colour, because
       a figure HEA charged high is no more bad news than one it charged low. */
    td.out { color: var(--warning-color, #ffa600); }
    .mark { margin-left: 2px; font-weight: 600; }
    .notes {
      margin: var(--hea-space-m) 0 0;
      padding-left: var(--hea-space-l);
      color: var(--secondary-text-color);
      font-size: 0.85em;
    }
    .tolerance {
      margin: var(--hea-space-m) 0 0;
      color: var(--secondary-text-color);
      font-size: 0.8em;
    }
  `;

  /** A handful of figures for a handful of bills, and their notes. */
  getCardSize() {
    return 5;
  }

  /**
   * Every bill's check, asked for once.
   *
   * Not again when the period changes: no bill depends on it, and each check
   * reads statistics for the whole of its dates.
   */
  async _fetch() {
    if (!this._hass || this._asked) return;
    this._asked = true;
    const request = ++this._request;
    await loadLabels(this._hass);
    try {
      const checked = await this._hass.callWS({ type: CHECK_BILLS });
      if (request !== this._request) return;
      this._checked = checked;
      this._state = checked?.bills?.length ? "ready" : "empty";
    } catch (error) {
      if (request !== this._request) return;
      this._state = "error";
      console.error(`${this.localName}: could not check the bills`, error);
    }
    this._render();
  }

  _content(locale) {
    if (this._state === "empty") {
      return `<p class="message">${this._labels.bills_none}</p>`;
    }
    return super._content(locale);
  }

  /** No period: each bill names its own dates. */
  _caption() {
    return "";
  }

  _body(locale) {
    const bills = this._checked?.bills ?? [];
    if (!bills.length) return "";
    const money = { ...locale, currency: this._checked.currency ?? locale.currency };
    const rows = this._rows(bills);
    const notes = bills.flatMap((bill) => this._notes(bill, money));
    return `
      <div class="scroll">
        <table>
          <thead><tr><th></th>${bills
            .map((bill) => `<th>${escapeText(datesOf(bill, locale))}</th>`)
            .join("")}</tr></thead>
          <tbody>${rows
            .map(
              ({ key, name }) =>
                `<tr><th scope="row">${escapeText(name)}</th>${bills
                  .map((bill) => this._cell(bill, key, money))
                  .join("")}</tr>`,
            )
            .join("")}</tbody>
        </table>
      </div>
      ${this._noteList(notes)}
      <p class="tolerance">${this._labels.bills_tolerance}</p>`;
  }

  _noteList(notes) {
    if (!notes.length) return "";
    const items = notes.map((note) => "<li>" + note + "</li>").join("");
    return '<ul class="notes">' + items + "</ul>";
  }

  /**
   * Every figure any bill has, in the order the newest bill gives them, then
   * those only an older one has, in its order.
   */
  _rows(bills) {
    const rows = new Map();
    for (const bill of bills) {
      for (const figure of bill.figures) {
        const key = keyOf(figure);
        if (!rows.has(key)) rows.set(key, { key, name: this._name(figure) });
      }
    }
    return [...rows.values()];
  }

  _name({ figure, period }) {
    const labels = this._labels;
    if (period == null) return labels[WHOLE[figure]] ?? figure;
    const template =
      figure === "price" ? labels.bills_period_price : labels.bills_period_energy;
    return fill(template, { period });
  }

  _cell(bill, key, locale) {
    const figure = bill.figures.find((candidate) => keyOf(candidate) === key);
    const where = `data-figure="${escapeText(key)}" data-bill="${escapeText(bill.id)}"`;
    if (figure?.difference == null) return `<td ${where}>${NO_FIGURE}</td>`;
    const apart = formatApart(figure.difference, locale);
    const both = fill(this._labels.bills_both, {
      bill: this._value(figure, figure.bill, locale),
      charged: this._value(figure, figure.charged, locale),
    });
    const out = figure.verdict !== "agrees";
    const said = figure.verdict === "hea_low" ? this._labels.bills_low : this._labels.bills_high;
    const label = apart + ": " + both + (out ? ". " + said : "");
    return (
      `<td ${where}${out ? ' class="out"' : ""}>` +
      `<span class="reveal" tabindex="0" aria-label="${escapeText(label)}">` +
      `<span class="apart">${escapeText(apart)}</span>` +
      (out ? '<span class="mark" aria-hidden="true">!</span>' : "") +
      `<span class="revealed" aria-hidden="true">${escapeText(both)}</span>` +
      "</span></td>"
    );
  }

  /** A figure as the bill would print it, in its own unit. */
  _value({ figure }, value, locale) {
    switch (figure) {
      case "energy":
      case "export_energy":
        return formatEnergy(value, locale);
      case "price":
      case "export_price":
        return `${formatRate(value, locale)} ${rateUnit(locale)}`;
      case "daily":
        return fill(this._labels.bills_per_day, { amount: dailyMoney(value, locale) });
      default:
        return formatMoney(value, locale);
    }
  }

  /** What a bill's check says beyond its figures, each naming the bill. */
  _notes(bill, locale) {
    const labels = this._labels;
    const named = escapeText(datesOf(bill, locale));
    const notes = [];
    if (bill.unchecked) {
      notes.push(
        fill(labels[UNCHECKED[bill.unchecked]] ?? labels.bills_no_current_plan, {
          bill: named,
          entities: escapeText(bill.no_price_entities.join(", ")),
        }),
      );
    }
    for (const change of bill.price_changes) {
      notes.push(
        fill(labels.bills_price_changed, {
          bill: named,
          period: escapeText(change.period ?? labels.bills_energy),
          day: escapeText(formatDate(dayOf(change.day), locale)),
        }),
      );
    }
    if (bill.left_out.length) notes.push(fill(labels.bills_left_out, { bill: named }));
    return notes;
  }
}

export const register = () => {
  registerCard(TAG, HeaBillsCard, {
    name: "Home Energy Advisor: Bills",
    description: "Each bill you entered, checked against what was charged for its dates.",
  });
};

register();
