"""A bill checked against what Home Energy Advisor charged for its dates (ADR-0049).

What was charged is read as the plan comparison prices the current plan: each
interval kept at the price it was charged, placed in one of the bill's periods
by the band the plan the household was on gives it by the clock, whatever its
recorded price. A band goes by its named price, or by its price where it has no
name, so bands charging the same price are one period, as a bill prints them.

Where the current plan cannot be priced, the check says why rather than
comparing the bill with nothing.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal
from enum import StrEnum
from typing import TYPE_CHECKING, Any

from homeassistant.components.websocket_api import async_register_command
from homeassistant.components.websocket_api.decorators import (
    async_response,
    websocket_command,
)
from homeassistant.const import CONF_NAME
from homeassistant.util import dt as dt_util

from .const import (
    CONF_BILL_DAYS,
    CONF_BILL_EXPORT_CREDIT,
    CONF_BILL_EXPORT_KWH,
    CONF_BILL_FIRST_DAY,
    CONF_BILL_FIXED,
    CONF_BILL_LINE_AMOUNT,
    CONF_BILL_LINE_KWH,
    CONF_BILL_LINES,
    CONF_BILL_TAXES,
    CONF_BILL_TOTAL,
    CONF_CURRENCY,
    CONF_PERIOD_FROM,
    CONF_PERIOD_PLAN,
    CONF_PLAN_PERIODS,
    DEFAULT_CURRENCY,
    DOMAIN,
    SUBENTRY_TYPE_BILL,
)
from .current_plan import current_plan_of
from .engine.bill_check import (
    Bill,
    BillCheck,
    BillLine,
    Charged,
    ChargedHour,
    Comparison,
    Verdict,
    check_bill,
)
from .plan_comparison import CurrentPlanCharges, async_current_plan_charges
from .tariff_plans import plans_of

if TYPE_CHECKING:
    from collections.abc import Mapping, Sequence
    from datetime import datetime

    from homeassistant.components.websocket_api.connection import ActiveConnection
    from homeassistant.config_entries import ConfigEntry, ConfigSubentry
    from homeassistant.core import HomeAssistant

    from .engine.plan_pricing import Band

CHECK_BILLS = f"{DOMAIN}/check_bills"
_REGISTERED = f"{DOMAIN}_check_bills_registered"


class Unchecked(StrEnum):
    """Why a bill could not be checked."""

    NO_CURRENT_PLAN = "no_current_plan"
    NO_PRICE = "no_price"
    NO_DAILY_CHARGE = "no_daily_charge"


@dataclass(frozen=True)
class BillResult:
    """A bill's check, or why there is none, and the stretches left out of it.

    `no_price_entities` names the price sensors with nothing to price some hours
    at, where that is why. `left_out` is each stretch of the bill's dates with no
    data, which was not charged, so a check reading low there is told why.
    """

    check: BillCheck | None
    unchecked: Unchecked | None = None
    no_price_entities: tuple[str, ...] = ()
    left_out: tuple[tuple[datetime, datetime], ...] = ()


async def async_check_bill(
    hass: HomeAssistant,
    entry: ConfigEntry,
    start: datetime,
    end: datetime,
    bill: Bill,
) -> BillResult:
    """Check a bill for the dates from `start` to `end`."""
    charges = await async_current_plan_charges(hass, entry, start, end)
    if charges is None:
        return BillResult(None, Unchecked.NO_CURRENT_PLAN)
    if charges.daily_charge_missing:
        return BillResult(None, Unchecked.NO_DAILY_CHARGE, left_out=charges.left_out)
    if not charges.priced:
        return BillResult(None, Unchecked.NO_PRICE, charges.no_price, charges.left_out)
    return BillResult(check_bill(bill, _charged(charges)), left_out=charges.left_out)


def period_of(band: Band | None) -> str | None:
    """The bill period a band charges in: its named price, or its price."""
    if band is None:
        return None
    return band.name or format(band.import_price.normalize(), "f")


def _charged(charges: CurrentPlanCharges) -> Charged:
    """What was charged, as the engine compares it with a bill."""
    return Charged(
        hours=tuple(
            ChargedHour(
                dt_util.as_local(interval.start).date(),
                period_of(band),
                interval.imported_kwh,
                interval.import_price or Decimal(0),
            )
            for interval, band in charges.intervals
        ),
        daily_charges=charges.daily_charges,
        export_kwh=sum(
            (interval.exported_kwh for interval, _ in charges.intervals), Decimal(0)
        ),
        export_credit=charges.export_credit,
        days=charges.days,
    )


def bill_periods(entry: ConfigEntry, first_day: date, days: int) -> list[str]:
    """The periods a bill for those days is entered in, as the bands name them.

    Those of every plan the household was on for any of the days, in the order
    its bands are entered, each once: two plans naming their prices alike share
    their periods, as a bill straddling a switch prints them. Empty where no
    plan with bands covers the days.
    """
    current = current_plan_of(entry)
    if current is None:
        return []
    plans = plans_of(entry)
    last_day = first_day + timedelta(days=days - 1)
    names: list[str] = []
    periods = current.data.get(CONF_PLAN_PERIODS) or ()
    for plan_id in _plans_on(periods, first_day, last_day):
        tariff = plans.get(plan_id)
        for band in tariff.plan.bands if tariff else ():
            name = period_of(band)
            if name is not None and name not in names:
                names.append(name)
    return names


def _plans_on(
    periods: Any,  # noqa: ANN401 - the current plan's stored list
    first_day: date,
    last_day: date,
) -> list[str]:
    """The plans the household was on for any day from `first_day` to `last_day`."""
    ordered = sorted(
        ((_period_start(period), period[CONF_PERIOD_PLAN]) for period in periods),
        key=lambda period: period[0],
    )
    return [
        plan_id
        for index, (start, plan_id) in enumerate(ordered)
        if start <= last_day
        and (index + 1 == len(ordered) or ordered[index + 1][0] > first_day)
    ]


def _period_start(period: Mapping[str, Any]) -> date:
    """The day a stretch on a plan began, or the earliest day for the first one."""
    start = period.get(CONF_PERIOD_FROM)
    return date.fromisoformat(start) if start else date.min


def bill_dates(figures: Mapping[str, Any]) -> tuple[datetime, datetime]:
    """From local midnight on a bill's first day to local midnight after its last."""
    first_day = date.fromisoformat(figures[CONF_BILL_FIRST_DAY])
    days = int(figures[CONF_BILL_DAYS])
    return (
        dt_util.start_of_local_day(first_day),
        dt_util.start_of_local_day(first_day + timedelta(days=days)),
    )


