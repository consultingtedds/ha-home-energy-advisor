"""Payback: what the installation cost, against what it has recovered (HEA-242).

The household enters what the installation cost as entries of their own: each
cost, each grant, each yearly rebate, and at most one amount recovered up to a
day, for the years before the statistics reach. What it saved since is the
plan comparison's installation saving (HEA-306), worked out a month at a time,
so no statistics read is larger than a month's and each month is a point on the
card's chart. A month that cannot be worked out is named with the reason,
rather than counted as saving nothing.

Answered on demand for the card, as the plan comparison and the bill check
are: every figure comes from the data as it stands, so a correction shows at
once.
"""

from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal
from enum import StrEnum
from typing import TYPE_CHECKING, Any

from homeassistant.components.websocket_api import async_register_command
from homeassistant.components.websocket_api.decorators import (
    async_response,
    websocket_command,
)
from homeassistant.util import dt as dt_util

from .const import (
    CONF_COST_AMOUNT,
    CONF_COST_DAY,
    CONF_COST_KIND,
    CONF_COST_YEARS,
    CONF_CURRENCY,
    CONF_PLAN_FOLLOWS,
    CONF_PLAN_WITHOUT_INSTALLATION,
    COST_KIND_COST,
    COST_KIND_GRANT,
    COST_KIND_REBATE,
    COST_KIND_RECOVERED,
    DEFAULT_CURRENCY,
    DOMAIN,
    SUBENTRY_TYPE_INSTALLATION_COST,
    SUBENTRY_TYPE_PLAN,
)
from .engine.payback import (
    Installation,
    MonthSaving,
    Payback,
    Rebate,
    Spending,
    TypedRecovery,
    payback,
    saving_windows,
)
from .plan_comparison import async_compare_plans
from .tariff_plans import plans_of

if TYPE_CHECKING:
    from collections.abc import Iterable, Mapping

    from homeassistant.components.websocket_api.connection import ActiveConnection
    from homeassistant.config_entries import ConfigEntry, ConfigSubentry
    from homeassistant.core import HomeAssistant

PAYBACK = f"{DOMAIN}/payback"
_REGISTERED = f"{DOMAIN}_payback_registered"


class Unpriced(StrEnum):
    """Why a month's saving could not be worked out."""

    NO_PLAN = "no_plan"
    NO_DATA = "no_data"
    NOT_PRICED = "not_priced"


def installation_costs(entry: ConfigEntry) -> list[ConfigSubentry]:
    """The entries of what the installation cost."""
    return [
        subentry
        for subentry in entry.subentries.values()
        if subentry.subentry_type == SUBENTRY_TYPE_INSTALLATION_COST
    ]


def installation_of(entry: ConfigEntry) -> Installation:
    """Every entry of what the installation cost, as the engine reads them."""
    by_kind: dict[str, list[Mapping[str, Any]]] = {}
    for subentry in installation_costs(entry):
        by_kind.setdefault(subentry.data[CONF_COST_KIND], []).append(subentry.data)
    recovered = by_kind.get(COST_KIND_RECOVERED, [])
    return Installation(
        costs=_spending(by_kind.get(COST_KIND_COST, [])),
        grants=_spending(by_kind.get(COST_KIND_GRANT, [])),
        rebates=tuple(
            Rebate(_day(data), _amount(data), int(data[CONF_COST_YEARS]))
            for data in by_kind.get(COST_KIND_REBATE, [])
        ),
        recovered=(
            TypedRecovery(_day(recovered[0]), _amount(recovered[0]))
            if recovered
            else None
        ),
    )


def _spending(entries: Iterable[Mapping[str, Any]]) -> tuple[Spending, ...]:
    return tuple(Spending(_day(data), _amount(data)) for data in entries)


def _day(data: Mapping[str, Any]) -> date:
    return date.fromisoformat(data[CONF_COST_DAY])


def _amount(data: Mapping[str, Any]) -> Decimal:
    return Decimal(str(data[CONF_COST_AMOUNT]))


