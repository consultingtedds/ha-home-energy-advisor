"""What the Energy Dashboard holds of the house, and what differs here (ADR-0030).

The house inputs are this integration's own, prefilled from the Energy Dashboard
and never followed. The Energy Dashboard is still the place a household is
encouraged to enter them, so a change there is noticed and offered: a Repair
lists what differs, and the household takes the Energy Dashboard's or keeps
their own. Nothing is applied without that answer, because a household may keep
better meters here on purpose.

Batteries (HEA-220) and grid meters (HEA-221) are compared here, each on its own
and listed together.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from types import MappingProxyType
from typing import TYPE_CHECKING, Any

from homeassistant.components.energy.data import async_get_manager
from homeassistant.config_entries import ConfigSubentry
from homeassistant.const import CONF_NAME
from homeassistant.core import callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers import translation

from .const import (
    CONF_BATTERY_CAPACITY_ENTITY,
    CONF_BATTERY_CAPACITY_KWH,
    CONF_BATTERY_CHARGE_ENTITY,
    CONF_BATTERY_DISCHARGE_ENTITY,
    CONF_BATTERY_SOC_ENTITY,
    CONF_ENERGY_DASHBOARD_ANSWERED,
    CONF_FIXED_PRICE,
    CONF_GENERATION_ENTITY,
    CONF_GRID_EXPORT_ENTITY,
    CONF_GRID_IMPORT_ENTITY,
    CONF_PRICE_ENTITY,
    DOMAIN,
    SUBENTRY_TYPE_BATTERY,
    SUBENTRY_TYPE_GRID,
)
from .discovery import source_unit
from .engine.energy_source import EnergyUnit, energy_unit
from .house_inputs import (
    Battery,
    GridMeter,
    batteries_of,
    battery_from,
    grid_meter_from,
    grid_meters_of,
)
from .issues import (
    ISSUE_ENERGY_DASHBOARD_CHANGED,
    async_ask,
    async_clear,
    energy_dashboard_changed_issue_id,
)

if TYPE_CHECKING:
    from collections.abc import Callable, Iterable, Mapping

    from homeassistant.config_entries import ConfigEntry
    from homeassistant.core import HomeAssistant

# The two sides of the house remembered once answered for, as keys of the answer.
_BATTERIES = "batteries"
_GRID = "grid"


async def async_energy_prefs(hass: HomeAssistant) -> Any:  # noqa: ANN401 - untyped HA prefs
    """The Energy Dashboard's preferences, or ``None`` where it has none.

    Best-effort, as every read of them is: a household with no Energy Dashboard
    is ordinary, and nothing here is a precondition for the figures.
    """
    try:
        manager = await async_get_manager(hass)
    except Exception:  # noqa: BLE001 - optional; it must never block anything
        return None
    return legacy_prefs(manager.data)


# Home Assistant 2027.1 (energy store version 2) keeps every source in `sources`
# with a resource and a type, and every device in `devices` with a resource.
# These are the old names of each, as the core's own `energy/get_prefs` still
# sends them.
_LEGACY_SOURCE_TYPES: Mapping[tuple[str, str], str] = MappingProxyType(
    {
        ("electricity", "meter"): "grid",
        ("electricity", "production"): "solar",
        ("electricity", "storage"): "battery",
        ("electricity", "home"): "home",
        ("gas", "meter"): "gas",
        ("water", "meter"): "water",
        ("heat", "meter"): "heat",
    }
)
_LEGACY_DEVICE_KEYS: Mapping[str, str] = MappingProxyType(
    {
        "electricity": "device_consumption",
        "gas": "device_consumption_gas",
        "water": "device_consumption_water",
        "heat": "device_consumption_heat",
    }
)


def legacy_prefs(prefs: Any) -> Any:  # noqa: ANN401 - untyped HA prefs
    """The Energy Dashboard's preferences in the shape of before 2027.1.

    Every reader here knows the preferences of before Home Assistant 2027.1.
    From 2027.1 they are turned back into that shape: a source gets its old
    type and `rate_config` becomes `power_config` again, and the devices are
    split by resource. Older preferences are returned as they are.
    """
    if not prefs or "sources" not in prefs:
        return prefs
    sources = []
    for source in prefs["sources"]:
        old_type = _LEGACY_SOURCE_TYPES.get(
            (source.get("resource"), source.get("type"))
        )
        if old_type is None:
            continue
        legacy = {key: value for key, value in source.items() if key != "resource"}
        legacy["type"] = old_type
        if "rate_config" in legacy:
            legacy["power_config"] = legacy.pop("rate_config")
        sources.append(legacy)
    devices: dict[str, list[Any]] = {key: [] for key in _LEGACY_DEVICE_KEYS.values()}
    for device in prefs.get("devices", []):
        if (key := _LEGACY_DEVICE_KEYS.get(device.get("resource"))) is not None:
            devices[key].append(
                {name: value for name, value in device.items() if name != "resource"}
            )
    return {**prefs, "energy_sources": sources, **devices}


def export_price_of(
    hass: HomeAssistant,
    prefs: Any,  # noqa: ANN401 - untyped Energy Dashboard preference structure
) -> tuple[str | None, Decimal | None]:
    """What a household is paid for exporting, following this integration's own.

    As `export_price_in`, except that export credited by the compensation total
    this integration provides is priced at the export price sensor that total is
    built from (HEA-331). A capped plan's export reaches the Energy Dashboard as
    that total, which has no rate in it, while what each kWh exported is worth
    is still the plan's export price.
    """
    return export_price_in(prefs, own_compensations(hass))


@callback
def own_compensations(hass: HomeAssistant) -> dict[str, str]:
    """Each export compensation total provided here, with the price it is paid at.

    Keyed by the total's entity, valued by the export price sensor beside it,
    as the price sensors name their unique ids.
    """
    registry = er.async_get(hass)
    found: dict[str, str] = {}
    for entity in registry.entities.values():
        if entity.platform != DOMAIN or not entity.unique_id.endswith(
            _OWN_COMPENSATION
        ):
            continue
        price = registry.async_get_entity_id(
            "sensor",
            DOMAIN,
            entity.unique_id.removesuffix(_OWN_COMPENSATION) + _OWN_EXPORT_PRICE,
        )
        if price is not None:
            found[entity.entity_id] = price
    return found


# The ends of the price sensors' unique ids, `{entry}_current_plan_{key}`.
_OWN_COMPENSATION = "_current_plan_export_compensation"
_OWN_EXPORT_PRICE = "_current_plan_export_price"


def export_price_in(
    prefs: Any,  # noqa: ANN401 - untyped Energy Dashboard preference structure
    own: Mapping[str, str] = MappingProxyType({}),
) -> tuple[str | None, Decimal | None]:
    """What a household is paid for exporting, as an entity or a flat number.

    Home Assistant holds a grid source's flows two ways: on the source itself
    from 2026.9, and as lists before that, with `hacs.json` supporting back to
    2026.7. A stored preference is migrated to the newer shape when it is loaded,
    so both are live and neither can be assumed - the config flow's prefill reads
    them the same way, for the same reason.

    The first grid source that names a price wins. A household can hold more than
    one - pricing a standing charge means declaring one - and a grid that exports
    nothing simply offers neither answer.

    Neither is returned for a household who tracks export as a compensation
    statistic rather than a rate: there is no price in that, and a guessed one
    would be worse than the honest nothing they get today. The one exception is
    a total in `own`, which maps a compensation total to the price entity it is
    built from: that entity is returned, as `export_price_of` asks (HEA-331).

    Read here for both the engine and the settings that show it (HEA-250), so
    the price a household is shown is the one the figures use.
    """
    # `prefs` is None on a household with no Energy Dashboard configured, which
    # is ordinary - the nesting reader guards the same way for the same reason.
    for source in (prefs.get("energy_sources") or []) if prefs else []:
        if source.get("type") != "grid":
            continue
        entity, number, compensation = _export_side(source)
        if entity:
            return str(entity), None
        if compensation in own:
            return own[compensation], None
        if number is not None:
            try:
                return None, Decimal(str(number))
            except InvalidOperation:
                return None, None
    return None, None


def _export_side(source: Mapping[str, Any]) -> tuple[Any, Any, Any]:
    """A grid source's export price entity, price number and compensation total.

    Read by shape, never by falling back from one to the other. The two do not
    name this the same: on a `flow_to` entry the export price is
    `entity_energy_price`, while on the source that key is the *import* price
    and the export one carries a suffix. Treating the source as a flow therefore
    reads the import price and calls it export - which is what 0.8.0 did, on the
    shape most households are on (HEA-209).
    """
    if exports := source.get("flow_to"):
        flow = exports[0]
        return (
            flow.get("entity_energy_price"),
            flow.get("number_energy_price"),
            flow.get("stat_compensation"),
        )
    return (
        source.get("entity_energy_price_export"),
        source.get("number_energy_price_export"),
        source.get("stat_compensation"),
    )


async def async_export_price_said(hass: HomeAssistant, prefs: Any) -> str:  # noqa: ANN401 - untyped HA prefs
    """Which export price is in use and where it is changed, translated.

    For the grid settings, where a household looks for it and finds only the
    import price: the export price is the Energy Dashboard's, never a copy kept
    here (ADR-0026), so they are told which one it is rather than given a field
    (HEA-250, discussion 48).
    """
    entity, number = export_price_of(hass, prefs)
    strings = await translation.async_get_translations(
        hass, hass.config.language, "common", {DOMAIN}
    )
    prefix = f"component.{DOMAIN}.common."
    if entity is not None and export_price_in(prefs)[0] is None:
        # Not named in the Energy Dashboard, so followed from our own total.
        return strings.get(f"{prefix}export_price_own", _SAID_OWN).replace(
            "{entity}", entity
        )
    if entity is not None:
        return strings.get(f"{prefix}export_price_entity", _SAID_ENTITY).replace(
            "{entity}", entity
        )
    if number is not None:
        return strings.get(f"{prefix}export_price_fixed", _SAID_FIXED).replace(
            "{price}", str(number)
        )
    return strings.get(f"{prefix}export_price_none", _SAID_NONE)


# Fallbacks only; the translated strings are the source.
_SAID_ENTITY = (
    "Exports are priced by {entity}, from your Energy Dashboard's grid settings. "
    "Change it there."
)
_SAID_OWN = (
    "Exports are priced by {entity}, your current plan's export price, which "
    "your Energy Dashboard's export compensation is built from. Change it on "
    "the plan."
)
_SAID_FIXED = (
    "Exports are priced at {price} per kWh, from your Energy Dashboard's grid "
    "settings. Change it there."
)
_SAID_NONE = (
    "No export price is set in your Energy Dashboard, so Could have earned stays "
    "at zero. Set one in its grid settings to see it."
)


def batteries_in(prefs: Any) -> list[dict[str, Any]]:  # noqa: ANN401 - untyped HA prefs
    """The Energy Dashboard's battery systems, each as a battery entry would hold it.

    Only those with both meters: a battery system always has both, and one
    without is not something this integration could count.
    """
    sources: Any = (prefs or {}).get("energy_sources", [])
    systems = [
        source
        for source in sources
        if source.get("type") == "battery"
        and source.get("stat_energy_to")
        and source.get("stat_energy_from")
    ]
    return [
        battery_answers(source, position)
        for position, source in enumerate(systems, start=1)
    ]


def battery_answers(
    source: Any,  # noqa: ANN401 - untyped Energy Dashboard preference structure
    position: int,
) -> dict[str, Any]:
    """One battery system's fields, under the names a battery entry uses."""
    answers: dict[str, Any] = {
        # Its own name where the Energy Dashboard has one; otherwise numbered,
        # the first simply "Battery", which is what a one-battery house expects.
        CONF_NAME: source.get("name")
        or ("Battery" if position == 1 else f"Battery {position}"),
        CONF_BATTERY_CHARGE_ENTITY: source["stat_energy_to"],
        CONF_BATTERY_DISCHARGE_ENTITY: source["stat_energy_from"],
    }
    if level := source.get("stat_soc"):
        answers[CONF_BATTERY_SOC_ENTITY] = level
    if (capacity := source.get("capacity")) is not None:
        answers[CONF_BATTERY_CAPACITY_KWH] = capacity
    return answers


