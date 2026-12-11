"""Entering a bill and seeing its check (ADR-0049).

A bill's figures first, as it prints them: the first day it charges and how
many days, its fixed charges, its percentage taxes, its total, and any export
credit. Then each period's kWh and amount, the list filled in with
the periods of the plans the household was on for those days. A bill split into
sections, at a price change or a switch of plan, is entered with each period's
lines added together. The parts must come to the printed total, which is what
catches a figure mistyped. The last step shows the check, and saving keeps the
bill.

Opening a kept bill shows its check again, worked out from the recorded data as
it stands, with the choice of correcting its figures.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import TYPE_CHECKING, Any

from homeassistant.config_entries import (
    SOURCE_RECONFIGURE,
    ConfigSubentryFlow,
    SubentryFlowResult,
)
from homeassistant.const import CONF_NAME
from homeassistant.helpers import selector

from .bill_check import (
    async_check_bill,
    bill_dates,
    bill_from,
    bill_periods,
    describe,
)
from .common_strings import async_common_strings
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
    DEFAULT_CURRENCY,
)
from .engine.bill_check import BillDoesNotAddUpError
from .schemas import vol

if TYPE_CHECKING:
    from collections.abc import Mapping

_FIGURE_KEYS = (
    CONF_BILL_FIRST_DAY,
    CONF_BILL_DAYS,
    CONF_BILL_FIXED,
    CONF_BILL_TAXES,
    CONF_BILL_TOTAL,
    CONF_BILL_EXPORT_CREDIT,
    CONF_BILL_EXPORT_KWH,
)
# An amount as a bill prints it. Any sign: a fixed credit can outweigh the fixed
# charges (HEA-333).
_AMOUNT = selector.NumberSelector(
    selector.NumberSelectorConfig(step="any", mode=selector.NumberSelectorMode.BOX)
)
_KWH = selector.NumberSelector(
    selector.NumberSelectorConfig(
        min=0,
        step="any",
        mode=selector.NumberSelectorMode.BOX,
        unit_of_measurement="kWh",
    )
)
# A year at most: the longest real bill households receive, where the monthly
# payments in between are estimates.
_DAYS = selector.NumberSelector(
    selector.NumberSelectorConfig(
        min=1, max=366, step=1, mode=selector.NumberSelectorMode.BOX
    )
)
_LINES = selector.ObjectSelector(
    selector.ObjectSelectorConfig(
        fields={
            CONF_NAME: selector.ObjectSelectorField(
                selector=selector.TextSelector().serialize()["selector"],
                required=True,
            ),
            CONF_BILL_LINE_KWH: selector.ObjectSelectorField(
                selector=_KWH.serialize()["selector"]
            ),
            CONF_BILL_LINE_AMOUNT: selector.ObjectSelectorField(
                selector=_AMOUNT.serialize()["selector"], required=True
            ),
        },
        multiple=True,
        label_field=CONF_NAME,
        translation_key="bill_line",
    )
)


class BillSubentryFlowHandler(ConfigSubentryFlow):
    """Add a bill, or open one kept, and see its check."""

    def __init__(self) -> None:
        """Start with no figures and no lines."""
        self._figures: dict[str, Any] = {}
        self._lines: list[dict[str, Any]] = []

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """A new bill starts with its figures."""
        return await self.async_step_figures(user_input)

    async def async_step_figures(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """The bill's dates, fixed charges, totals and export, as it prints them."""
        if user_input is not None:
            self._figures = {
                key: value for key, value in user_input.items() if key in _FIGURE_KEYS
            }
            return await self.async_step_lines()
        return self.async_show_form(
            step_id="figures", data_schema=self._figures_schema()
        )

    async def async_step_lines(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """Each period's kWh and amount, the list filled in with its periods."""
        periods = bill_periods(self._get_entry(), *self._days())
        errors: dict[str, str] = {}
        sums: dict[str, str] = {}
        if user_input is not None:
            lines = list(user_input.get(CONF_BILL_LINES) or [])
            errors, sums = _lines_errors(lines, periods, self._figures)
            self._lines = lines
            if not errors:
                return await self.async_step_result()
        labels = await async_common_strings(self.hass)
        filled = self._lines or [
            {CONF_NAME: name}
            for name in periods or [labels.get("bill_energy_line", "Energy")]
        ]
        return self.async_show_form(
            step_id="lines",
            data_schema=vol.Schema(
                {vol.Required(CONF_BILL_LINES, default=filled): _LINES}
            ),
            errors=errors,
            description_placeholders={
                "periods": ", ".join(periods)
                or labels.get(
                    "bill_no_periods",
                    "none with time bands, so enter all the energy as one line",
                ),
                **sums,
            },
        )

    async def async_step_result(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """The bill's check, then keep the bill."""
        if user_input is not None:
            return self._kept()
        return self.async_show_form(
            step_id="result",
            data_schema=vol.Schema({}),
            description_placeholders={"check": await self._described()},
        )

    async def async_step_reconfigure(
        self,
        user_input: dict[str, Any] | None = None,  # noqa: ARG002 - HA signature
    ) -> SubentryFlowResult:
        """A kept bill's check, worked out afresh, with its figures to correct."""
        data = self._get_reconfigure_subentry().data
        self._figures = {key: data[key] for key in _FIGURE_KEYS if key in data}
        self._lines = [dict(line) for line in data.get(CONF_BILL_LINES, [])]
        return self.async_show_menu(
            step_id="reconfigure",
            menu_options=["figures", "done"],
            description_placeholders={"check": await self._described()},
        )

    async def async_step_done(
        self,
        user_input: dict[str, Any] | None = None,  # noqa: ARG002 - HA signature
    ) -> SubentryFlowResult:
        """Close a kept bill as it is."""
        return self.async_abort(reason="bill_checked")

    def _days(self) -> tuple[date, int]:
        return (
            date.fromisoformat(self._figures[CONF_BILL_FIRST_DAY]),
            int(self._figures[CONF_BILL_DAYS]),
        )

    async def _described(self) -> str:
        """The check of the bill as entered, in words and a table."""
        start, end = bill_dates(self._figures)
        entry = self._get_entry()
        result = await async_check_bill(
            self.hass, entry, start, end, bill_from(self._figures, self._lines)
        )
        labels = await async_common_strings(self.hass)
        return describe(result, labels, entry.data.get(CONF_CURRENCY, DEFAULT_CURRENCY))

    def _kept(self) -> SubentryFlowResult:
        first_day, days = self._days()
        last_day = first_day + timedelta(days=days - 1)
        title = f"{first_day.isoformat()} to {last_day.isoformat()}"
        data = {**self._figures, CONF_BILL_LINES: self._lines}
        if self.source == SOURCE_RECONFIGURE:
            return self.async_update_and_abort(
                self._get_entry(),
                self._get_reconfigure_subentry(),
                title=title,
                data=data,
            )
        return self.async_create_entry(title=title, data=data)

    def _figures_schema(self) -> vol.Schema:
        """The figures' fields, each filled in with what was entered before."""
        fields: dict[Any, Any] = {}
        for key, field, required in (
            (CONF_BILL_FIRST_DAY, selector.DateSelector(), True),
            (CONF_BILL_DAYS, _DAYS, True),
            (CONF_BILL_FIXED, _AMOUNT, True),
            (CONF_BILL_TAXES, _AMOUNT, True),
            (CONF_BILL_TOTAL, _AMOUNT, True),
            (CONF_BILL_EXPORT_CREDIT, _AMOUNT, False),
            (CONF_BILL_EXPORT_KWH, _KWH, False),
        ):
            marker = vol.Required if required else vol.Optional
            fields[
                marker(key, default=self._figures[key])
                if key in self._figures
                else marker(key)
            ] = field
        return vol.Schema(fields)


def _lines_errors(
    lines: list[dict[str, Any]], periods: list[str], figures: Mapping[str, Any]
) -> tuple[dict[str, str], dict[str, str]]:
    """What is wrong with a bill's lines, if anything, and the sums that show it."""
    if periods and any(line.get(CONF_NAME) not in periods for line in lines):
        return {"base": "bill_unknown_period"}, {}
    try:
        bill_from(figures, lines)
    except BillDoesNotAddUpError as missed:
        return {"base": "bill_does_not_add_up"}, {
            "parts": f"{missed.parts:.2f}",
            "total": f"{missed.total:.2f}",
        }
    except ValueError, KeyError:
        return {"base": "bill_nothing_to_check"}, {}
    return {}, {}
