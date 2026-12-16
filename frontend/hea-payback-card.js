/**
 * Payback: what the installation cost, against what it has recovered (HEA-242).
 *
 * The integration works it out from what the household entered, a cost, a
 * grant or a rebate at a time, and from what the installation saved each month
 * against the current plan, or the plan marked as the one it would be on
 * without it (HEA-341). This card
 * shows spent, recovered and what is left, what recovered is made of, where
 * the installation stands on paying for itself, and a chart of the two totals
 * over its life, so a battery bought later shows as a step that starts the
 * climb again.
 *
 * Read-only. Costs are added and corrected where they live, in the
 * integration's own settings, because a card cannot robustly open those
 * (HEA-295).
 *
 * The page's period does not apply: payback covers the installation's whole
 * life, so the card asks once and shows no period under itself.
 */

import { registerCard } from "./hea-card-base.js";
import { HeaChartCard } from "./hea-chart-card.js";
import { PAID, SAVED } from "./hea-concepts.js";
import {
  currencyLabel,
  escapeText,
  formatAxisMoney,
  formatDate,
  formatMoney,
  formatPeriod,
} from "./hea-format.js";
import { fill, loadLabels } from "./hea-labels.js";
import { tooltipHeading, tooltipKeyedRow } from "./hea-tooltip.js";

export const TAG = "hea-payback-card";
const PAYBACK = "home_energy_advisor/payback";

/** The two lines, each in the colour of the concept it is closest to. */
const SERIES = {
  spent: { id: "spent", name: "payback_spent", ...PAID },
  recovered: { id: "recovered", name: "payback_recovered", ...SAVED },
};

/** A day as the integration names it, at the household's local midnight. */
const dayOf = (iso) => new Date(`${iso}T00:00`);

/** Where it stands, by the outlook the integration gives. */
const OUTLOOK = {
  paid_back: "payback_paid_back",
  projected: "payback_projected",
  not_on_course: "payback_not_on_course",
  too_soon: "payback_too_soon",
  unpriced: "payback_unpriced_year",
};

/** Why months could not be counted, by what the integration says. */
const UNPRICED = {
  no_plan: "payback_no_plan",
  no_data: "payback_no_data",
  not_priced: "payback_not_priced",
};

class HeaPaybackCard extends HeaChartCard {
  static titleKey = "title_payback";

  static cardStyle = `${HeaChartCard.cardStyle}
    .figures { display: flex; flex-direction: column; gap: var(--hea-space-s); }
    .line {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: var(--hea-space-m);
    }
    .label { color: var(--secondary-text-color); }
    .value { white-space: nowrap; }
    .part { padding-left: var(--hea-space-l); font-size: 0.9em; }
    .remaining {
      margin-top: var(--hea-space-s);
      padding-top: var(--hea-space-s);
      border-top: 1px solid var(--divider-color);
      font-weight: 500;
    }
    .remaining .value { font-size: 1.4em; }
    .outlook { margin: var(--hea-space-m) 0 0; }
    .notes {
      margin: var(--hea-space-m) 0 0;
      padding-left: var(--hea-space-l);
      color: var(--secondary-text-color);
      font-size: 0.85em;
    }
    ha-chart-base { margin-top: var(--hea-space-m); }
  `;

  /** The figures, a sentence or two, and a chart. */
  getCardSize() {
    return 9;
  }

  /**
   * Payback, asked for once.
   *
   * Not again when the period changes: nothing here depends on it, and the
   * answer reads a month of statistics at a time back to the installation's
   * first day.
   */
  async _fetch() {
    if (!this._hass || this._asked) return;
    this._asked = true;
    const request = ++this._request;
    await loadLabels(this._hass);
    try {
      const payback = await this._hass.callWS({ type: PAYBACK });
      if (request !== this._request) return;
      this._payback = payback;
      this._state = payback?.start ? "ready" : "empty";
    } catch (error) {
      if (request !== this._request) return;
      this._state = "error";
      console.error(`${this.localName}: could not work out payback`, error);
    }
    this._render();
  }

  _content(locale) {
    if (this._state === "empty") {
      return `<p class="message">${this._labels.payback_none}</p>`;
    }
    return super._content(locale);
  }

  /** No period: payback covers the installation's whole life. */
  _caption() {
    return "";
  }

  _isEmpty() {
    return !this._payback?.spent_line?.length;
  }

  _body(locale) {
    if (!this._payback) return "";
    const money = this._money(locale);
    return `
      ${this._figures(money)}
      <p class="outlook">${escapeText(this._outlook(money))}</p>
      ${this._estimate()}
      ${this._noteList(this._unpricedNotes(money))}
      ${super._body(locale)}`;
  }

  /** The household's currency, which is the integration's to say. */
  _money(locale) {
    return { ...locale, currency: this._payback?.currency ?? locale.currency };
  }