def grid_meters_in(hass: HomeAssistant, prefs: Any) -> list[dict[str, Any]]:  # noqa: ANN401 - untyped HA prefs
    """The Energy Dashboard's grid sources, each as a grid entry would hold it.

    Only those whose import meter is an energy counter in kWh or Wh. A grid
    source can carry a fee instead - a daily standing charge declared as a
    "meter" so that it can be priced - and the figures are the cost of the
    energy used, not the bill, so a fee has no place in them (ADR-0032). The
    unit is what tells them apart, whatever either is called.
    """
    sources: Any = (prefs or {}).get("energy_sources", [])
    grids = [
        answers
        for source in sources
        if source.get("type") == "grid"
        and (answers := _grid_answers(source)) is not None
        and _counts_energy(hass, answers[CONF_GRID_IMPORT_ENTITY])
    ]
    for position, answers in enumerate(grids, start=1):
        # Numbered, the first simply "Grid", which is what a one-meter house
        # expects. The Energy Dashboard gives a grid source no name.
        answers[CONF_NAME] = "Grid" if position == 1 else f"Grid {position}"
    return grids


def priced(answers: Mapping[str, Any]) -> bool:
    """Whether an Energy Dashboard grid source carries a price to take with it.

    One tracked as a cost statistic rather than a rate carries none, which is an
    ordinary configuration; it is entered by hand with a price instead, and is
    not something a Repair could take.
    """
    return bool(answers.get(CONF_PRICE_ENTITY)) or (
        answers.get(CONF_FIXED_PRICE) is not None
    )