def bill_from(figures: Mapping[str, Any], lines: Sequence[Mapping[str, Any]]) -> Bill:
    """A bill as entered, as the engine checks it; refused where it cannot be.

    Raises `BillDoesNotAddUpError` where its parts miss its printed total.
    """
    return Bill(
        days=Decimal(int(figures[CONF_BILL_DAYS])),
        lines=tuple(
            BillLine(
                str(line[CONF_NAME]),
                _decimal(line[CONF_BILL_LINE_AMOUNT]),
                _optional(line.get(CONF_BILL_LINE_KWH)),
            )
            for line in lines
        ),
        fixed=_decimal(figures[CONF_BILL_FIXED]),
        taxes=_decimal(figures[CONF_BILL_TAXES]),
        total=_decimal(figures[CONF_BILL_TOTAL]),
        export_credit=_optional(figures.get(CONF_BILL_EXPORT_CREDIT)),
        export_kwh=_optional(figures.get(CONF_BILL_EXPORT_KWH)),
    )


def _decimal(value: object) -> Decimal:
    return Decimal(str(value))


def _optional(value: object) -> Decimal | None:
    return None if value is None else Decimal(str(value))


def describe(result: BillResult, labels: Mapping[str, str], currency: str) -> str:
    """A bill's check in words and a table, for the form that shows it."""
    if result.check is None:
        return _why_unchecked(result, labels)
    check = result.check
    rows = [
        *(
            row
            for period in check.periods
            for row in _period_rows(period, labels, currency)
        ),
        *_whole_rows(check, labels, currency),
    ]
    head = (
        f"| | {_text(labels, 'bill_head_bill')} | {_text(labels, 'bill_head_charged')}"
        " | | |\n|---|---:|---:|---:|---|"
    )
    notes = [
        *(
            _text(labels, "bill_price_changed").format(
                period=change.period or _text(labels, "bill_energy_line"),
                day=change.day.isoformat(),
            )
            for change in check.price_changes
        ),
        *_left_out_note(result, labels),
        _text(labels, "bill_tax_factor").format(factor=f"{check.tax_factor:.4f}"),
    ]
    return "\n\n".join([head + "\n" + "\n".join(rows), *notes])


