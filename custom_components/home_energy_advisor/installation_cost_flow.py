"""Entering what the installation cost, one entry at a time (HEA-242).

The kind first: a cost, a grant towards one, a yearly rebate, or what the
installation recovered before the statistics reach. Then its name, its day and
its amount, and a rebate's years. A household has at most one recovered
amount, since two would leave it unclear which days each covers. Opening a
kept entry corrects it, keeping its kind.
"""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import (
    SOURCE_RECONFIGURE,
    ConfigSubentryFlow,
    SubentryFlowResult,
)
from homeassistant.const import CONF_NAME
from homeassistant.helpers import selector

from .const import (
    CONF_COST_AMOUNT,
    CONF_COST_DAY,
    CONF_COST_KIND,
    CONF_COST_YEARS,
    COST_KIND_COST,
    COST_KIND_GRANT,
    COST_KIND_REBATE,
    COST_KIND_RECOVERED,
)
from .payback import installation_costs
from .schemas import vol

_KINDS = [COST_KIND_COST, COST_KIND_GRANT, COST_KIND_REBATE, COST_KIND_RECOVERED]
_AMOUNT = selector.NumberSelector(
    selector.NumberSelectorConfig(
        min=0, step="any", mode=selector.NumberSelectorMode.BOX
    )
)
# Long enough for any rebate a household has been offered.
_YEARS = selector.NumberSelector(
    selector.NumberSelectorConfig(
        min=1, max=50, step=1, mode=selector.NumberSelectorMode.BOX
    )
)


class InstallationCostSubentryFlowHandler(ConfigSubentryFlow):
    """Add what the installation cost, or correct an entry kept."""

    async def async_step_user(
        self,
        user_input: dict[str, Any] | None = None,  # noqa: ARG002 - HA signature
    ) -> SubentryFlowResult:
        """Choose the kind of entry."""
        return self.async_show_menu(step_id="user", menu_options=_KINDS)

    async def async_step_cost(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """A cost, on the day it was paid."""
        return self._entered(COST_KIND_COST, user_input)

    async def async_step_grant(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """A grant towards a cost, on the day it was paid."""
        return self._entered(COST_KIND_GRANT, user_input)

    async def async_step_rebate(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """An amount paid each year, from its first payment, for some years."""
        return self._entered(COST_KIND_REBATE, user_input)

    async def async_step_recovered(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """What the installation saved up to a day, before the statistics reach."""
        if self.source != SOURCE_RECONFIGURE and any(
            subentry.data[CONF_COST_KIND] == COST_KIND_RECOVERED
            for subentry in installation_costs(self._get_entry())
        ):
            return self.async_abort(reason="recovered_once")
        return self._entered(COST_KIND_RECOVERED, user_input)

    async def async_step_reconfigure(
        self,
        user_input: dict[str, Any] | None = None,  # noqa: ARG002 - HA signature
    ) -> SubentryFlowResult:
        """A kept entry's own form, filled in with what it holds."""
        kind = self._get_reconfigure_subentry().data[CONF_COST_KIND]
        return self._entered(kind, None)

    def _entered(
        self, kind: str, user_input: dict[str, Any] | None
    ) -> SubentryFlowResult:
        """The kind's form, or the entry kept from what was entered."""
        if user_input is None:
            return self.async_show_form(step_id=kind, data_schema=self._schema(kind))
        data = {CONF_COST_KIND: kind, **user_input}
        if CONF_COST_YEARS in data:
            # A number field answers 3.0 for three years.
            data[CONF_COST_YEARS] = int(data[CONF_COST_YEARS])
        if self.source == SOURCE_RECONFIGURE:
            return self.async_update_and_abort(
                self._get_entry(),
                self._get_reconfigure_subentry(),
                title=user_input[CONF_NAME],
                data=data,
            )
        return self.async_create_entry(title=user_input[CONF_NAME], data=data)

    def _schema(self, kind: str) -> vol.Schema:
        """The kind's fields, filled in with an entry's own when correcting it."""
        kept = (
            self._get_reconfigure_subentry().data
            if self.source == SOURCE_RECONFIGURE
            else {}
        )
        fields: list[tuple[str, Any]] = [
            (CONF_NAME, selector.TextSelector()),
            (CONF_COST_DAY, selector.DateSelector()),
            (CONF_COST_AMOUNT, _AMOUNT),
        ]
        if kind == COST_KIND_REBATE:
            fields.append((CONF_COST_YEARS, _YEARS))
        return vol.Schema(
            {
                (
                    vol.Required(key, default=kept[key])
                    if key in kept
                    else vol.Required(key)
                ): field
                for key, field in fields
            }
        )