def _priced_grid_meters_in(hass: HomeAssistant, prefs: Any) -> list[dict[str, Any]]:  # noqa: ANN401 - untyped HA prefs
    return [grid for grid in grid_meters_in(hass, prefs) if priced(grid)]


def _grid_answers(source: Any) -> dict[str, Any] | None:  # noqa: ANN401 - untyped Energy Dashboard preference structure
    """One grid source's import meter, its price and its export meter.

    Read by shape, never by falling back from one to the other: from 2026.9 the
    flows sit on the source, before that in `flow_from`/`flow_to` lists, and the
    prices are named differently in the two (HEA-117, HEA-209). The import price
    is taken from the flow its meter came from, so one source's tariff is never
    paired with another's meter (HEA-118).

    ``None`` where the source meters no import.
    """
    imports = source.get("flow_from")
    exports = source.get("flow_to")
    flow = imports[0] if imports else source
    if not (meter := flow.get("stat_energy_from")):
        return None
    answers: dict[str, Any] = {CONF_GRID_IMPORT_ENTITY: meter}
    if price := flow.get("entity_energy_price"):
        answers[CONF_PRICE_ENTITY] = price
    elif (number := flow.get("number_energy_price")) is not None:
        answers[CONF_FIXED_PRICE] = number
    if exported := (
        exports[0].get("stat_energy_to") if exports else source.get("stat_energy_to")
    ):
        answers[CONF_GRID_EXPORT_ENTITY] = exported
    return answers


