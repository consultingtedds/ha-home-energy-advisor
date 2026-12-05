"""Entering a tariff plan: its details and named prices, then its bands (ADR-0036).

Offers name their prices - peak and off-peak, punta, llano and valle - and a
household thinks in those names, so a plan's prices are entered first, as a list
on the details screen, each with its name, its import price and optionally an
export price of its own (HEA-262). Its bands then pick a price by name.

Home Assistant's forms have no timetable editor, so the bands are entered one at
a time. After each band a review lists the bands so far, which can be unticked to
remove them, and says which hours of which days are still uncovered. A band
that overlaps one already entered is refused on its own form,
and the plan is saved only once every hour is covered: an hour priced twice or
not at all would be a guess.

A band's days are weekdays, weekends and holidays, or every day, as most offers
name them, or days ticked one by one on a step of their own (ADR-0038).

An export price, the plan's or a price's own, can pay only on the first kWh
exported in a day (ADR-0039). The plan's allowance is entered with the price
paid beyond it, since export beyond it would otherwise go unpaid unasked.

Most offers share their bands with a plan already entered and differ only in
price, so a new plan can start from a copy of another (HEA-259): the details
screen filled in from it, then straight to the review of its bands. Editing a
plan is that same screen, so a renewal at new prices is a change to the list.
A price renamed where it stands in the list keeps its bands; a price removed
takes its bands with it, and the review says which hours that leaves.

A plan can instead import, and separately export, at a market price entity
(ADR-0037). A plan importing at one has no prices or bands, so its details are
all there is to enter. A wholesale price is adjusted to what the supplier
charges, with an amount added per kWh and a multiplier for VAT (HEA-273).

Exactly one plan is the household's current plan, which every other is compared
with, so saving one as current makes the previous one not.
"""

from __future__ import annotations

from decimal import Decimal
from typing import TYPE_CHECKING, Any

from homeassistant.config_entries import ConfigSubentryFlow, SubentryFlowResult
from homeassistant.const import CONF_NAME
from homeassistant.helpers import selector
from homeassistant.util import dt as dt_util

from .common_strings import async_common_strings
from .const import (
    CONF_BAND_DAYS,
    CONF_BAND_END,
    CONF_BAND_EXPORT_ALLOWANCE,
    CONF_BAND_EXPORT_PRICE,
    CONF_BAND_IMPORT_ALLOWANCE,
    CONF_BAND_IMPORT_ALLOWANCE_PERIOD,
    CONF_BAND_IMPORT_PRICE,
    CONF_BAND_IMPORT_PRICE_AFTER,
    CONF_BAND_PRICE,
    CONF_BAND_START,
    CONF_BANDS,
    CONF_CURRENCY,
    CONF_PLAN_ARCHIVED,
    CONF_PLAN_DAILY_CHARGE,
    CONF_PLAN_DEMAND_CHARGE_ENTITY,
    CONF_PLAN_EXPORT_ALLOWANCE,
    CONF_PLAN_EXPORT_CAP,
    CONF_PLAN_EXPORT_PRICE,
    CONF_PLAN_EXPORT_PRICE_ADD,
    CONF_PLAN_EXPORT_PRICE_AFTER,
    CONF_PLAN_EXPORT_PRICE_ENTITY,
    CONF_PLAN_EXPORT_PRICE_MULTIPLY,
    CONF_PLAN_HOLIDAYS,
    CONF_PLAN_IMPORT_PRICE_ADD,
    CONF_PLAN_IMPORT_PRICE_ENTITY,
    CONF_PLAN_IMPORT_PRICE_MULTIPLY,
    CONF_PLAN_WITHOUT_INSTALLATION,
    CONF_PRICES,
    DEFAULT_CURRENCY,
)
from .current_plan import (
    DEMAND_CHARGE,
    PlansBeenOnSteps,
    async_daily_charge_sources,
    feeds_the_prices,
    is_current_plan,
    plan_data,
    rules_errors,
    rules_of,
    rules_schema,
)
from .engine.plan_pricing import AllowancePeriod, Band, Day, Days, ExportCap, Plan
from .schemas import vol
from .tariff_plans import (
    band_from,
    named_prices,
    plans_of,
    prices_by_name,
    tariff_plan_from,
)

if TYPE_CHECKING:
    from collections.abc import Iterable, Mapping

    from homeassistant.config_entries import ConfigEntry

