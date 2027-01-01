/**
 * Payback: what the installation cost, against what it has recovered (HEA-242).
 *
 * The integration works it out from what the household entered, a cost, a
 * grant or a rebate at a time, and from what the installation saved each month
 * against the current plan, or the plan marked as the one it would be on
 * without it (HEA-341). This card leads with when it pays for itself, or with
 * how much is recovered while there is no date, then shows spent, recovered and
 * what is left, what recovered is made of, and a chart of the two totals over
 * its life, so a battery bought later shows as a step that starts the climb
 * again. Where there is a projected date, the chart carries on to it, dashed.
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
  formatMonth,
  formatPercent,
  formatPeriod,
  formatYears,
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

/** A line from the integration, as the chart takes its points. */
const pointsOf = (line) => line.map(([day, total]) => [dayOf(day).getTime(), total]);

const DAY_MS = 24 * 60 * 60 * 1000;
const YEAR_MS = 365.25 * DAY_MS;

/** Past this many years, the time axis is marked by the year alone. */
const YEARS_MARKED_BY_MONTH = 3;

/** What the chart draws beside the two lines: markers, never a total. */
const TODAY = "today";
const MEETING = "meeting";

/** The id of a line's dashed part, beyond today. */
const aheadOf = (series) => `${series.id}_ahead`;

/** What introduces the day it pays for itself, by the outlook it goes with. */
const DATED = {
  paid_back: "payback_paid_back",
  projected: "payback_projected",
};