def dashboard_meters(prefs: Any) -> dict[str, frozenset[str]]:  # noqa: ANN401 - untyped HA prefs
    """Which sensors the Energy Dashboard uses in each house role (HEA-279).

    Keyed by the house input each role fills here, and every key present, empty
    where the Energy Dashboard uses nothing in it. Every register of a grid
    source counts, not only the first. The meters mean the same on both shapes
    of a grid source, so falling back from the lists to the source is safe for
    them, unlike for the prices (HEA-209).

    The setup checks read it: a `total` sensor is accepted only for a role the
    Energy Dashboard uses it in, because there its role says what it is.
    """
    used: dict[str, set[str]] = {key: set() for key in _DASHBOARD_ROLES}
    for source in (prefs or {}).get("energy_sources", []):
        for key, meter in _role_meters(source):
            used[key].add(meter)
    return {key: frozenset(meters) for key, meters in used.items()}


def dashboard_money(
    prefs: Any,  # noqa: ANN401 - untyped HA prefs
    cost_sensors: Mapping[str, str],
) -> dict[str, str]:
    """Each grid meter's cost or compensation statistic in the Energy Dashboard.

    Keyed by the money statistic, valued by the meter it prices (ADR-0045). The
    household's own where it chose one, otherwise the cost sensor Home Assistant
    made for the meter, which `cost_sensors` maps from the meter. On both shapes
    of a grid source: the flow lists before 2026.9, the source itself after.
    """
    money: dict[str, str] = {}
    for source in (prefs or {}).get("energy_sources", []):
        if source.get("type") == "grid":
            for flows, meter_key, money_key in _MONEY_OF_GRID:
                for flow in source.get(flows) or [source]:
                    money |= _money_of(flow, meter_key, money_key, cost_sensors)
    return money