_KEEP = "keep"
_ACTION = "action"
_CHOOSE_DAYS = "chosen"
_ADD_BAND = "add_band"
_EDIT_PRICES = "prices"
_SAVE = "save"
_START_FROM = "start_from"
_NOTHING = "none"
_DETAIL_KEYS = (
    CONF_NAME,
    CONF_PLAN_ARCHIVED,
    CONF_PLAN_DAILY_CHARGE,
    CONF_PLAN_DEMAND_CHARGE_ENTITY,
    CONF_PLAN_EXPORT_ALLOWANCE,
    CONF_PLAN_EXPORT_CAP,
    CONF_PLAN_EXPORT_PRICE,
    CONF_PLAN_EXPORT_PRICE_ADD,
    CONF_PLAN_EXPORT_PRICE_AFTER,
    CONF_PLAN_EXPORT_PRICE_ENTITY,
    CONF_PLAN_EXPORT_PRICE_MULTIPLY,
    CONF_PLAN_HOLIDAYS,
    CONF_PLAN_IMPORT_PRICE_ADD,
    CONF_PLAN_IMPORT_PRICE_ENTITY,
    CONF_PLAN_IMPORT_PRICE_MULTIPLY,
    CONF_PLAN_WITHOUT_INSTALLATION,
)
# What a plan does to each market price it takes, with the entity it adjusts.
_ADJUSTMENTS = (
    (
        CONF_PLAN_IMPORT_PRICE_ENTITY,
        CONF_PLAN_IMPORT_PRICE_ADD,
        CONF_PLAN_IMPORT_PRICE_MULTIPLY,
    ),
    (
        CONF_PLAN_EXPORT_PRICE_ENTITY,
        CONF_PLAN_EXPORT_PRICE_ADD,
        CONF_PLAN_EXPORT_PRICE_MULTIPLY,
    ),
)
_MULTIPLIER = selector.NumberSelector(
    selector.NumberSelectorConfig(
        min=0, step="any", mode=selector.NumberSelectorMode.BOX
    )
)
# A market price, as the accounting takes one (ADR-0037).
_MARKET_PRICE = selector.EntitySelector(
    selector.EntitySelectorConfig(domain=["sensor", "input_number"])
)

# A price per kWh, or per day, as it is printed on an offer. Any sign: a
# wholesale-linked plan can charge less than nothing for an hour (HEA-165).
_PRICE = selector.NumberSelector(
    selector.NumberSelectorConfig(step="any", mode=selector.NumberSelectorMode.BOX)
)
# The kWh a day an export price pays on (ADR-0039).
_ALLOWANCE = selector.NumberSelector(
    selector.NumberSelectorConfig(
        min=0,
        step="any",
        mode=selector.NumberSelectorMode.BOX,
        unit_of_measurement="kWh",
    )
)
_HOUR_FROM = selector.NumberSelector(
    selector.NumberSelectorConfig(
        min=0, max=23, step=1, mode=selector.NumberSelectorMode.BOX
    )
)
_HOUR_TO = selector.NumberSelector(
    selector.NumberSelectorConfig(
        min=1, max=24, step=1, mode=selector.NumberSelectorMode.BOX
    )
)

_DAY_LABELS = {
    Day.MONDAY: ("plan_monday", "Monday"),
    Day.TUESDAY: ("plan_tuesday", "Tuesday"),
    Day.WEDNESDAY: ("plan_wednesday", "Wednesday"),
    Day.THURSDAY: ("plan_thursday", "Thursday"),
    Day.FRIDAY: ("plan_friday", "Friday"),
    Day.SATURDAY: ("plan_saturday", "Saturday"),
    Day.SUNDAY: ("plan_sunday", "Sunday"),
    Day.HOLIDAY: ("plan_holidays", "Public holidays"),
}
# How long an import allowance lasts, offered inside the list of prices, and
# how a band names a price carrying one (HEA-264).
_PERIOD_LABELS = {
    AllowancePeriod.DAY: ("plan_allowance_day", "Each day"),
    AllowancePeriod.WEEK: ("plan_allowance_week", "Each week, from Monday"),
    AllowancePeriod.MONTH: ("plan_allowance_month", "Each month"),
}
_IMPORT_ALLOWANCE_LABELS = {
    AllowancePeriod.DAY: (
        "plan_band_import_allowance_day",
        "{price} on the first {allowance} kWh a day, then {after}",
    ),
    AllowancePeriod.WEEK: (
        "plan_band_import_allowance_week",
        "{price} on the first {allowance} kWh a week, then {after}",
    ),
    AllowancePeriod.MONTH: (
        "plan_band_import_allowance_month",
        "{price} on the first {allowance} kWh a month, then {after}",
    ),
}
_DAYS_LABELS = {
    Days.WEEKDAYS: ("plan_weekdays", "Weekdays"),
    Days.REST_DAYS: ("plan_rest_days", "Weekends and holidays"),
    Days.EVERY_DAY: ("plan_every_day", "Every day"),
}
# Days said in a word rather than one by one, wherever a band or gap has them.
_NAMED_DAYS = {
    **{days.days: label for days, label in _DAYS_LABELS.items()},
    frozenset({Day.SATURDAY, Day.SUNDAY}): ("plan_weekends", "Weekends"),
    Days.EVERY_DAY.days - {Day.HOLIDAY}: _DAYS_LABELS[Days.EVERY_DAY],
}