/** Why there is no such day, by the outlook the integration gives. */
const UNDATED = {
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
    .lead { margin-bottom: var(--hea-space-l); }
    .lead .what, .lead .after, .share .of { color: var(--secondary-text-color); }
    .lead .answer {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      column-gap: var(--hea-space-m);
    }
    .lead .when { font-size: 2em; font-weight: 500; line-height: 1.25; }
    .bar {
      height: 8px;
      margin: var(--hea-space-m) 0 var(--hea-space-s);
      border-radius: 4px;
      overflow: hidden;
      background: color-mix(in srgb, var(${SAVED.variable}, ${SAVED.fallback}) 20%, transparent);
    }
    .bar > div {
      height: 100%;
      border-radius: 4px;
      background: var(${SAVED.variable}, ${SAVED.fallback});
    }
    .share {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      column-gap: var(--hea-space-m);
      font-size: 0.9em;
    }
    .share .of { margin-left: auto; }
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
    .outlook { margin: var(--hea-space-s) 0 0; }
    .notes {
      margin: var(--hea-space-m) 0 0;
      padding-left: var(--hea-space-l);
      color: var(--secondary-text-color);
      font-size: 0.85em;
    }
    ha-chart-base { margin-top: var(--hea-space-m); }
  `;

  /** The date, the figures, and a chart. */
  getCardSize() {
    return 10;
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
      ${this._lead(money)}
      ${this._figures(money)}
      ${this._estimate()}
      ${this._noteList(this._unpricedNotes(money))}
      ${super._body(locale)}`;
  }

  /** The household's currency, which is the integration's to say. */
  _money(locale) {
    return { ...locale, currency: this._payback?.currency ?? locale.currency };
  }

  /**
   * When it pays for itself, and how much of the cost is recovered.
   *
   * Nothing where grants covered the whole cost: there is no share of nothing.
   */
  _lead(money) {
    const { spent, recovered, outlook, payback_day: day } = this._payback;
    if (spent <= 0) return "";
    const labels = this._labels;
    const share = recovered / spent;
    // Rounded down, so the whole cost is never said to be recovered early.
    const percent = formatPercent(Math.floor(share * 100) / 100, money);
    const dated = Boolean(day && DATED[outlook]);
    // Said here only beside a date: without one, the share is what leads.
    const beside = dated ? fill(labels.payback_share, { share: percent }) : "";
    const filled = Math.min(100, Math.max(0, share * 100));
    const of = fill(labels.payback_of, {
      recovered: formatMoney(recovered, money),
      spent: formatMoney(spent, money),
    });
    return `
      <div class="lead">
        ${dated ? this._dated(money) : this._undated(percent, money)}
        <div class="bar" aria-hidden="true"><div style="width: ${filled}%"></div></div>
        <div class="share">
          <span>${escapeText(beside)}</span>
          <span class="of">${escapeText(of)}</span>
        </div>
      </div>`;
  }

  /** The month it pays for itself, and how long after the first purchase. */
  _dated(money) {
    const { start, outlook, payback_day: payback } = this._payback;
    const day = dayOf(payback);
    const years = formatYears((day - dayOf(start)) / YEAR_MS, money);
    return `
      <div class="what">${escapeText(this._labels[DATED[outlook]])}</div>
      ${this._answer(formatMonth(day, money), fill(this._labels.payback_after, { years }))}`;
  }

  /** How much is recovered, and why there is no date. */
  _undated(percent, money) {
    const why = this._whyUndated(money);
    const answer = this._answer(percent, this._labels.payback_so_far);
    return why ? `${answer}<p class="outlook">${escapeText(why)}</p>` : answer;
  }

  _answer(when, after) {
    return `
      <div class="answer">
        <span class="when">${escapeText(when)}</span>
        <span class="after">${escapeText(after)}</span>
      </div>`;
  }

  _whyUndated(money) {
    const { outlook, projection_from: from } = this._payback;
    return fill(this._labels[UNDATED[outlook]] ?? "", {
      day: from ? formatDate(dayOf(from), money) : "",
    });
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
    const recovered = pointsOf(payback.recovered_line);
    const fromNothing = recovered.length && recovered[0][0] <= start ? [] : [[start, 0]];
    return [
      this._lineSeries(SERIES.spent, pointsOf(payback.spent_line), today),
      this._lineSeries(SERIES.recovered, [...fromNothing, ...recovered], today),
      ...this._aheadSeries(),
    ];
  }

  /**
   * Both lines carried on to the day they meet, with today and that day marked.
   *
   * Nothing where there is no projected day. Spent holds level, because a cost
   * still to come is one nobody has entered.
   */
  _aheadSeries() {
    const ahead = pointsOf(this._payback.projected_line ?? []);
    if (!ahead.length) return [];
    const { spent } = this._payback;
    const [today] = ahead[0];
    const [meeting] = ahead.at(-1);
    return [
      this._dashedSeries(SERIES.spent, [
        [today, spent],
        [meeting, spent],
      ]),
      this._dashedSeries(SERIES.recovered, ahead),
      this._todaySeries(today, meeting),
      this._meetingSeries(meeting),
    ];
  }

  _dashedSeries(series, data) {
    return {
      id: aheadOf(series),
      name: this._labels[series.name],
      type: "line",
      symbol: "none",
      lineStyle: { width: 2, type: "dashed" },
      itemStyle: { color: this._colour(series) },
      data,
    };
  }

  /**
   * A dotted line through today, named at its head.
   *
   * At its foot instead when the lines meet soon after, and no higher than
   * spent: the meeting is named just above that, and the two would overlap.
   */
  _todaySeries(today, meeting) {
    const { spent } = this._payback;
    const start = dayOf(this._payback.start).getTime();
    const color = this._colour({ variable: "--secondary-text-color", fallback: "#727272" });
    const crowded = (today - start) / (meeting - start) > 0.6;
    const label = {
      show: true,
      formatter: this._labels.payback_today,
      position: crowded ? "left" : "right",
      offset: crowded ? [0, -10] : [0, 0],
      color,
      fontSize: 12,
    };
    return {
      id: TODAY,
      name: this._labels.payback_today,
      type: "line",
      symbol: "circle",
      symbolSize: 1,
      silent: true,
      lineStyle: { width: 1, type: "dotted", color },
      itemStyle: { color },
      data: [
        { value: [today, 0], ...(crowded ? { label } : {}) },
        crowded ? { value: [today, spent] } : { value: [today, spent * 1.1], label },
      ],
    };
  }

  /** The point where recovered reaches spent, with its month. */
  _meetingSeries(meeting) {
    return {
      id: MEETING,
      name: this._labels.payback_projected,
      type: "line",
      symbol: "circle",
      symbolSize: 11,
      silent: true,
      itemStyle: { color: this._colour(SERIES.recovered) },
      data: [
        {
          value: [meeting, this._payback.spent],
          label: {
            show: true,
            formatter: formatMonth(new Date(meeting), this._chartLocale(), "short"),
            position: "top",
            align: "right",
            distance: 8,
            color: this._colour({ variable: "--primary-text-color", fallback: "#212121" }),
            fontSize: 12,
            fontWeight: 500,
          },
        },
      ],
    };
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

  /**
   * From the first purchase to the day the lines meet, or to today.
   *
   * A January is named by its year, since payback runs over years and a month
   * alone does not say which.
   */
  _timeAxis({ language }) {
    const min = dayOf(this._payback.start).getTime();
    const ahead = pointsOf(this._payback.projected_line ?? []);
    const last = ahead.length ? ahead.at(-1)[0] : Date.now();
    const byYear = last - min > YEARS_MARKED_BY_MONTH * YEAR_MS;
    const named = (date, options) => new Intl.DateTimeFormat(language, options).format(date);
    return {
      type: "time",
      min,
      // A little past the end, so the meeting point is not cut in half.
      max: last + (last - min) * 0.03,
      ...(byYear ? { minInterval: 365 * DAY_MS } : {}),
      axisLabel: {
        hideOverlap: true,
        rich: { year: { fontWeight: "bold" } },
        formatter: (value) => {
          const date = new Date(value);
          if (date.getDate() !== 1) return named(date, { month: "short", day: "numeric" });
          if (date.getMonth() !== 0) return named(date, { month: "short" });
          return `{year|${date.getFullYear()}}`;
        },
      },
    };
  }

  _options(locale) {
    const money = this._money(locale);
    return {
      xAxis: this._timeAxis(locale),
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
          secondaryIds: [aheadOf(series), ...(series === SERIES.recovered ? [MEETING] : [])],
          name: this._labels[series.name],
          itemStyle: { color: this._colour(series) },
        })),
      },
    };
  }

  /**
   * The day hovered, and both totals on it.
   *
   * Each total once, by its last point on the day: the solid and dashed lines
   * both have one today, and a rebate still to come has one before it is paid
   * and one after.
   */
  _tooltipFor(params, money) {
    const totals = new Map();
    for (const param of Array.isArray(params) ? params : [params]) {
      if (param.seriesId === TODAY || param.seriesId === MEETING) continue;
      totals.set(param.seriesName, param);
    }
    if (!totals.size) return undefined;
    const hovered = [...totals.values()];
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