def dashboard_compensation(
    prefs: Any,  # noqa: ANN401 - untyped HA prefs
    cost_sensors: Mapping[str, str],
) -> set[str]:
    """The money statistics among `dashboard_money` that export earned (HEA-329)."""
    earned: set[str] = set()
    for source in (prefs or {}).get("energy_sources", []):
        if source.get("type") == "grid":
            for flow in source.get("flow_to") or [source]:
                earned |= set(
                    _money_of(flow, "stat_energy_to", "stat_compensation", cost_sensors)
                )
    return earned


def grid_import_costs(
    prefs: Any,  # noqa: ANN401 - untyped HA prefs
    cost_sensors: Mapping[str, str],
) -> dict[str, tuple[str, str | None]]:
    """Each grid source's import meter, its cost statistic and the source's name.

    Only a source whose cost is recorded: the household's own statistic, or the
    cost sensor Home Assistant made for the meter. On both shapes of a grid
    source, as `dashboard_money` reads them.
    """
    found: dict[str, tuple[str, str | None]] = {}
    for source in (prefs or {}).get("energy_sources", []):
        if source.get("type") != "grid":
            continue
        for flow in source.get("flow_from") or [source]:
            meter = flow.get("stat_energy_from")
            statistic = flow.get("stat_cost") or cost_sensors.get(meter)
            if meter and statistic:
                found[meter] = (statistic, source.get("name"))
    return found


# A grid source's two sides: the list each sits in before 2026.9, its meter's
# key, and its money's.
_MONEY_OF_GRID = (
    ("flow_from", "stat_energy_from", "stat_cost"),
    ("flow_to", "stat_energy_to", "stat_compensation"),
)


def _money_of(
    flow: Any,  # noqa: ANN401 - untyped Energy Dashboard preference structure
    meter_key: str,
    money_key: str,
    cost_sensors: Mapping[str, str],
) -> dict[str, str]:
    """One flow's money statistic, keyed to its meter, where it has both."""
    meter = flow.get(meter_key)
    statistic = (flow.get(money_key) or cost_sensors.get(meter)) if meter else None
    return {statistic: meter} if statistic else {}


def _role_meters(source: Any) -> list[tuple[str, str]]:  # noqa: ANN401 - untyped Energy Dashboard preference structure
    """Each meter one Energy Dashboard source uses, with the house input it fills."""
    return [
        (key, meter)
        for key, flows, stat in _DASHBOARD_ROLES_OF.get(source.get("type"), ())
        for flow in (source.get(flows) if flows else None) or [source]
        if (meter := flow.get(stat))
    ]


# Each Energy Dashboard source type's meters: the house input it fills here, the
# list it sits in on the shape before 2026.9 (none for a type that never had
# one), and the key naming it.
_DASHBOARD_ROLES_OF: dict[Any, tuple[tuple[str, str | None, str], ...]] = {
    "grid": (
        (CONF_GRID_IMPORT_ENTITY, "flow_from", "stat_energy_from"),
        (CONF_GRID_EXPORT_ENTITY, "flow_to", "stat_energy_to"),
    ),
    "solar": ((CONF_GENERATION_ENTITY, None, "stat_energy_from"),),
    "battery": (
        (CONF_BATTERY_CHARGE_ENTITY, None, "stat_energy_to"),
        (CONF_BATTERY_DISCHARGE_ENTITY, None, "stat_energy_from"),
    ),
}
_DASHBOARD_ROLES = tuple(
    key for roles in _DASHBOARD_ROLES_OF.values() for key, _, _ in roles
)


def _counts_energy(hass: HomeAssistant, entity_id: str) -> bool:
    unit = source_unit(hass, entity_id)
    return unit is not None and energy_unit(unit) is not EnergyUnit.UNKNOWN