class PlanSubentryFlowHandler(PlansBeenOnSteps, ConfigSubentryFlow):
    """Add or edit one tariff plan: its prices, then its bands one at a time.

    The current plan is edited instead as its rules, then the plans it has been
    on (`PlansBeenOnSteps`).
    """

    def __init__(self) -> None:
        """Start with no details, no prices and no bands."""
        self._details: dict[str, Any] = {}
        self._prices: list[dict[str, Any]] = []
        self._bands: list[dict[str, Any]] = []
        # The band whose days are being ticked, and the days last ticked for it.
        self._band: dict[str, Any] = {}
        self._chosen: list[str] = []

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """What to start from: a copy of a plan already entered, or nothing.

        A household with no plan yet has nothing to copy, so is not asked.
        """
        plans = plans_of(self._get_entry())
        if not plans:
            return await self.async_step_details()
        if user_input is not None:
            source = user_input.get(_START_FROM, _NOTHING)
            if source in plans:
                await self._take(self._get_entry().subentries[source].data)
            return await self.async_step_details()
        labels = await async_common_strings(self.hass)
        options = [
            selector.SelectOptionDict(
                value=_NOTHING,
                label=labels.get("plan_start_nothing", "Nothing: enter its bands"),
            ),
            *(
                selector.SelectOptionDict(value=plan_id, label=tariff.plan.name)
                for plan_id, tariff in plans.items()
            ),
        ]
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema(
                {
                    vol.Required(_START_FROM, default=_NOTHING): (
                        selector.SelectSelector(
                            selector.SelectSelectorConfig(
                                options=options, mode=selector.SelectSelectorMode.LIST
                            )
                        )
                    )
                }
            ),
        )

    async def async_step_details(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """The plan's own details and its named prices."""
        return await self._details_step("details", user_input)

    async def async_step_reconfigure(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """Edit a plan's details and prices, then review its bands.

        The current plan has no prices to edit: only its billing rules.
        """
        if is_current_plan(self._get_reconfigure_subentry()):
            return await self.async_step_current()
        if user_input is None and not self._details:
            await self._take(self._get_reconfigure_subentry().data)
        return await self._details_step("reconfigure", user_input)

    async def async_step_current(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """The current plan's daily charge and export cap (ADR-0042)."""
        subentry = self._get_reconfigure_subentry()
        errors: dict[str, str] = {}
        if user_input is not None:
            errors = rules_errors(user_input)
            if not errors:
                result: SubentryFlowResult = await self._after_rules(
                    user_input, subentry.data
                )
                return result
        labels = await async_common_strings(self.hass)
        return self.async_show_form(
            step_id="current",
            data_schema=self.add_suggested_values_to_schema(
                rules_schema(
                    self._per_day(labels),
                    await async_daily_charge_sources(self.hass, self._get_entry()),
                ),
                user_input or rules_of(subentry.data),
            ),
            errors=errors,
        )

    def _archive_errors(self, answers: Mapping[str, Any]) -> dict[str, str]:
        """Why the plan cannot be archived, if it cannot.

        Not the plan feeding the price sensors: they would follow a plan the
        card no longer shows.
        """
        if answers.get(CONF_PLAN_ARCHIVED) and self._feeds_the_prices():
            return {CONF_PLAN_ARCHIVED: "archived_feeds_prices"}
        return {}

    def _feeds_the_prices(self) -> bool:
        """Whether the plan being edited feeds the price sensors today."""
        if self.source != "reconfigure":
            return False
        return feeds_the_prices(
            self._get_entry(),
            self._get_reconfigure_subentry().subentry_id,
            dt_util.now().date(),
        )

    def _periods_entry(self) -> ConfigEntry:
        return self._get_entry()

    def _periods_show(
        self, step_id: str, schema: vol.Schema, errors: dict[str, str]
    ) -> SubentryFlowResult:
        return self.async_show_form(step_id=step_id, data_schema=schema, errors=errors)

    def _periods_save(self, answer: dict[str, Any]) -> SubentryFlowResult:
        subentry = self._get_reconfigure_subentry()
        return self.async_update_and_abort(
            self._get_entry(),
            subentry,
            data=plan_data(subentry.data[CONF_NAME], answer),
        )

    async def _details_step(
        self, step_id: str, user_input: dict[str, Any] | None
    ) -> SubentryFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            prices = [dict(price) for price in user_input.get(CONF_PRICES) or ()]
            at_market = bool(user_input.get(CONF_PLAN_IMPORT_PRICE_ENTITY))
            errors = _details_errors(
                user_input, prices, at_market=at_market
            ) | self._archive_errors(user_input)
            if not errors:
                self._details = _details_of(user_input)
                if at_market:
                    # Every interval is charged at the market, so the plan has
                    # no prices or bands of its own and nothing more to ask.
                    self._prices, self._bands = [], []
                    return self._save()
                self._bands = _renamed(self._prices, prices, self._bands)
                self._prices = prices
                if self._bands:
                    return await self.async_step_bands()
                return await self.async_step_band()
        suggested = {**self._details}
        if self._prices:
            suggested[CONF_PRICES] = self._prices
        labels = await async_common_strings(self.hass)
        return self.async_show_form(
            step_id=step_id,
            data_schema=self.add_suggested_values_to_schema(
                self._details_schema(labels), user_input or suggested
            ),
            errors=errors,
        )

    async def _take(self, data: Mapping[str, Any]) -> None:
        """Start from what a plan's entry holds: its details, prices and bands."""
        labels = await async_common_strings(self.hass)
        self._details = {key: data[key] for key in _DETAIL_KEYS if key in data}
        # Entered before export could be capped, so paid in full, which the
        # form's default for a new plan must not quietly change (HEA-258).
        self._details.setdefault(CONF_PLAN_EXPORT_CAP, ExportCap.NONE.value)
        self._prices, self._bands = named_prices(
            data, labels.get("plan_price_name", "Price {number}")
        )

    async def async_step_band(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """One band: which days, which hours, and which of the plan's prices."""
        if user_input is None:
            return await self._band_form({}, {})
        if user_input[CONF_BAND_DAYS] != _CHOOSE_DAYS:
            error = self._band_error(user_input)
        elif (error := _hours_error(user_input)) is None:
            # Its days are ticked next, and only then can it overlap another.
            self._band = user_input
            return await self.async_step_band_days()
        if error is None:
            return await self._add(user_input)
        return await self._band_form(user_input, {"base": error})

    async def async_step_band_days(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """The days a band applies to, ticked one by one."""
        errors: dict[str, str] = {}
        if user_input is not None:
            ticked = set(user_input.get(CONF_BAND_DAYS, ()))
            self._chosen = [day.value for day in Day if day.value in ticked]
            band = {**self._band, CONF_BAND_DAYS: self._chosen}
            if not self._chosen:
                errors["base"] = "band_no_days"
            elif (error := self._band_error(band)) is None:
                return await self._add(band)
            else:
                # Back to the band's own form, where its hours can change too.
                return await self._band_form(self._band, {"base": error})
        return self.async_show_form(
            step_id="band_days",
            data_schema=self.add_suggested_values_to_schema(
                vol.Schema(
                    {
                        vol.Optional(CONF_BAND_DAYS): selector.SelectSelector(
                            selector.SelectSelectorConfig(
                                options=[day.value for day in Day],
                                multiple=True,
                                mode=selector.SelectSelectorMode.LIST,
                                translation_key="band_day",
                            )
                        )
                    }
                ),
                {CONF_BAND_DAYS: self._chosen} if self._chosen else {},
            ),
            errors=errors,
        )

    async def _band_form(
        self, suggested: dict[str, Any], errors: dict[str, str]
    ) -> SubentryFlowResult:
        labels = await async_common_strings(self.hass)
        return self.async_show_form(
            step_id="band",
            data_schema=self.add_suggested_values_to_schema(
                self._band_schema(labels), suggested
            ),
            errors=errors,
        )

    async def _add(self, band: dict[str, Any]) -> SubentryFlowResult:
        """Add a band to the plan, and review the bands so far."""
        self._bands.append(band)
        self._chosen = []
        return await self.async_step_bands()

    async def async_step_bands(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        """The bands so far, the hours still uncovered, and what to do next."""
        errors: dict[str, str] = {}
        if user_input is not None:
            kept = set(user_input.get(_KEEP, []))
            self._bands = [
                band for index, band in enumerate(self._bands) if str(index) in kept
            ]
            if user_input[_ACTION] == _ADD_BAND:
                return await self.async_step_band()
            if user_input[_ACTION] == _EDIT_PRICES:
                if self.source == "reconfigure":
                    return await self.async_step_reconfigure()
                return await self.async_step_details()
            if not self._plan().gaps():
                return self._save()
            errors["base"] = "plan_incomplete"
        labels = await async_common_strings(self.hass)
        return self.async_show_form(
            step_id="bands",
            data_schema=self._review_schema(labels),
            errors=errors,
            description_placeholders={"uncovered": _uncovered(self._plan(), labels)},
        )

    def _band_error(self, answers: dict[str, Any]) -> str | None:
        """Why a band cannot join the plan, or ``None`` if it can."""
        prices = prices_by_name(self._prices)
        try:
            band = band_from(answers, prices)
        except ValueError:
            return "band_hours"
        entered = [band_from(existing, prices) for existing in self._bands]
        if any(_overlap(band, other) for other in entered):
            return "band_overlaps"
        return None

    def _plan(self) -> Plan:
        return tariff_plan_from(self._details.get(CONF_NAME, ""), self._data()).plan

    def _data(self) -> dict[str, Any]:
        return {**self._details, CONF_PRICES: self._prices, CONF_BANDS: self._bands}

    def _unit(self) -> str:
        """What a price is per, in the household's currency."""
        return f"{self._currency()}/kWh"

    def _per_day(self, labels: dict[str, str]) -> str:
        """What a daily charge is in, translated: "AUD/day", "EUR/día".

        A field with no unit left a household unsure whether to type a charge in
        dollars or cents (HEA-277, discussion 58).
        """
        return labels.get("plan_per_day", "{currency}/day").replace(
            "{currency}", self._currency()
        )

    def _currency(self) -> str:
        return str(self._get_entry().data.get(CONF_CURRENCY, DEFAULT_CURRENCY))

    def _details_schema(self, labels: dict[str, str]) -> vol.Schema:
        # Labelled here rather than by translation key: a select inside the list
        # of prices is drawn by the list, not by the form (HEA-264).
        period = selector.SelectSelector(
            selector.SelectSelectorConfig(
                options=[
                    selector.SelectOptionDict(
                        value=value.value, label=labels.get(key, default)
                    )
                    for value, (key, default) in _PERIOD_LABELS.items()
                ],
                mode=selector.SelectSelectorMode.DROPDOWN,
            )
        )
        per_kwh = selector.NumberSelector(
            selector.NumberSelectorConfig(
                step="any",
                mode=selector.NumberSelectorMode.BOX,
                unit_of_measurement=self._unit(),
            )
        )
        return vol.Schema(
            {
                vol.Required(CONF_NAME): selector.TextSelector(),
                # Any sign: an energy-tax credit can outweigh the standing
                # charge, so the plan pays the household by the day (issue 73).
                vol.Required(CONF_PLAN_DAILY_CHARGE, default=0): (
                    selector.NumberSelector(
                        selector.NumberSelectorConfig(
                            step="any",
                            mode=selector.NumberSelectorMode.BOX,
                            unit_of_measurement=self._per_day(labels),
                        )
                    )
                ),
                vol.Optional(CONF_PLAN_DEMAND_CHARGE_ENTITY): DEMAND_CHARGE,
                vol.Required(CONF_PLAN_EXPORT_PRICE, default=0): per_kwh,
                vol.Optional(CONF_PLAN_EXPORT_ALLOWANCE): _ALLOWANCE,
                vol.Optional(CONF_PLAN_EXPORT_PRICE_AFTER): per_kwh,
                vol.Optional(CONF_PLAN_EXPORT_PRICE_ENTITY): _MARKET_PRICE,
                vol.Optional(CONF_PLAN_EXPORT_PRICE_ADD): per_kwh,
                vol.Optional(CONF_PLAN_EXPORT_PRICE_MULTIPLY): _MULTIPLIER,
                # Capped for a new plan, the way most offers that pay for export
                # pay: what was entered before stays as it was entered (HEA-258).
                vol.Required(
                    CONF_PLAN_EXPORT_CAP, default=ExportCap.MONTHLY.value
                ): selector.SelectSelector(
                    selector.SelectSelectorConfig(
                        options=[cap.value for cap in ExportCap],
                        mode=selector.SelectSelectorMode.LIST,
                        translation_key=CONF_PLAN_EXPORT_CAP,
                    )
                ),
                vol.Optional(CONF_PLAN_HOLIDAYS): selector.EntitySelector(
                    selector.EntitySelectorConfig(domain="calendar")
                ),
                vol.Optional(CONF_PLAN_IMPORT_PRICE_ENTITY): _MARKET_PRICE,
                vol.Optional(CONF_PLAN_IMPORT_PRICE_ADD): per_kwh,
                vol.Optional(CONF_PLAN_IMPORT_PRICE_MULTIPLY): _MULTIPLIER,
                vol.Optional(CONF_PRICES): selector.ObjectSelector(
                    selector.ObjectSelectorConfig(
                        fields={
                            CONF_NAME: selector.ObjectSelectorField(
                                selector=selector.TextSelector().serialize()[
                                    "selector"
                                ],
                                required=True,
                            ),
                            CONF_BAND_IMPORT_PRICE: selector.ObjectSelectorField(
                                selector=per_kwh.serialize()["selector"],
                                required=True,
                            ),
                            CONF_BAND_EXPORT_PRICE: selector.ObjectSelectorField(
                                selector=per_kwh.serialize()["selector"],
                            ),
                            CONF_BAND_EXPORT_ALLOWANCE: selector.ObjectSelectorField(
                                selector=_ALLOWANCE.serialize()["selector"],
                            ),
                            CONF_BAND_IMPORT_ALLOWANCE: selector.ObjectSelectorField(
                                selector=_ALLOWANCE.serialize()["selector"],
                            ),
                            CONF_BAND_IMPORT_ALLOWANCE_PERIOD: (
                                selector.ObjectSelectorField(
                                    selector=period.serialize()["selector"],
                                )
                            ),
                            CONF_BAND_IMPORT_PRICE_AFTER: selector.ObjectSelectorField(
                                selector=selector.TextSelector().serialize()[
                                    "selector"
                                ],
                            ),
                        },
                        multiple=True,
                        label_field=CONF_NAME,
                        translation_key="plan_price",
                    )
                ),
                # Left out of the comparison, and still read for the days the
                # household was on it (HEA-307).
                vol.Optional(CONF_PLAN_ARCHIVED, default=False): (
                    selector.BooleanSelector()
                ),
                # One plan at most: ticking it here moves it (HEA-306).
                vol.Optional(CONF_PLAN_WITHOUT_INSTALLATION, default=False): (
                    selector.BooleanSelector()
                ),
            }
        )

    def _band_schema(self, labels: dict[str, str]) -> vol.Schema:
        options = [
            selector.SelectOptionDict(
                value=price[CONF_NAME], label=self._price_label(price, labels)
            )
            for price in self._prices
        ]
        return vol.Schema(
            {
                vol.Required(CONF_BAND_DAYS, default=Days.EVERY_DAY.value): (
                    selector.SelectSelector(
                        selector.SelectSelectorConfig(
                            options=[*(days.value for days in Days), _CHOOSE_DAYS],
                            mode=selector.SelectSelectorMode.LIST,
                            translation_key=CONF_BAND_DAYS,
                        )
                    )
                ),
                vol.Required(CONF_BAND_START): _HOUR_FROM,
                vol.Required(CONF_BAND_END): _HOUR_TO,
                vol.Required(CONF_BAND_PRICE): selector.SelectSelector(
                    selector.SelectSelectorConfig(
                        options=options, mode=selector.SelectSelectorMode.DROPDOWN
                    )
                ),
            }
        )

    def _review_schema(self, labels: dict[str, str]) -> vol.Schema:
        prices = prices_by_name(self._prices)
        options = [
            selector.SelectOptionDict(
                value=str(index),
                label=_band_label(
                    band_from(band, prices),
                    self._price_label(prices[band[CONF_BAND_PRICE]], labels),
                    labels,
                ),
            )
            for index, band in enumerate(self._bands)
        ]
        return vol.Schema(
            {
                vol.Optional(
                    _KEEP, default=[option["value"] for option in options]
                ): selector.SelectSelector(
                    selector.SelectSelectorConfig(
                        options=options,
                        multiple=True,
                        mode=selector.SelectSelectorMode.LIST,
                    )
                ),
                vol.Required(_ACTION, default=_ADD_BAND): selector.SelectSelector(
                    selector.SelectSelectorConfig(
                        options=[_ADD_BAND, _EDIT_PRICES, _SAVE],
                        mode=selector.SelectSelectorMode.LIST,
                        translation_key="plan_action",
                    )
                ),
            }
        )

    def _price_label(self, price: Mapping[str, Any], labels: dict[str, str]) -> str:
        """A price as a band offers it: "Peak (0.31 EUR/kWh, export 0.12 EUR/kWh)"."""
        unit = self._unit()
        figures = f"{_figure(price[CONF_BAND_IMPORT_PRICE])} {unit}"
        if (allowance := price.get(CONF_BAND_IMPORT_ALLOWANCE)) is not None:
            period = AllowancePeriod(
                price.get(CONF_BAND_IMPORT_ALLOWANCE_PERIOD, AllowancePeriod.DAY)
            )
            key, default = _IMPORT_ALLOWANCE_LABELS[period]
            figures = labels.get(key, default).format(
                price=figures,
                allowance=_figure(allowance),
                after=price.get(CONF_BAND_IMPORT_PRICE_AFTER, ""),
            )
        export = price.get(CONF_BAND_EXPORT_PRICE)
        allowance = price.get(CONF_BAND_EXPORT_ALLOWANCE)
        if export is not None and allowance is not None:
            template = labels.get(
                "plan_band_export_allowance",
                "export {price} on the first {allowance} kWh a day",
            )
            figures += ", " + template.format(
                price=f"{_figure(export)} {unit}", allowance=_figure(allowance)
            )
        elif export is not None:
            template = labels.get("plan_band_export", "export {price}")
            figures += f", {template.format(price=f'{_figure(export)} {unit}')}"
        return f"{price[CONF_NAME]} ({figures})"

    def _save(self) -> SubentryFlowResult:
        """Save the plan.

        Ticked as the plan the household would be on without its installation,
        it takes that from any other plan: only one can be (HEA-306).
        """
        data = self._data()
        entry = self._get_entry()
        if data.get(CONF_PLAN_WITHOUT_INSTALLATION):
            editing = (
                self._get_reconfigure_subentry().subentry_id
                if self.source == "reconfigure"
                else None
            )
            ticked = [
                subentry
                for subentry in entry.subentries.values()
                if subentry.subentry_id != editing
                and subentry.data.get(CONF_PLAN_WITHOUT_INSTALLATION)
            ]
            # Collected first: updating a subentry replaces the mapping read.
            for subentry in ticked:
                self.hass.config_entries.async_update_subentry(
                    entry,
                    subentry,
                    data={
                        key: value
                        for key, value in subentry.data.items()
                        if key != CONF_PLAN_WITHOUT_INSTALLATION
                    },
                )
        if self.source == "reconfigure":
            return self.async_update_and_abort(
                entry,
                self._get_reconfigure_subentry(),
                title=data[CONF_NAME],
                data=data,
            )
        return self.async_create_entry(title=data[CONF_NAME], data=data)


def _details_of(answers: Mapping[str, Any]) -> dict[str, Any]:
    """A plan's details from the form's answers; each tick box only where ticked."""
    details = {key: answers[key] for key in _DETAIL_KEYS if key in answers}
    for ticked in (CONF_PLAN_ARCHIVED, CONF_PLAN_WITHOUT_INSTALLATION):
        if not details.get(ticked):
            details.pop(ticked, None)
    return details


def _details_errors(
    answers: Mapping[str, Any], prices: list[dict[str, Any]], *, at_market: bool
) -> dict[str, str]:
    """Why a plan's details cannot be saved, by field; empty if they can."""
    errors: dict[str, str] = {}
    if (answers.get(CONF_PLAN_EXPORT_ALLOWANCE) is None) != (
        answers.get(CONF_PLAN_EXPORT_PRICE_AFTER) is None
    ):
        # Export beyond an allowance would otherwise go unpaid unasked.
        errors[CONF_PLAN_EXPORT_ALLOWANCE] = "export_allowance"
    for entity, add, multiply in _ADJUSTMENTS:
        if not answers.get(entity) and (
            answers.get(add) is not None or answers.get(multiply) is not None
        ):
            # A plan's own prices are typed as charged, so there is nothing to
            # adjust, and an adjustment kept silently would wait for an entity.
            errors[add] = "market_adjustment"
    if not at_market and (error := _prices_error(prices)) is not None:
        errors[CONF_PRICES] = error
    return errors


def _prices_error(prices: list[dict[str, Any]]) -> str | None:
    """Why a list of prices cannot be a plan's, or ``None`` if it can."""
    if not prices:
        return "no_prices"
    names = [price[CONF_NAME] for price in prices]
    if len(set(names)) != len(names):
        return "price_names"
    if any(
        price.get(CONF_BAND_EXPORT_ALLOWANCE) is not None
        and price.get(CONF_BAND_EXPORT_PRICE) is None
        for price in prices
    ):
        # An allowance limits the price's own export price, so needs one.
        return "price_allowance"
    for price in prices:
        after = price.get(CONF_BAND_IMPORT_PRICE_AFTER) or None
        if (price.get(CONF_BAND_IMPORT_ALLOWANCE) is None) != (after is None):
            # Import beyond an allowance would otherwise be charged nothing.
            return "import_allowance"
        if after is not None and (after not in names or after == price[CONF_NAME]):
            # It names one of the plan's other prices, which a renamed or
            # removed price no longer is (HEA-264).
            return "import_price_after"
    return None


def _renamed(
    before: list[dict[str, Any]],
    after: list[dict[str, Any]],
    bands: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """The bands, each naming its price as the edited list names it.

    A name still in the list is kept. A name gone from it was renamed if the
    price where it stood now has a name the list did not have before, and the
    band follows it; otherwise its price was removed, and so is the band.
    """
    old: list[str] = [price[CONF_NAME] for price in before]
    new: list[str] = [price[CONF_NAME] for price in after]

    def renamed(name: str) -> str | None:
        if name in new:
            return name
        index = old.index(name) if name in old else len(new)
        if index < len(new) and new[index] not in old:
            return new[index]
        return None

    kept = []
    for band in bands:
        name = renamed(band[CONF_BAND_PRICE])
        if name is not None:
            kept.append({**band, CONF_BAND_PRICE: name})
    return kept


def _hours_error(answers: Mapping[str, Any]) -> str | None:
    """Why a band's hours cannot be a band's, or ``None`` if they can."""
    try:
        Band(
            Days.EVERY_DAY,
            int(answers[CONF_BAND_START]),
            int(answers[CONF_BAND_END]),
            Decimal(0),
        )
    except ValueError:
        return "band_hours"
    return None


def _figure(value: object) -> str:
    """A typed price as the figure typed: 0.31, not its nearest binary float."""
    return str(Decimal(str(value)))


def _overlap(band: Band, other: Band) -> bool:
    """Whether two bands price some hour of some day both at once."""
    return bool(band.covers & other.covers) and bool(band.hours & other.hours)


def _uncovered(plan: Plan, labels: dict[str, str]) -> str:
    """The hours no band covers yet, a line for each set of days missing them."""
    lines = [
        f"{_days_label(gap.days, labels)}: {_hour_ranges(gap.hours)}"
        for gap in plan.gaps()
        if gap.covered_by == 0
    ]
    if not lines:
        return labels.get("plan_all_covered", "Every hour is covered.")
    template = labels.get("plan_uncovered", "Not priced yet:\n{hours}")
    return template.format(hours="\n".join(lines))


def _band_label(band: Band, price: str, labels: dict[str, str]) -> str:
    """A band as the review lists it: its days, hours and price."""
    days = (
        _label(_DAYS_LABELS[band.days], labels)
        if isinstance(band.days, Days)
        else _days_label(band.days, labels)
    )
    return f"{days} {band.start:02d}:00-{band.end:02d}:00: {price}"


def _days_label(days: Iterable[Day], labels: dict[str, str]) -> str:
    """Days in a word where they have one, "Weekends", else one by one."""
    chosen = frozenset(days)
    if chosen in _NAMED_DAYS:
        return _label(_NAMED_DAYS[chosen], labels)
    return ", ".join(_label(_DAY_LABELS[day], labels) for day in Day if day in chosen)


def _hour_ranges(hours: tuple[int, ...]) -> str:
    """Consecutive hours as ranges: 0-7 and 22-23 read 00:00-08:00, 22:00-24:00."""
    ranges: list[tuple[int, int]] = []
    for hour in hours:
        if ranges and ranges[-1][1] == hour:
            ranges[-1] = (ranges[-1][0], hour + 1)
        else:
            ranges.append((hour, hour + 1))
    return ", ".join(f"{start:02d}:00-{end:02d}:00" for start, end in ranges)


def _label(key_and_default: tuple[str, str], labels: dict[str, str]) -> str:
    key, default = key_and_default
    return labels.get(key, default)