def _why_unchecked(result: BillResult, labels: Mapping[str, str]) -> str:
    key = {
        Unchecked.NO_CURRENT_PLAN: "bill_no_current_plan",
        Unchecked.NO_PRICE: "bill_no_price",
        Unchecked.NO_DAILY_CHARGE: "bill_no_daily_charge",
    }[result.unchecked or Unchecked.NO_CURRENT_PLAN]
    return _text(labels, key).format(entities=", ".join(result.no_price_entities))


def _period_rows(period: Any, labels: Mapping[str, str], currency: str) -> list[str]:  # noqa: ANN401 - a PeriodCheck
    rows = [
        _row(
            _text(labels, "bill_period_energy").format(period=period.name),
            period.energy,
            "kWh",
            labels,
            energy=True,
        )
    ]
    if period.price is not None:
        rows.append(
            _row(
                _text(labels, "bill_period_price").format(period=period.name),
                period.price,
                f"{currency}/kWh",
                labels,
            )
        )
    return rows


def _whole_rows(
    check: BillCheck, labels: Mapping[str, str], currency: str
) -> list[str]:
    """The whole bill's figures, its energy and price where no period has them."""
    whole = not check.periods
    figures = (
        (check.energy if whole else None, "bill_energy", "kWh", True),
        (check.price if whole else None, "bill_price", f"{currency}/kWh", False),
        (check.daily, "bill_daily", _per_day(currency, labels), False),
        (check.total, "bill_total", currency, True),
        (check.export_energy, "bill_export_energy", "kWh", True),
        (check.export_price, "bill_export_price", f"{currency}/kWh", False),
        (check.export_credit, "bill_export_credit", currency, True),
    )
    return [
        _row(_text(labels, key), comparison, unit, labels, energy=metered)
        for comparison, key, unit, metered in figures
        if comparison is not None
    ]


def _row(
    name: str,
    comparison: Comparison,
    unit: str,
    labels: Mapping[str, str],
    *,
    energy: bool = False,
) -> str:
    """One figure: the bill's, as charged, how far apart, and what that means."""
    places = 2 if energy else 4
    difference = comparison.difference
    apart = "" if difference is None else f"{difference * 100:+.1f}%"
    return (
        f"| {name} | {comparison.bill:.{places}f} {unit}"
        f" | {comparison.charged:.{places}f} {unit} | {apart}"
        f" | {_verdict(comparison.verdict, labels, energy=energy)} |"
    )


def _verdict(verdict: Verdict, labels: Mapping[str, str], *, energy: bool) -> str:
    if verdict is Verdict.AGREES:
        return _text(labels, "bill_agrees_meter" if energy else "bill_agrees")
    return _text(labels, "bill_low" if verdict is Verdict.HEA_LOW else "bill_high")


def _per_day(currency: str, labels: Mapping[str, str]) -> str:
    return _text(labels, "bill_per_day").format(currency=currency)


def _left_out_note(result: BillResult, labels: Mapping[str, str]) -> list[str]:
    if not result.left_out:
        return []
    stretches = ", ".join(
        f"{dt_util.as_local(start):%Y-%m-%d %H:%M} - {dt_util.as_local(end):%H:%M}"
        for start, end in result.left_out
    )
    return [_text(labels, "bill_left_out").format(stretches=stretches)]


def async_register(hass: HomeAssistant) -> None:
    """Offer every saved bill's check to the card, once however often setup runs.

    Answered on demand, as the plan comparison is: each check is worked out from
    the current data, as reopening the bill does, so a fix shows at once.
    """
    if hass.data.get(_REGISTERED):
        return
    async_register_command(hass, _websocket_check_bills)
    hass.data[_REGISTERED] = True