def answered(hass: HomeAssistant, prefs: Any) -> dict[str, list[list[str | None]]]:  # noqa: ANN401 - untyped HA prefs
    """The Energy Dashboard's house as it is remembered once answered for.

    Only what is compared, so renaming a battery there is not a change to ask
    about. JSON-shaped, because it is kept in the entry's data.
    """
    return {
        _BATTERIES: [
            list(_compared(battery_from("", answers)))
            for answers in batteries_in(prefs)
        ],
        _GRID: [
            list(_grid_compared(grid_meter_from("", answers)))
            for answers in _priced_grid_meters_in(hass, prefs)
        ],
    }


def _remembered(stored: Any) -> dict[str, Any]:  # noqa: ANN401 - entry data
    """What was answered for, as it is held now.

    The batteries alone before the grid meters were compared, so a list is
    what they were remembered as.
    """
    if isinstance(stored, list):
        return {_BATTERIES: stored}
    return dict(stored or {})


@dataclass(frozen=True)
class Differences:
    """What the Energy Dashboard holds that is not entered here, and the reverse.

    Batteries and grid meters apart, each matched on its own terms.
    """

    theirs: tuple[dict[str, Any], ...]
    ours: tuple[str, ...]
    grid_theirs: tuple[dict[str, Any], ...] = ()
    grid_ours: tuple[str, ...] = ()

    def __bool__(self) -> bool:
        """Whether there is anything to ask about."""
        return bool(self.theirs or self.ours or self.grid_theirs or self.grid_ours)


def differences_from(
    hass: HomeAssistant,
    prefs: Any,  # noqa: ANN401 - untyped HA prefs
    entry: ConfigEntry,
) -> Differences:
    """Every battery and grid meter held on only one side, or held differently.

    A battery is matched by its meters, which is what makes it the same
    battery. A level and capacity in the Energy Dashboard are compared too,
    since that is where a household is told to add them; where the Energy
    Dashboard holds neither, a level entered here is not a difference, because
    there is nothing to take. A battery reading its capacity from a sensor is
    compared on its level alone.

    A grid meter is matched by its import meter, price and export meter
    together, since a register priced differently is a different answer.

    An Energy Dashboard with none of one kind asks nothing about that kind:
    there is nothing in it to take, and offering to remove everything entered
    here would be a question no household needs.
    """
    theirs, ours = _unmatched(batteries_in(prefs), batteries_of(entry), _holds)
    grid_theirs, grid_ours = _unmatched(
        _priced_grid_meters_in(hass, prefs), grid_meters_of(entry), _grid_holds
    )
    return Differences(
        theirs=theirs, ours=ours, grid_theirs=grid_theirs, grid_ours=grid_ours
    )


def _unmatched[T](
    offered: list[dict[str, Any]],
    ours: Mapping[str, T],
    holds: Callable[[T, Mapping[str, Any]], bool],
) -> tuple[tuple[dict[str, Any], ...], tuple[str, ...]]:
    if not offered:
        return (), ()
    matched: set[str] = set()
    theirs: list[dict[str, Any]] = []
    for answers in offered:
        match = next(
            (
                entry_id
                for entry_id, held in ours.items()
                if entry_id not in matched and holds(held, answers)
            ),
            None,
        )
        if match is None:
            theirs.append(answers)
        else:
            matched.add(match)
    return tuple(theirs), tuple(
        entry_id for entry_id in ours if entry_id not in matched
    )


def _holds(battery: Battery, answers: Mapping[str, Any]) -> bool:
    """Whether a battery entered here is the Energy Dashboard's, as it holds it."""
    offered = battery_from("", answers)
    if (battery.charge, battery.discharge) != (offered.charge, offered.discharge):
        return False
    if not offered.knows_its_contents:
        return True
    if battery.capacity_entity is not None:
        # Its capacity follows the battery's own sensor, and rightly drifts from
        # the figure typed into the Energy Dashboard as the battery ages; taking
        # theirs would drop the sensor (ADR-0035).
        return battery.level == offered.level
    return (battery.level, battery.capacity) == (offered.level, offered.capacity)


def _grid_holds(grid: GridMeter, answers: Mapping[str, Any]) -> bool:
    """Whether a grid meter entered here is the Energy Dashboard's, as it holds it."""
    return _grid_compared(grid) == _grid_compared(grid_meter_from("", answers))