async def async_payback(
    hass: HomeAssistant, entry: ConfigEntry, today: date
) -> dict[str, Any]:
    """Where the installation stands today, as the card lays it out."""
    installation = installation_of(entry)
    plan, current = _measured_against(entry)
    months = [
        await _month(hass, entry, first, last, plan=plan is not None)
        for first, last in saving_windows(installation, today)
    ]
    result = payback(installation, [saving for saving, _ in months], today)
    return {
        "currency": entry.data.get(CONF_CURRENCY, DEFAULT_CURRENCY),
        "start": _iso(installation.start),
        "plan": plan,
        "plan_current": current,
        **_figures(result),
        "typed_day": _iso(
            installation.recovered.day if installation.recovered else None
        ),
        "unpriced": [
            {
                "first_day": saving.first_day.isoformat(),
                "last_day": saving.last_day.isoformat(),
                "why": why.value,
            }
            for saving, why in months
            if why is not None
        ],
    }


def _measured_against(entry: ConfigEntry) -> tuple[str | None, bool]:
    """The plan the saving is measured by, and whether it is the current plan.

    The plan marked as the one without the installation, where one is, or else
    the current plan, as the comparison chooses (HEA-341).
    """
    plans = plans_of(entry)
    marked = next(
        (
            plans[subentry_id].plan.name
            for subentry_id, subentry in entry.subentries.items()
            if subentry_id in plans
            and subentry.data.get(CONF_PLAN_WITHOUT_INSTALLATION)
        ),
        None,
    )
    if marked is not None:
        return marked, False
    current = next(
        (
            subentry.title
            for subentry in entry.subentries.values()
            if subentry.subentry_type == SUBENTRY_TYPE_PLAN
            and subentry.data.get(CONF_PLAN_FOLLOWS)
        ),
        None,
    )
    return current, current is not None


async def _month(
    hass: HomeAssistant, entry: ConfigEntry, first: date, last: date, *, plan: bool
) -> tuple[MonthSaving, Unpriced | None]:
    """What the installation saved from `first` to `last`, or why it is unknown."""
    if not plan:
        return MonthSaving(first, last, None), Unpriced.NO_PLAN
    compared = await async_compare_plans(
        hass,
        entry,
        dt_util.start_of_local_day(first),
        dt_util.start_of_local_day(last + timedelta(days=1)),
    )
    if not compared["hours"]:
        return MonthSaving(first, last, None), Unpriced.NO_DATA
    saved = compared.get("installation", {}).get("saved")
    if saved is None:
        return MonthSaving(first, last, None), Unpriced.NOT_PRICED
    return MonthSaving(first, last, Decimal(str(saved))), None


def _figures(result: Payback) -> dict[str, Any]:
    """The totals, the outlook, and the lines the chart draws."""
    return {
        "spent": float(result.spent),
        "recovered": float(result.recovered),
        "typed": float(result.typed),
        "saved": float(result.saved),
        "rebates_paid": float(result.rebates_paid),
        "outlook": result.outlook.value,
        "payback_day": _iso(result.payback_day),
        "projection_from": _iso(result.projection_from),
        "spent_line": [
            [day.isoformat(), float(total)] for day, total in result.spent_line
        ],
        "recovered_line": [
            [day.isoformat(), float(total)] for day, total in result.recovered_line
        ],
        "projected_line": [
            [day.isoformat(), float(total)] for day, total in result.projected_line
        ],
    }


def _iso(day: date | None) -> str | None:
    return day.isoformat() if day else None


def async_register(hass: HomeAssistant) -> None:
    """Offer payback to the card, once however often setup runs."""
    if hass.data.get(_REGISTERED):
        return
    async_register_command(hass, _websocket_payback)
    hass.data[_REGISTERED] = True


@websocket_command({"type": PAYBACK})
@async_response
async def _websocket_payback(
    hass: HomeAssistant,
    connection: ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Payback as of today, for the card.

    The entries are read here rather than through Home Assistant's own
    commands, which need an administrator.
    """
    entries = hass.config_entries.async_loaded_entries(DOMAIN)
    if not entries:
        connection.send_error(
            msg["id"], "not_loaded", "Home Energy Advisor is not set up"
        )
        return
    connection.send_result(
        msg["id"], await async_payback(hass, entries[0], dt_util.now().date())
    )