@websocket_command({"type": CHECK_BILLS})
@async_response
async def _websocket_check_bills(
    hass: HomeAssistant,
    connection: ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Every saved bill's check, newest first, for the card (HEA-336).

    Bills are entries rather than entities, so they are read here rather than
    through Home Assistant's own commands, which need an administrator.
    """
    entries = hass.config_entries.async_loaded_entries(DOMAIN)
    if not entries:
        connection.send_result(msg["id"], {"currency": DEFAULT_CURRENCY, "bills": []})
        return
    entry = entries[0]
    saved = sorted(
        (
            subentry
            for subentry in entry.subentries.values()
            if subentry.subentry_type == SUBENTRY_TYPE_BILL
        ),
        key=lambda subentry: subentry.data[CONF_BILL_FIRST_DAY],
        reverse=True,
    )
    connection.send_result(
        msg["id"],
        {
            "currency": entry.data.get(CONF_CURRENCY, DEFAULT_CURRENCY),
            "bills": [await _checked(hass, entry, bill) for bill in saved],
        },
    )


async def _checked(
    hass: HomeAssistant, entry: ConfigEntry, saved: ConfigSubentry
) -> dict[str, Any]:
    """One saved bill's check, as the card lays it out."""
    figures = saved.data
    start, end = bill_dates(figures)
    result = await async_check_bill(
        hass, entry, start, end, bill_from(figures, figures[CONF_BILL_LINES])
    )
    first_day = date.fromisoformat(figures[CONF_BILL_FIRST_DAY])
    last_day = first_day + timedelta(days=int(figures[CONF_BILL_DAYS]) - 1)
    check = result.check
    return {
        "id": saved.subentry_id,
        "first_day": first_day.isoformat(),
        "last_day": last_day.isoformat(),
        "unchecked": result.unchecked.value if result.unchecked else None,
        "no_price_entities": list(result.no_price_entities),
        "figures": _figures(check) if check else [],
        "price_changes": [
            {"period": change.period, "day": change.day.isoformat()}
            for change in (check.price_changes if check else ())
        ],
        "left_out": [
            [low.isoformat(), high.isoformat()] for low, high in result.left_out
        ],
    }


def _figures(check: BillCheck) -> list[dict[str, Any]]:
    """Each figure, in the order the bill's form shows them."""
    whole = not check.periods
    named: list[tuple[str, str | None, Comparison | None]] = [
        row
        for period in check.periods
        for row in (
            ("energy", period.name, period.energy),
            ("price", period.name, period.price),
        )
    ]
    named += [
        ("energy", None, check.energy if whole else None),
        ("price", None, check.price if whole else None),
        ("daily", None, check.daily),
        ("total", None, check.total),
        ("export_energy", None, check.export_energy),
        ("export_price", None, check.export_price),
        ("export_credit", None, check.export_credit),
    ]
    return [
        {
            "figure": figure,
            "period": period,
            "bill": float(comparison.bill),
            "charged": float(comparison.charged),
            "difference": (
                None if comparison.difference is None else float(comparison.difference)
            ),
            "verdict": comparison.verdict.value,
        }
        for figure, period, comparison in named
        if comparison is not None
    ]


# The English wording, for a language whose strings have not loaded.
_ENGLISH = {
    "bill_head_bill": "Bill",
    "bill_head_charged": "Charged",
    "bill_period_energy": "{period}: energy",
    "bill_period_price": "{period}: price",
    "bill_energy": "Energy",
    "bill_price": "Price",
    "bill_energy_line": "Energy",
    "bill_daily": "Daily charges",
    "bill_per_day": "{currency}/day",
    "bill_total": "Total",
    "bill_export_energy": "Export: energy",
    "bill_export_price": "Export: price",
    "bill_export_credit": "Export: credit",
    "bill_agrees": "Agrees",
    "bill_agrees_meter": "Agrees (meter accuracy)",
    "bill_low": "HEA is low",
    "bill_high": "HEA is high",
    "bill_price_changed": "HEA's recorded price for {period} changed on {day}.",
    "bill_left_out": "Hours with no data were left out, so not charged: {stretches}.",
    "bill_tax_factor": "Tax factor from the bill's totals: {factor}.",
    "bill_no_current_plan": "There is no current plan to check this bill against.",
    "bill_no_price": (
        "The current plan has no price for some of these days, from {entities}, "
        "so the bill cannot be checked."
    ),
    "bill_no_daily_charge": (
        "The current plan has no daily charge yet, so the bill cannot be checked. "
        "Answer its Repair, or give it on the current plan's settings."
    ),
}


def _text(labels: Mapping[str, str], key: str) -> str:
    return labels.get(key, _ENGLISH[key])