def _compared(battery: Battery) -> tuple[str | None, ...]:
    """A battery as it is compared: its meters, and its contents where known."""
    contents = (
        (battery.level, str(battery.capacity))
        if battery.knows_its_contents
        else (None, None)
    )
    return (battery.charge, battery.discharge, *contents)


def _grid_compared(grid: GridMeter) -> tuple[str | None, ...]:
    """A grid meter as it is compared: its meters and what prices its import."""
    fixed = None if grid.fixed_price is None else str(grid.fixed_price)
    return (grid.imported, grid.price_entity, fixed, grid.exported)


def taken(answers: Mapping[str, Any]) -> dict[str, Any]:
    """An Energy Dashboard battery as it is taken.

    A level without a capacity is left behind. The Energy Dashboard holds the
    two apart, and a percentage this integration cannot turn into kWh would be
    refused on the form (HEA-178); taken without it, the battery is still
    counted, and adding the capacity there brings the level with it.
    """
    if answers.get(CONF_BATTERY_CAPACITY_KWH) is not None:
        return dict(answers)
    return {
        key: value for key, value in answers.items() if key != CONF_BATTERY_SOC_ENTITY
    }


async def async_check(hass: HomeAssistant, entry: ConfigEntry, prefs: Any) -> None:  # noqa: ANN401
    """Ask about the Energy Dashboard's house where it differs from what is here.

    Not asked again once answered: the Energy Dashboard as it stood when the
    household kept their own is remembered, and only a further change there
    raises the question once more. Setup remembers it too, since choosing which
    of its batteries and grid meters to take is that same answer.

    An answer given before grid meters were compared counts for the grid as the
    Energy Dashboard holds it now. Every such household chose its grid meter at
    setup, and nothing in the Energy Dashboard has changed to ask about.
    """
    issue_id = energy_dashboard_changed_issue_id(entry.entry_id)
    current = answered(hass, prefs)
    remembered = _remembered(entry.data.get(CONF_ENERGY_DASHBOARD_ANSWERED))
    if _GRID not in remembered:
        remembered[_GRID] = current[_GRID]
        hass.config_entries.async_update_entry(
            entry, data={**entry.data, CONF_ENERGY_DASHBOARD_ANSWERED: remembered}
        )
    found = differences_from(hass, prefs, entry)
    if not found or remembered == current:
        async_clear(hass, issue_id)
        return
    async_ask(
        hass,
        issue_id,
        ISSUE_ENERGY_DASHBOARD_CHANGED,
        placeholders=await async_listed_differences(hass, found, entry),
        fix_data={"entry_id": entry.entry_id},
    )


async def async_listed_differences(
    hass: HomeAssistant, found: Differences, entry: ConfigEntry
) -> dict[str, str]:
    """Each side's batteries and grid meters as lines a Repair can show.

    The Energy Dashboard's batteries are listed as they will be taken, not as it
    holds them: a level without a capacity is left behind (`taken`), and listing
    it promised what taking it did not do (HEA-236). Where one is left behind the
    line says so, in the household's language; everything else is names, entity
    ids, prices and capacities, which read the same in every language.
    """
    left_out = await _left_out_note(hass)
    batteries = batteries_of(entry)
    grids = grid_meters_of(entry)
    return {
        "theirs": _lines(
            [
                *(
                    _battery_line(battery_from(a[CONF_NAME], taken(a)))
                    + (f" ({left_out})" if _level_left_behind(a) else "")
                    for a in found.theirs
                ),
                *(
                    _grid_line(grid_meter_from(a[CONF_NAME], a))
                    for a in found.grid_theirs
                ),
            ]
        ),
        "ours": _lines(
            [
                *(_battery_line(batteries[battery_id]) for battery_id in found.ours),
                *(_grid_line(grids[grid_id]) for grid_id in found.grid_ours),
            ]
        ),
    }


def _level_left_behind(answers: Mapping[str, Any]) -> bool:
    return bool(answers.get(CONF_BATTERY_SOC_ENTITY)) and (
        CONF_BATTERY_SOC_ENTITY not in taken(answers)
    )