  _figures(money) {
    const payback = this._payback;
    const labels = this._labels;
    const remaining = payback.spent - payback.recovered;
    const parts = [
      ["saved", labels.payback_saved, payback.saved],
      ...(payback.typed_day
        ? [
            [
              "typed",
              fill(labels.payback_typed, { day: formatDate(dayOf(payback.typed_day), money) }),
              payback.typed,
            ],
          ]
        : []),
      ...(payback.rebates_paid ? [["rebates_paid", labels.payback_rebates, payback.rebates_paid]] : []),
    ];
    // The current plan where none is marked, said as what it is (HEA-341).
    const measure = payback.plan_current
      ? labels.payback_against_current
      : fill(labels.payback_against, { plan: payback.plan });
    const against = payback.plan ? `<div class="hint">${escapeText(measure)}</div>` : "";
    return `
      <div class="figures">
        ${this._line("line", "spent", labels.payback_spent, payback.spent, money)}
        ${this._line("line", "recovered", labels.payback_recovered, payback.recovered, money)}
        ${parts
          .map(([key, label, value]) => this._line("line part", key, label, value, money))
          .join("")}
        ${this._line(
          `line remaining${remaining < 0 ? " gain" : ""}`,
          "remaining",
          remaining < 0 ? labels.payback_beyond : labels.payback_to_recover,
          Math.abs(remaining),
          money,
        )}
      </div>
      ${against}`;
  }

  _line(kind, key, label, value, money) {
    return `
      <div class="${kind}">
        <span class="label">${escapeText(label)}</span>
        <span class="value" data-figure="${key}">${formatMoney(value, money)}</span>
      </div>`;
  }

  /** Where the installation stands on paying for itself, in a sentence. */
  _outlook(money) {
    const { outlook, payback_day: payback, projection_from: from } = this._payback;
    const template = this._labels[OUTLOOK[outlook]] ?? "";
    const day = payback ?? from;
    return fill(template, { day: day ? formatDate(dayOf(day), money) : "" });
  }

  /** What a projected day rests on, said only beside one. */
  _estimate() {
    if (this._payback.outlook !== "projected") return "";
    return `<div class="hint">${escapeText(this._labels.payback_estimate)}</div>`;
  }

  /**
   * Why months could not be counted, once for each reason.
   *
   * A missing plan is the same answer for every month, so it is said once;
   * the others name the months they cover, from the first to the last.
   */
  _unpricedNotes(money) {
    const byReason = new Map();
    for (const month of this._payback.unpriced ?? []) {
      const seen = byReason.get(month.why);
      byReason.set(month.why, {
        first: seen?.first ?? month.first_day,
        last: month.last_day,
      });
    }
    return [...byReason.entries()].map(([why, { first, last }]) =>
      fill(this._labels[UNPRICED[why]] ?? this._labels.payback_not_priced, {
        period: formatPeriod({ start: dayOf(first), end: dayOf(last) }, money),
      }),
    );
  }

  _noteList(notes) {
    if (!notes.length) return "";
    const items = notes.map((note) => "<li>" + escapeText(note) + "</li>").join("");
    return '<ul class="notes">' + items + "</ul>";
  }

  _chartMarkup() {
    return `<ha-chart-base chart-type="line"></ha-chart-base>`;
  }

  /**
   * Spent and recovered as running totals, each a step at every event.
   *
   * Steps rather than slopes, because each total changes on a day and holds
   * until the next: a slope between a purchase and a grant would draw money
   * spent that never was. Recovered starts at nothing on the first day, so the
   * two lines begin together, and both run on to today.
   */
  _series() {
    const payback = this._payback;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = dayOf(payback.start).getTime();
    const points = (line) => line.map(([day, total]) => [dayOf(day).getTime(), total]);
    const recovered = points(payback.recovered_line);
    const fromNothing = recovered.length && recovered[0][0] <= start ? [] : [[start, 0]];
    return [
      this._lineSeries(SERIES.spent, points(payback.spent_line), today),
      this._lineSeries(SERIES.recovered, [...fromNothing, ...recovered], today),
    ];
  }

  _lineSeries(series, data, today) {
    const last = data.at(-1);
    const end = Math.max(today.getTime(), last[0]);
    return {
      id: series.id,
      name: this._labels[series.name],
      type: "line",
      step: "end",
      symbol: "none",
      lineStyle: { width: 2 },
      itemStyle: { color: this._colour(series) },
      data: [...data, [end, last[1]]],
    };
  }

  _options(locale) {
    const money = this._money(locale);
    return {
      xAxis: { type: "time" },
      // Home Assistant's own grid, as the cost-over-time chart uses.
      grid: { top: 15, bottom: 0, left: 1, right: 1, containLabel: true },
      yAxis: {
        type: "value",
        name: currencyLabel(money),
        nameGap: 2,
        nameTextStyle: { align: "left" },
        splitNumber: 5,
        splitLine: { show: true },
        axisLabel: {
          formatter: (value) => formatAxisMoney(value, money),
          hideOverlap: true,
        },
      },
      tooltip: {
        trigger: "axis",
        formatter: (params) => this._tooltipFor(params, money),
      },
      legend: {
        show: true,
        type: "custom",
        data: [SERIES.spent, SERIES.recovered].map((series) => ({
          id: series.id,
          name: this._labels[series.name],
          itemStyle: { color: this._colour(series) },
        })),
      },
    };
  }

  /** The day hovered, and both totals on it. */
  _tooltipFor(params, money) {
    const hovered = Array.isArray(params) ? params : [params];
    if (!hovered.length) return undefined;
    const box = document.createElement("div");
    box.append(tooltipHeading(formatDate(new Date(hovered[0].value[0]), money)));
    for (const param of hovered) {
      box.append(
        tooltipKeyedRow(param.color, param.seriesName, formatMoney(param.value[1], money)),
      );
    }
    return box;
  }
}

export const register = () => {
  registerCard(TAG, HeaPaybackCard, {
    name: "Home Energy Advisor: Payback",
    description:
      "What your installation cost, against what it has recovered, and when it pays for itself.",
  });
};

register();