async def _left_out_note(hass: HomeAssistant) -> str:
    """The note on a battery whose level is left behind, translated."""
    strings = await translation.async_get_translations(
        hass, hass.config.language, "common", {DOMAIN}
    )
    return strings.get(
        f"component.{DOMAIN}.common.repair_level_left_out",
        "level left out: add its capacity",
    )


def _lines(lines: Iterable[str]) -> str:
    return "\n".join(lines) or "-"


def _battery_line(battery: Battery) -> str:
    return _line(
        battery.name,
        battery.charge,
        battery.discharge,
        battery.level,
        f"{battery.capacity} kWh" if battery.capacity is not None else None,
        battery.capacity_entity,
    )


def _grid_line(grid: GridMeter) -> str:
    return _line(
        grid.name,
        grid.imported,
        grid.price_entity
        or (None if grid.fixed_price is None else str(grid.fixed_price)),
        grid.exported,
    )


def _line(name: str, *parts: str | None) -> str:
    return f"- {name}: " + ", ".join(part for part in parts if part)


def async_take(hass: HomeAssistant, entry: ConfigEntry, prefs: Any) -> None:  # noqa: ANN401
    """Make the batteries and grid meters entered here the Energy Dashboard's.

    As an edit would. One held on both sides with the same meters keeps its
    entry and its name, and takes the Energy Dashboard's other answers, so its
    figures carry on. One only in the Energy Dashboard is added, and one only
    here is removed.
    """
    found = differences_from(hass, prefs, entry)
    _replace(
        hass,
        entry,
        subentry_type=SUBENTRY_TYPE_BATTERY,
        theirs=[taken(answers) for answers in found.theirs],
        left=list(found.ours),
        meters=(CONF_BATTERY_CHARGE_ENTITY, CONF_BATTERY_DISCHARGE_ENTITY),
        # The Energy Dashboard has no capacity sensor to offer, so taking its
        # answers is no reason to lose one (ADR-0035).
        kept=(CONF_BATTERY_CAPACITY_ENTITY,),
    )
    _replace(
        hass,
        entry,
        subentry_type=SUBENTRY_TYPE_GRID,
        theirs=[dict(answers) for answers in found.grid_theirs],
        left=list(found.grid_ours),
        meters=(CONF_GRID_IMPORT_ENTITY,),
    )
    async_keep(hass, entry, prefs)


def _replace(  # noqa: PLR0913 - each argument is one side of the replacement
    hass: HomeAssistant,
    entry: ConfigEntry,
    *,
    subentry_type: str,
    theirs: list[dict[str, Any]],
    left: list[str],
    meters: tuple[str, ...],
    kept: tuple[str, ...] = (),
) -> None:
    """Put the Energy Dashboard's in place of ours, keeping what matches by meter.

    `kept` are answers only an entry here can hold, carried over from ours.
    """
    for answers in theirs:
        same = next(
            (
                entry_id
                for entry_id in left
                if all(
                    entry.subentries[entry_id].data.get(key) == answers[key]
                    for key in meters
                )
            ),
            None,
        )
        if same is None:
            hass.config_entries.async_add_subentry(
                entry,
                ConfigSubentry(
                    data=MappingProxyType(answers),
                    subentry_type=subentry_type,
                    title=answers[CONF_NAME],
                    unique_id=None,
                ),
            )
            continue
        left.remove(same)
        subentry = entry.subentries[same]
        hass.config_entries.async_update_subentry(
            entry,
            subentry,
            data={
                **answers,
                **{key: subentry.data[key] for key in kept if key in subentry.data},
                CONF_NAME: subentry.data.get(CONF_NAME, subentry.title),
            },
        )
    for entry_id in left:
        hass.config_entries.async_remove_subentry(entry, entry_id)


def async_keep(hass: HomeAssistant, entry: ConfigEntry, prefs: Any) -> None:  # noqa: ANN401
    """Remember the Energy Dashboard as it stands, so it is not offered again."""
    hass.config_entries.async_update_entry(
        entry,
        data={**entry.data, CONF_ENERGY_DASHBOARD_ANSWERED: answered(hass, prefs)},
    )
    async_clear(hass, energy_dashboard_changed_issue_id(entry.entry_id))
