from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import TYPE_CHECKING, cast
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from homeassistant.config_entries import ConfigEntryState, ConfigSubentryData
from homeassistant.const import CONF_NAME, UnitOfEnergy
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers import issue_registry as ir
from homeassistant.setup import async_setup_component
from homeassistant.util.unit_conversion import EnergyConverter
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry,
    async_fire_time_changed,
)

from custom_components.home_energy_advisor import issues
from custom_components.home_energy_advisor.const import (
    CONF_BATTERY_CAPACITY_KWH,
    CONF_BATTERY_CHARGE_ENTITY,
    CONF_BATTERY_CHARGING,
    CONF_BATTERY_DISCHARGE_ENTITY,
    CONF_BATTERY_SOC_ENTITY,
    CONF_CURRENCY,
    CONF_ENERGY_ENTITY,
    CONF_GENERATION_ENTITY,
    CONF_GRID_EXPORT_ENTITY,
    CONF_GRID_IMPORT_ENTITY,
    CONF_HOUSE_CONSUMPTION_ENTITY,
    CONF_POWER_ENTITY,
    CONF_PRICE_ENTITY,
    DOMAIN,
    SERVICE_RESET_TOTALS,
    SUBENTRY_TYPE_DEVICE,
)
from custom_components.home_energy_advisor.coordinator import unreconciled_limit
from custom_components.home_energy_advisor.diagnostics import (
    async_get_config_entry_diagnostics,
)
from custom_components.home_energy_advisor.engine.energy_source import (
    EnergyUnit,
    energy_unit,
    kwh_from,
)
from custom_components.home_energy_advisor.issues import (
    ISSUE_UNRECONCILED_ENERGY,
    new_entities_disabled_issue_id,
    source_never_reported_issue_id,
    source_removed_issue_id,
    source_unavailable_issue_id,
)

if TYPE_CHECKING:
    from collections.abc import Awaitable, Callable
    from typing import Any

    from freezegun.api import FrozenDateTimeFactory
    from homeassistant.core import HomeAssistant

_ENERGY = {"unit_of_measurement": "kWh", "device_class": "energy"}
_POWER = {"unit_of_measurement": "W", "device_class": "power"}
# The recorder probe is the coordinator's one boundary to the history database;
# the decision built on its answer is what these tests exercise.
_HISTORY = "custom_components.home_energy_advisor.coordinator.async_has_ever_reported"


def _entry(price: str = "sensor.price") -> MockConfigEntry:
    return MockConfigEntry(
        domain=DOMAIN,
        data={
            CONF_PRICE_ENTITY: price,
            CONF_CURRENCY: "EUR",
            CONF_GRID_IMPORT_ENTITY: "sensor.grid_import",
        },
        subentries_data=[
            ConfigSubentryData(
                subentry_type=SUBENTRY_TYPE_DEVICE,
                title="Coarse Step Aircon",
                data={
                    CONF_NAME: "Coarse Step Aircon",
                    CONF_ENERGY_ENTITY: "sensor.coarse_step_energy",
                },
                unique_id=None,
            )
        ],
    )


async def test_coordinator_accounts_for_a_device_over_an_interval(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a configured home with a grid meter, a tracked device, and a price,
    # all reading zero at the top of a 5-minute interval
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    hass.states.async_set("sensor.grid_import", "0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "0", _ENERGY)
    entry = _entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    # When - over the interval the house imports 1 kWh and the device draws 0.6
    freezer.move_to(datetime(2026, 7, 8, 22, 5, tzinfo=UTC))
    hass.states.async_set("sensor.grid_import", "1.0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "0.6", _ENERGY)
    await hass.async_block_till_done()

    # ...and the finalisation timer fires well past the lateness margin
    freezer.move_to(datetime(2026, 7, 8, 22, 30, tzinfo=UTC))
    async_fire_time_changed(hass, fire_all=True)
    await hass.async_block_till_done()

    # Then - the coordinator has priced the device at the import rate
    coordinator = entry.runtime_data
    subentry_id = next(iter(entry.subentries))
    aircon = coordinator.data.devices[subentry_id]
    assert aircon.energy_kwh == Decimal("0.6")
    assert aircon.actual_cost == Decimal("0.18")
    assert coordinator.data.untracked.energy_kwh == Decimal("0.4")


async def test_a_number_helper_prices_the_interval_like_a_sensor(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """A fixed rate typed into a Number helper is priced the same way (HEA-132).

    The helper comes from Home Assistant's own `input_number`, not a state
    written by hand, so its real state format is what gets read.
    """
    # Given - a household whose import price is a Number helper at 0.30
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    assert await async_setup_component(
        hass,
        "input_number",
        {
            "input_number": {
                "electricity_rate": {
                    "min": 0,
                    "max": 1,
                    "step": 0.0001,
                    "initial": 0.30,
                    "unit_of_measurement": "EUR/kWh",
                }
            }
        },
    )
    hass.states.async_set("sensor.grid_import", "0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "0", _ENERGY)
    entry = _entry(price="input_number.electricity_rate")
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    # When - the house imports 1 kWh over the interval, the device drawing 0.6,
    # and the finalisation timer fires past the lateness margin
    freezer.move_to(datetime(2026, 7, 8, 22, 5, tzinfo=UTC))
    hass.states.async_set("sensor.grid_import", "1.0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "0.6", _ENERGY)
    await hass.async_block_till_done()
    freezer.move_to(datetime(2026, 7, 8, 22, 30, tzinfo=UTC))
    async_fire_time_changed(hass, fire_all=True)
    await hass.async_block_till_done()

    # Then - the device is priced at the helper's rate
    subentry_id = next(iter(entry.subentries))
    assert entry.runtime_data.data.devices[subentry_id].actual_cost == Decimal("0.18")


async def test_unchanged_reports_advance_a_sources_last_seen_time(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a running integration whose device counter last changed at 22:00
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    hass.states.async_set("sensor.grid_import", "0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "0", _ENERGY)
    entry = _entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    # When - a polled integration re-reports the *same* counter value 20 minutes
    # later: a state_report, not a state_change
    freezer.move_to(datetime(2026, 7, 8, 22, 20, tzinfo=UTC))
    hass.states.async_set("sensor.coarse_step_energy", "0", _ENERGY)
    await hass.async_block_till_done()

    # Then - the source's last-seen time advances to the report, so the next real
    # step spans only the poll gap rather than the whole quiet stretch (HEA-48)
    coordinator = entry.runtime_data
    sources = {s["entity_id"]: s for s in coordinator.diagnostics()["sources"]}
    assert (
        sources["sensor.coarse_step_energy"]["last_at"] == "2026-07-08T22:20:00+00:00"
    )


async def test_setup_creates_the_coordinator_and_unload_tears_it_down(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a configured, running integration
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    hass.states.async_set("sensor.grid_import", "0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "0", _ENERGY)
    entry = _entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    # Then - the coordinator is attached and holds initial (zero) totals
    subentry_id = next(iter(entry.subentries))
    assert entry.runtime_data.data.devices[subentry_id].energy_kwh == Decimal(0)

    # When / Then - the entry unloads cleanly, tearing down its listeners and timer
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.NOT_LOADED


async def test_unload_flushes_in_flight_accounting_before_teardown(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a running integration with an interval's readings in, but not yet past
    # the lateness margin, so the finalisation timer has banked nothing
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    hass.states.async_set("sensor.grid_import", "0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "0", _ENERGY)
    entry = _entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    freezer.move_to(datetime(2026, 7, 8, 22, 5, tzinfo=UTC))
    hass.states.async_set("sensor.grid_import", "1.0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "0.6", _ENERGY)
    await hass.async_block_till_done()

    coordinator = entry.runtime_data
    subentry_id = next(iter(entry.subentries))
    assert coordinator.data.devices[subentry_id].energy_kwh == Decimal(0)

    # When - the entry unloads (a restart, or any options/config change)
    freezer.move_to(datetime(2026, 7, 8, 22, 6, tzinfo=UTC))
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()

    # Then - the in-flight interval was flushed and published before teardown, so
    # the sensors banked it into their restore baseline rather than dropping it
    assert entry.state is ConfigEntryState.NOT_LOADED
    assert coordinator.data.devices[subentry_id].energy_kwh == Decimal("0.6")


async def test_price_changes_and_bad_readings_are_handled(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a running integration
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.10")
    hass.states.async_set("sensor.grid_import", "0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "0", _ENERGY)
    entry = _entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    # When - the price changes, then briefly goes unavailable, and the grid meter
    # reports a garbage value before the real reading lands
    freezer.move_to(datetime(2026, 7, 8, 22, 1, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    hass.states.async_set("sensor.price", "unavailable")
    hass.states.async_set("sensor.grid_import", "not-a-number", _ENERGY)
    await hass.async_block_till_done()
    freezer.move_to(datetime(2026, 7, 8, 22, 5, tzinfo=UTC))
    hass.states.async_set("sensor.grid_import", "1.0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "0.6", _ENERGY)
    await hass.async_block_till_done()
    freezer.move_to(datetime(2026, 7, 8, 22, 30, tzinfo=UTC))
    async_fire_time_changed(hass, fire_all=True)
    await hass.async_block_till_done()

    # Then - accounting carries on through the noise; the bucket is priced at the
    # rate active at its start (€0.10), the mid-bucket change and outages ignored
    coordinator = entry.runtime_data
    subentry_id = next(iter(entry.subentries))
    aircon = coordinator.data.devices[subentry_id]
    assert aircon.energy_kwh == Decimal("0.6")
    assert aircon.actual_cost == Decimal("0.06")


async def test_coordinator_diagnostics_reports_config_sources_and_totals(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a running home that has accounted for one interval
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    hass.states.async_set("sensor.grid_import", "0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "0", _ENERGY)
    entry = _entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    freezer.move_to(datetime(2026, 7, 8, 22, 5, tzinfo=UTC))
    hass.states.async_set("sensor.grid_import", "1.0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "0.6", _ENERGY)
    await hass.async_block_till_done()
    freezer.move_to(datetime(2026, 7, 8, 22, 30, tzinfo=UTC))
    async_fire_time_changed(hass, fire_all=True)
    await hass.async_block_till_done()

    # When - a diagnostics snapshot is built
    diagnostics = entry.runtime_data.diagnostics()

    # Then - the config records the house inputs as redaction-friendly records
    subentry_id = next(iter(entry.subentries))
    config = diagnostics["config"]
    assert config["currency"] == "EUR"
    assert {"role": "grid_import", "entity": "sensor.grid_import"} in config[
        "house_sources"
    ]

    # ...each observed meter is labelled and carries a JSON-safe decision log
    by_entity = {source["entity_id"]: source for source in diagnostics["sources"]}
    aircon = by_entity["sensor.coarse_step_energy"]
    assert aircon["device"] == "Coarse Step Aircon"
    assert aircon["device_id"] == subentry_id
    assert aircon["last_value"] == "0.6"
    assert aircon["decisions"][-1]["reason"] == "counted"
    assert by_entity["sensor.grid_import"]["role"] == "grid_import"

    # ...and the running totals are stringified, never raw Decimals
    assert diagnostics["totals"]["devices"][subentry_id]["energy_kwh"] == "0.6"
    assert diagnostics["totals"]["untracked"]["energy_kwh"] == "0.4"


def _has_issue(hass: HomeAssistant, issue_id: str) -> bool:
    return ir.async_get(hass).async_get_issue(DOMAIN, issue_id) is not None


async def _tick(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, when: datetime
) -> None:
    freezer.move_to(when)
    async_fire_time_changed(hass, fire_all=True)
    await hass.async_block_till_done()


async def _setup_running_home(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> MockConfigEntry:
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    hass.states.async_set("sensor.grid_import", "0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "0", _ENERGY)
    entry = _entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def test_critical_source_unavailable_past_the_grace_raises_and_clears(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a running home whose grid meter then goes unavailable
    entry = await _setup_running_home(hass, freezer)
    issue_id = source_unavailable_issue_id("sensor.grid_import")
    freezer.move_to(datetime(2026, 7, 8, 22, 1, tzinfo=UTC))
    hass.states.async_set("sensor.grid_import", "unavailable")
    await hass.async_block_till_done()

    # When - half an hour passes: still inside the one-hour grace
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 31, tzinfo=UTC))

    # Then - no Repair yet; brief outages and restarts must not nag
    assert not _has_issue(hass, issue_id)

    # When - the outage passes the one-hour grace
    await _tick(hass, freezer, datetime(2026, 7, 8, 23, 5, tzinfo=UTC))

    # Then - the Repair is raised
    assert _has_issue(hass, issue_id)

    # When - the meter recovers
    freezer.move_to(datetime(2026, 7, 8, 23, 10, tzinfo=UTC))
    hass.states.async_set("sensor.grid_import", "5.0", _ENERGY)
    await hass.async_block_till_done()
    await _tick(hass, freezer, datetime(2026, 7, 8, 23, 11, tzinfo=UTC))

    # Then - the Repair clears itself
    assert not _has_issue(hass, issue_id)
    assert entry.state is ConfigEntryState.LOADED


async def test_price_entity_unavailable_past_the_grace_raises_its_own_repair(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a running home whose price entity goes unavailable
    await _setup_running_home(hass, freezer)
    freezer.move_to(datetime(2026, 7, 8, 22, 1, tzinfo=UTC))
    hass.states.async_set("sensor.price", "unavailable")
    await hass.async_block_till_done()

    # When - the outage passes the grace period
    await _tick(hass, freezer, datetime(2026, 7, 8, 23, 5, tzinfo=UTC))

    # Then - the dedicated price Repair is raised for that price (tied to the
    # unavailable-price policy: accounting continues at the last known price)
    assert _has_issue(hass, issues.price_unavailable_issue_id("sensor.price"))


async def test_an_input_whose_counter_leaps_is_named_in_repairs(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """The half that tells the household (HEA-137, GitHub #22).

    The engine has already refused the step. Without this, a replaced sensor
    stops the figures moving and says nothing about why - and a site that really
    does draw past the limit has no way of finding out that it does.
    """
    # Given - a running home whose device counter is then replaced by one
    # reading thousands of kWh higher, which is what recreating a source sensor
    # looks like from here
    await _setup_running_home(hass, freezer)
    freezer.move_to(datetime(2026, 7, 8, 22, 1, tzinfo=UTC))
    hass.states.async_set("sensor.coarse_step_energy", "5336.38", _ENERGY)
    await hass.async_block_till_done()

    # When - the next interval is finalised
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 30, tzinfo=UTC))

    # Then - the input is named in Repairs, so the household can see which
    # sensor stopped being believed
    assert _has_issue(
        hass, issues.implausible_step_issue_id("sensor.coarse_step_energy")
    )


async def test_a_counter_whose_scale_changed_is_named_with_the_factor(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """The half that tells the household (HEA-159).

    HEA-157 refuses the step, which protects the figures and says nothing. The
    household is left with a device that has stopped counting and a Repair that
    blames their sensor, when what happened is that somebody's firmware changed
    the scale their counter reports in.
    """
    # Given - a running home whose device counter is then multiplied by ten,
    # exactly as two of the reference instance's plugs were by an update
    await _setup_running_home(hass, freezer)
    # The counter has to stand somewhere before a ratio means anything - a
    # counter rising from zero has no scale to have changed
    freezer.move_to(datetime(2026, 7, 8, 22, 1, tzinfo=UTC))
    hass.states.async_set("sensor.coarse_step_energy", "114.29", _ENERGY)
    await hass.async_block_till_done()
    freezer.move_to(datetime(2026, 7, 8, 22, 2, tzinfo=UTC))
    hass.states.async_set("sensor.coarse_step_energy", "1142.87", _ENERGY)
    await hass.async_block_till_done()

    # When - the next interval is finalised
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 30, tzinfo=UTC))

    # Then - named, and the factor is carried so the message can state it
    issue = ir.async_get(hass).async_get_issue(
        DOMAIN, issues.rescaled_source_issue_id("sensor.coarse_step_energy")
    )
    assert issue is not None
    assert issue.translation_placeholders is not None
    assert issue.translation_placeholders["factor"] == "10"


async def test_a_counter_that_settles_at_its_new_scale_is_forgiven(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a counter that changed scale and was named for it
    await _setup_running_home(hass, freezer)
    freezer.move_to(datetime(2026, 7, 8, 22, 1, tzinfo=UTC))
    hass.states.async_set("sensor.coarse_step_energy", "114.29", _ENERGY)
    await hass.async_block_till_done()
    freezer.move_to(datetime(2026, 7, 8, 22, 2, tzinfo=UTC))
    hass.states.async_set("sensor.coarse_step_energy", "1142.87", _ENERGY)
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 30, tzinfo=UTC))
    issue_id = issues.rescaled_source_issue_id("sensor.coarse_step_energy")
    assert _has_issue(hass, issue_id)

    # When - it carries on counting in ordinary steps from its new position
    freezer.move_to(datetime(2026, 7, 8, 22, 31, tzinfo=UTC))
    hass.states.async_set("sensor.coarse_step_energy", "1143.47", _ENERGY)
    await _tick(hass, freezer, datetime(2026, 7, 8, 23, 0, tzinfo=UTC))

    # Then - withdrawn. A reading the house can account for is the evidence
    # that whatever happened is over, and an accusation nobody is still making
    # is noise (HEA-146)
    assert not _has_issue(hass, issue_id)


async def test_a_replaced_counter_is_not_accused_of_changing_scale(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a running home whose device sensor is recreated, so its counter
    # reads from somewhere else entirely. That is HEA-137's case
    await _setup_running_home(hass, freezer)
    freezer.move_to(datetime(2026, 7, 8, 22, 1, tzinfo=UTC))
    hass.states.async_set("sensor.coarse_step_energy", "5336.38", _ENERGY)
    await hass.async_block_till_done()

    # When
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 30, tzinfo=UTC))

    # Then - the step Repair, not the scale one. A ratio nowhere near a power
    # of ten means the counter was replaced, and telling somebody their scale
    # changed by 54x would send them to fix the wrong thing
    assert _has_issue(
        hass, issues.implausible_step_issue_id("sensor.coarse_step_energy")
    )
    assert not _has_issue(
        hass, issues.rescaled_source_issue_id("sensor.coarse_step_energy")
    )


async def test_a_source_counting_in_a_unit_the_engine_cannot_use_is_named(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """The half that tells the household (HEA-156).

    Since HEA-149 the engine refuses a reading whose unit it cannot convert,
    which is safe and silent. A device whose counter reports in kilowatts - a
    power sensor, not an energy one - therefore sits at zero for ever, its energy
    lands in Untracked, and nothing anywhere says why - the quiet wrongness this
    project exists to avoid.
    """
    # Given - a running home whose device sensor then starts reporting kW.
    # Setup would refuse this today (HEA-161), but a sensor can change after it
    # was chosen, and an install predating that check may already carry one
    await _setup_running_home(hass, freezer)
    kilowatts = {"unit_of_measurement": "kW", "device_class": "energy"}
    freezer.move_to(datetime(2026, 7, 8, 22, 1, tzinfo=UTC))
    hass.states.async_set("sensor.coarse_step_energy", "0.004", kilowatts)
    await hass.async_block_till_done()

    # When - the next interval is finalised
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 30, tzinfo=UTC))

    # Then - named at once. The unit is knowable the moment it is reported and
    # will never improve on its own, so waiting would be an hour of silence for
    # nothing
    assert _has_issue(
        hass, issues.source_unit_unsupported_issue_id("sensor.coarse_step_energy")
    )


async def test_a_source_that_starts_reporting_a_usable_unit_again_is_forgiven(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a source that reported kW and was named for it
    await _setup_running_home(hass, freezer)
    kilowatts = {"unit_of_measurement": "kW", "device_class": "energy"}
    freezer.move_to(datetime(2026, 7, 8, 22, 1, tzinfo=UTC))
    hass.states.async_set("sensor.coarse_step_energy", "0.004", kilowatts)
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 30, tzinfo=UTC))
    issue_id = issues.source_unit_unsupported_issue_id("sensor.coarse_step_energy")
    assert _has_issue(hass, issue_id)

    # When - its integration is fixed and it reports kWh again
    freezer.move_to(datetime(2026, 7, 8, 22, 31, tzinfo=UTC))
    hass.states.async_set("sensor.coarse_step_energy", "4.0", _ENERGY)
    await _tick(hass, freezer, datetime(2026, 7, 8, 23, 0, tzinfo=UTC))

    # Then - withdrawn. An accusation nobody is still making is noise, and a
    # household who fixed the thing deserves to see it clear (HEA-146)
    assert not _has_issue(hass, issue_id)


async def test_a_source_counting_in_megawatt_hours_is_counted_not_named(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a running home whose device counter reports MWh, as a long-term
    # statistics sensor can be configured to (GitHub 49)
    await _setup_running_home(hass, freezer)
    megawatt_hours = {"unit_of_measurement": "MWh", "device_class": "energy"}
    freezer.move_to(datetime(2026, 7, 8, 22, 1, tzinfo=UTC))
    hass.states.async_set("sensor.coarse_step_energy", "0.004", megawatt_hours)
    await hass.async_block_till_done()

    # When - the next interval is finalised
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 30, tzinfo=UTC))

    # Then - nothing to tell the household: it is a unit Home Assistant converts,
    # and so does the engine (HEA-246)
    assert not _has_issue(
        hass, issues.source_unit_unsupported_issue_id("sensor.coarse_step_energy")
    )


def test_the_engine_counts_every_energy_unit_home_assistant_converts() -> None:
    # Given - every unit Home Assistant's energy sensors may report in, and the
    # factor its own converter applies to each. Read from Home Assistant, not
    # copied, so a unit it adds is a failure here rather than a silent zero
    for unit in UnitOfEnergy:
        # When
        engine_unit = energy_unit(unit.value)

        # Then - recognised, and converted as Home Assistant converts it. Its
        # converter works in floats; the engine is exact
        assert engine_unit is not EnergyUnit.UNKNOWN, unit
        expected = EnergyConverter.convert(1, unit, UnitOfEnergy.KILO_WATT_HOUR)
        assert float(kwh_from(Decimal(1), engine_unit)) == pytest.approx(
            expected, rel=1e-12
        ), unit


async def test_a_source_reporting_no_unit_is_not_named_straight_away(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a running home whose device sensor republishes with no unit at
    # all. Every source looks like this for a moment while its integration
    # reconnects, which is the case HEA-149 exists to tolerate
    await _setup_running_home(hass, freezer)
    unitless = {"device_class": "energy"}
    freezer.move_to(datetime(2026, 7, 8, 22, 1, tzinfo=UTC))
    hass.states.async_set("sensor.coarse_step_energy", "0.6", unitless)
    await hass.async_block_till_done()

    # When - an interval finalises well inside the grace period
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 30, tzinfo=UTC))

    # Then - nothing said yet. A Repair that fires on every reconnection is a
    # Repair a household learns to dismiss (HEA-24)
    assert not _has_issue(
        hass, issues.source_unit_missing_issue_id("sensor.coarse_step_energy")
    )


async def test_a_source_that_never_says_its_unit_is_named_in_the_end(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - the same sensor, still reporting numbers and still not saying what
    # they are, long past any reconnection
    await _setup_running_home(hass, freezer)
    unitless = {"device_class": "energy"}
    freezer.move_to(datetime(2026, 7, 8, 22, 1, tzinfo=UTC))
    hass.states.async_set("sensor.coarse_step_energy", "0.6", unitless)
    await hass.async_block_till_done()
    # The first tick to see it is what starts the clock, the same way a removed
    # entity's grace runs from when it was noticed rather than from when it went
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 30, tzinfo=UTC))

    # When - the grace period passes
    await _tick(hass, freezer, datetime(2026, 7, 9, 0, 30, tzinfo=UTC))

    # Then - named. Its energy is not being counted and the household's figures
    # are short by it, which they can only act on if they are told
    assert _has_issue(
        hass, issues.source_unit_missing_issue_id("sensor.coarse_step_energy")
    )


async def test_a_sensor_that_is_merely_unavailable_is_never_named_for_its_unit(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a running home whose device sensor goes unavailable and stays
    # that way. An unavailable state carries no unit, so a naive check would
    # accuse it of a fault it does not have
    await _setup_running_home(hass, freezer)
    freezer.move_to(datetime(2026, 7, 8, 22, 1, tzinfo=UTC))
    hass.states.async_set("sensor.coarse_step_energy", "unavailable")
    await hass.async_block_till_done()

    # When - well past the grace period
    await _tick(hass, freezer, datetime(2026, 7, 9, 0, 30, tzinfo=UTC))

    # Then - not accused of a unit problem. Device unavailability never raises
    # a Repair at all (HEA-24), and a silent sensor is not a mislabelled one
    assert not _has_issue(
        hass, issues.source_unit_missing_issue_id("sensor.coarse_step_energy")
    )
    assert not _has_issue(
        hass, issues.source_unit_unsupported_issue_id("sensor.coarse_step_energy")
    )


async def test_a_device_sensor_going_unavailable_never_raises_a_repair(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a running home whose tracked device goes offline for the season
    await _setup_running_home(hass, freezer)
    freezer.move_to(datetime(2026, 7, 8, 22, 1, tzinfo=UTC))
    hass.states.async_set("sensor.coarse_step_energy", "unavailable")
    await hass.async_block_till_done()

    # When - a full day passes with the device still unavailable
    await _tick(hass, freezer, datetime(2026, 7, 9, 22, 5, tzinfo=UTC))

    # Then - no Repair: a device unplugged out of season is expected, not a fault
    assert not _has_issue(
        hass, source_unavailable_issue_id("sensor.coarse_step_energy")
    )
    assert not _has_issue(hass, source_removed_issue_id("sensor.coarse_step_energy"))
    # ...and it is not mistaken for a source that never worked either: this one
    # reported at setup, which settles the question permanently (HEA-69)
    assert not _has_issue(
        hass, source_never_reported_issue_id("sensor.coarse_step_energy")
    )


async def _setup_home_with_a_silent_device(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> MockConfigEntry:
    """A home whose tracked device's energy sensor only ever yields ``unknown``."""
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    hass.states.async_set("sensor.grid_import", "0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "unknown", _ENERGY)
    entry = _entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    # A source that has never reported has no timestamp of its own, so the grace
    # period runs from the first tick that sees it silent. In production the
    # timer fires every minute; fire one here so these tests measure the grace
    # from the same instant the integration does, rather than from setup.
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 1, tzinfo=UTC))
    return entry


async def test_a_device_source_that_never_reports_raises_a_repair(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a device added with an energy sensor that only ever yields
    # `unknown`. It is well formed and structurally valid, and it can never
    # accumulate anything: left alone the device sits at zero indefinitely,
    # reading as a quiet appliance rather than a misconfiguration (HEA-69)
    await _setup_home_with_a_silent_device(hass, freezer)
    issue_id = source_never_reported_issue_id("sensor.coarse_step_energy")

    with patch(_HISTORY, AsyncMock(return_value=False)):
        # When - half an hour passes: still inside the grace period
        await _tick(hass, freezer, datetime(2026, 7, 8, 22, 31, tzinfo=UTC))

        # Then - nothing yet; a slow-polling integration must not be accused
        assert not _has_issue(hass, issue_id)

        # When - the silence outlasts the grace, and the recorder confirms there
        # is no reading anywhere in its history either
        await _tick(hass, freezer, datetime(2026, 7, 8, 23, 15, tzinfo=UTC))

    # Then - a Repair is raised for the source that has never worked
    assert _has_issue(hass, issue_id)


async def test_a_device_source_with_recorded_history_is_off_not_dead(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - the same silence, but the recorder holds readings from before the
    # integration started watching: a device switched off for the season, not a
    # dead sensor. HEA-24's rule is absolute - seasonal silence must never nag
    await _setup_home_with_a_silent_device(hass, freezer)
    issue_id = source_never_reported_issue_id("sensor.coarse_step_energy")

    # When - a full day of unbroken silence passes
    probe = AsyncMock(return_value=True)
    with patch(_HISTORY, probe):
        await _tick(hass, freezer, datetime(2026, 7, 9, 22, 5, tzinfo=UTC))

    # Then - nothing is raised, however long the silence lasts...
    assert not _has_issue(hass, issue_id)
    # ...and the recorder really was consulted, so the silence is a decision
    # taken on its answer rather than a question never asked
    assert probe.await_count == 1


async def test_nothing_is_raised_while_the_recorder_cannot_answer(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - the same silence on an instance with no recorder, so "has this ever
    # reported" has no answer at all
    await _setup_home_with_a_silent_device(hass, freezer)
    issue_id = source_never_reported_issue_id("sensor.coarse_step_energy")

    # When - a full day of silence passes
    probe = AsyncMock(return_value=None)
    with patch(_HISTORY, probe):
        await _tick(hass, freezer, datetime(2026, 7, 9, 22, 5, tzinfo=UTC))

    # Then - silence rather than a guess: an unanswerable question is not
    # evidence a sensor is dead, and a wrong accusation costs the user trust
    assert not _has_issue(hass, issue_id)
    assert probe.await_count == 1


async def test_the_never_reported_repair_clears_once_the_source_reports(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a device whose dead source has already been reported
    await _setup_home_with_a_silent_device(hass, freezer)
    issue_id = source_never_reported_issue_id("sensor.coarse_step_energy")
    with patch(_HISTORY, AsyncMock(return_value=False)):
        await _tick(hass, freezer, datetime(2026, 7, 8, 23, 15, tzinfo=UTC))
    assert _has_issue(hass, issue_id)

    # When - the user repoints it, or the sensor finally produces a reading
    freezer.move_to(datetime(2026, 7, 8, 23, 10, tzinfo=UTC))
    hass.states.async_set("sensor.coarse_step_energy", "12.5", _ENERGY)
    await hass.async_block_till_done()
    await _tick(hass, freezer, datetime(2026, 7, 8, 23, 11, tzinfo=UTC))

    # Then - the Repair clears itself; one reading settles the question for good
    assert not _has_issue(hass, issue_id)


async def test_a_configured_entity_removed_from_hass_raises_a_removed_repair(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a running home whose device sensor is deleted (or renamed away)
    await _setup_running_home(hass, freezer)
    freezer.move_to(datetime(2026, 7, 8, 22, 1, tzinfo=UTC))
    hass.states.async_remove("sensor.coarse_step_energy")
    await hass.async_block_till_done()

    # When - the very next tick notices it is gone (a removed entity has no state,
    # so grace is measured from first sight), then an hour passes still gone
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 2, tzinfo=UTC))
    await _tick(hass, freezer, datetime(2026, 7, 8, 23, 5, tzinfo=UTC))

    # Then - a removed/renamed Repair is raised even for a device: a vanished
    # entity is a real misconfiguration, unlike mere unavailability
    assert _has_issue(hass, source_removed_issue_id("sensor.coarse_step_energy"))


async def test_a_house_whose_meters_reconcile_is_never_told_they_do_not(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a device whose coarse counter regularly out-draws the house within a
    # bucket, which is ordinary rather than a fault: it reports every half hour
    # against a meter read every few seconds (ADR-0015)
    await _setup_running_home(hass, freezer)

    # When - the device steps ahead of the meter, and the meter then catches up
    start = datetime(2026, 7, 8, 22, 0, tzinfo=UTC)
    for minute in range(5, 80, 5):
        freezer.move_to(start + timedelta(minutes=minute))
        hass.states.async_set("sensor.grid_import", f"{minute * 0.02:.3f}", _ENERGY)
        hass.states.async_set(
            "sensor.coarse_step_energy", f"{(minute // 30) * 0.25:.3f}", _ENERGY
        )
        await hass.async_block_till_done()
    await _tick(hass, freezer, start + timedelta(minutes=100))

    # Then - nothing is raised. Every debt was repaid, so there is nothing to
    # tell the household about (HEA-69: a Repair that fires on normal behaviour
    # is worse than none).
    assert not _has_issue(hass, ISSUE_UNRECONCILED_ENERGY)


async def test_totals_that_never_reconcile_raise_a_repair(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a running home whose device sensor reports far more energy than the
    # house is ever metered as using: a double-counted sensor rather than a
    # counter reporting late
    entry = await _setup_running_home(hass, freezer)

    # When - the grid imports a trickle while the device claims a hundred times
    # more, for long enough that the debt passes the quiet span and is written off
    start = datetime(2026, 7, 8, 22, 0, tzinfo=UTC)
    for minute in range(5, 200, 5):
        freezer.move_to(start + timedelta(minutes=minute))
        hass.states.async_set("sensor.grid_import", f"{minute * 0.001:.3f}", _ENERGY)
        hass.states.async_set(
            "sensor.coarse_step_energy", f"{minute * 0.1:.3f}", _ENERGY
        )
        await hass.async_block_till_done()
    await _tick(hass, freezer, start + timedelta(minutes=220))

    # Then - the household is told their totals no longer add up to their meter,
    # and how much of the house their device meters cover, so a gap a meter's
    # accuracy could explain can be told from a double count (HEA-297)
    assert _has_issue(hass, ISSUE_UNRECONCILED_ENERGY)
    raised = ir.async_get(hass).async_get_issue(DOMAIN, ISSUE_UNRECONCILED_ENERGY)
    assert raised is not None
    assert raised.translation_placeholders is not None
    assert raised.translation_placeholders["tracked"] == "100.0%"
    assert entry.state is ConfigEntryState.LOADED

    # When - the sensor selection is fixed and the household rebases their figures
    with patch(
        "custom_components.home_energy_advisor.reset.get_instance",
        return_value=MagicMock(),
    ):
        await hass.services.async_call(
            DOMAIN,
            SERVICE_RESET_TOTALS,
            {"config_entry_id": entry.entry_id},
            blocking=True,
        )
    await _tick(hass, freezer, start + timedelta(minutes=225))

    # Then - the Repair clears with the figures it was raised on
    assert not _has_issue(hass, ISSUE_UNRECONCILED_ENERGY)


@pytest.mark.parametrize(
    ("tracked", "limit"),
    [
        ("0", "0.01"),
        ("0.30", "0.01"),
        ("0.50", "0.015"),
        ("0.92", "0.0276"),
        ("1", "0.03"),
    ],
)
def test_the_unreconciled_limit_allows_for_the_device_meters_own_accuracy(
    tracked: str, limit: str
) -> None:
    # Given / When / Then - a device meter can read a percent or two high with
    # nothing counted twice, and the more of the house the devices measure, the
    # further that lifts the total: so the Repair waits for more than meter
    # accuracy could explain, and never less than 1% (HEA-297, discussion 58)
    assert unreconciled_limit(Decimal(tracked)) == Decimal(limit)


async def test_a_source_claiming_more_than_the_house_raises_a_named_repair(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a running home whose device source is lying about its energy, the
    # way a bugged upstream counter does (HEA-60)
    await _setup_running_home(hass, freezer)

    # When - for over an hour the device claims far more than the house consumes
    start = datetime(2026, 7, 8, 22, 0, tzinfo=UTC)
    for minute in range(5, 80, 5):
        freezer.move_to(start + timedelta(minutes=minute))
        hass.states.async_set("sensor.grid_import", f"{minute * 0.001:.3f}", _ENERGY)
        hass.states.async_set(
            "sensor.coarse_step_energy", f"{minute * 0.1:.3f}", _ENERGY
        )
        await hass.async_block_till_done()
    await _tick(hass, freezer, start + timedelta(minutes=100))

    # Then - a Repair names the offending device and its sensor, and gives the
    # evidence it was judged on: over the hour weighed, 0.5 kWh claimed every five
    # minutes against 0.005 the house used. Concrete enough to check against the
    # sensor's own history, and to quote in a report (HEA-226)
    issue = ir.async_get(hass).async_get_issue(
        DOMAIN, issues.implausible_source_issue_id("Coarse Step Aircon")
    )
    assert issue is not None
    assert issue.translation_placeholders == {
        "name": "Coarse Step Aircon",
        "entity": "sensor.coarse_step_energy",
        "claimed": "6.00",
        "house": "0.06",
    }
    assert issue.learn_more_url == (
        "https://github.com/consultingtedds/ha-home-energy-advisor/blob/main/docs/"
        "troubleshooting.md#a-device-is-reporting-more-energy-than-the-whole-house"
    )

    # When - the source starts telling the truth again for a full window
    for index, minute in enumerate(range(105, 180, 5)):
        freezer.move_to(start + timedelta(minutes=minute))
        hass.states.async_set("sensor.grid_import", f"{10 + index:.3f}", _ENERGY)
        honest = f"{7.6 + index * 0.01:.3f}"
        hass.states.async_set("sensor.coarse_step_energy", honest, _ENERGY)
        await hass.async_block_till_done()
    await _tick(hass, freezer, start + timedelta(minutes=200))

    # Then - the Repair clears. A device is never condemned on past behaviour
    assert not _has_issue(
        hass, issues.implausible_source_issue_id("Coarse Step Aircon")
    )


async def test_a_repair_left_by_a_previous_run_is_retracted_at_startup(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """A Repair outlives the run that raised it, so clearing must too (HEA-146).

    A household on GitHub #22 is looking at two of these: condemnations of
    devices they have since deleted, raised before a restart and never withdrawn,
    because the set consulted when clearing is rebuilt empty on every start. The
    accusation is permanent and there is nothing they can do about it.
    """
    # Given - a condemnation standing from a run that has ended, naming a device
    # this household no longer has
    departed = issues.implausible_source_issue_id("01M2MH82D41T25TN32G97FBMYS")
    issues.async_raise(
        hass, departed, issues.ISSUE_IMPLAUSIBLE_SOURCE, {"name": "Cloud Polled Pump"}
    )
    assert _has_issue(hass, departed)

    # When - the integration starts again and accounts an ordinary interval
    await _setup_running_home(hass, freezer)
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 30, tzinfo=UTC))

    # Then - the Repair is withdrawn. Nothing in this run claims the device is
    # lying, and a Repair nobody is still making is an accusation, not a record
    assert not _has_issue(hass, departed)


async def test_a_repair_standing_from_an_earlier_version_gains_its_details_once(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """A Repair outlives the version that raised it (HEA-226).

    The message now names the sensor and quotes the figures it was judged on.
    One raised before carries only the device's name, and Home Assistant renders
    a translation with whatever details the Repair was raised with - so left
    alone it would show the new text with its figures missing.
    """
    # Given - a condemnation from an earlier version, with only the name
    entry = await _setup_running_home(hass, freezer)
    coordinator = entry.runtime_data
    subentry_id = next(iter(entry.subentries))
    issue_id = issues.implausible_source_issue_id("Coarse Step Aircon")
    issues.async_raise(
        hass, issue_id, issues.ISSUE_IMPLAUSIBLE_SOURCE, {"name": "Coarse Step Aircon"}
    )
    await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    coordinator = entry.runtime_data

    # When - after the restart the device is still set aside
    evidence = [(Decimal("4.20"), Decimal("1.50")), (Decimal("9.99"), Decimal("1.00"))]
    with (
        patch.object(
            coordinator._accountant,  # noqa: SLF001
            "implausible_devices",
            return_value=frozenset({subentry_id}),
        ),
        patch.object(
            coordinator._accountant,  # noqa: SLF001
            "plausibility_evidence",
            side_effect=evidence,
        ),
    ):
        await _tick(hass, freezer, datetime(2026, 7, 8, 22, 30, tzinfo=UTC))
        first = ir.async_get(hass).async_get_issue(DOMAIN, issue_id)
        await _tick(hass, freezer, datetime(2026, 7, 8, 22, 35, tzinfo=UTC))
        second = ir.async_get(hass).async_get_issue(DOMAIN, issue_id)

    # Then - refreshed with the sensor and the figures on the first check of the
    # run, and then left alone: a Repair rewritten every tick would move its
    # figures under a household reading it
    expected = {
        "name": "Coarse Step Aircon",
        "entity": "sensor.coarse_step_energy",
        "claimed": "4.20",
        "house": "1.50",
    }
    assert first is not None
    assert first.translation_placeholders == expected
    assert second is not None
    assert second.translation_placeholders == expected


async def test_a_refused_step_left_by_a_previous_run_is_retracted_at_startup(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a leapt-counter Repair standing from an earlier run, for a source
    # this household has since repointed or removed (HEA-146)
    gone = issues.implausible_step_issue_id("sensor.replaced_water_heater_energy")
    issues.async_raise(
        hass,
        gone,
        issues.ISSUE_IMPLAUSIBLE_STEP,
        {"entity_id": "sensor.replaced_water_heater_energy"},
    )

    # When - the integration starts again and accounts an ordinary interval
    await _setup_running_home(hass, freezer)
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 30, tzinfo=UTC))

    # Then - it is withdrawn, for the same reason
    assert not _has_issue(hass, gone)


async def test_a_device_no_longer_configured_is_never_named_in_repairs(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """The other half of HEA-146: what gets raised in the first place.

    Deleting a device from its device page removes the subentry and reloads the
    entry asynchronously, so the still-live coordinator can condemn a device
    whose subentry has already gone. The name lookup then falls back to the raw
    subentry id, and the household is shown a Repair reading
    "01M2MH82D41T25TN32G97FBMYS is reporting more energy than the whole house".
    """
    # Given - a running home
    entry = await _setup_running_home(hass, freezer)
    coordinator = entry.runtime_data

    # When - the engine condemns a device that is not in the configuration, which
    # is what the coordinator sees in the gap between a deletion and its reload
    departed = "01M2MH82D41T25TN32G97FBMYS"
    assert departed not in entry.subentries
    with patch.object(
        coordinator._accountant,  # noqa: SLF001
        "implausible_devices",
        return_value=frozenset({departed}),
    ):
        await _tick(hass, freezer, datetime(2026, 7, 8, 22, 30, tzinfo=UTC))

    # Then - nothing is raised. A device the household cannot open, named by an
    # id they have never seen, is a Repair they can neither act on nor dismiss
    assert not _has_issue(hass, issues.implausible_source_issue_id(departed))


def _power_only_entry() -> MockConfigEntry:
    return MockConfigEntry(
        domain=DOMAIN,
        data={
            CONF_PRICE_ENTITY: "sensor.price",
            CONF_CURRENCY: "EUR",
            CONF_GRID_IMPORT_ENTITY: "sensor.grid_import",
        },
        subentries_data=[
            ConfigSubentryData(
                subentry_type=SUBENTRY_TYPE_DEVICE,
                title="Wall Lights",
                data={
                    CONF_NAME: "Wall Lights",
                    CONF_POWER_ENTITY: "sensor.wall_lights_power",
                },
                unique_id=None,
            )
        ],
    )


async def test_a_power_only_device_is_costed_via_an_auto_created_helper(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a home whose only tracked device is power-only (smart wall lights),
    # holding a steady 600 W
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    hass.states.async_set("sensor.grid_import", "0", _ENERGY)
    hass.states.async_set("sensor.wall_lights_power", "600", _POWER)
    entry = _power_only_entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    # When - the house imports 1 kWh while the lights hold 600 W across the interval
    freezer.move_to(datetime(2026, 7, 8, 22, 5, tzinfo=UTC))
    hass.states.async_set("sensor.grid_import", "1.0", _ENERGY)
    hass.states.async_set("sensor.wall_lights_power", "600", _POWER)
    await hass.async_block_till_done()
    freezer.move_to(datetime(2026, 7, 8, 22, 30, tzinfo=UTC))
    async_fire_time_changed(hass, fire_all=True)
    await hass.async_block_till_done()

    # Then - the device is wired through the auto-created Integral helper and
    # draws real energy (~0.1 kWh). (Exact W->kWh accuracy is the native helper's
    # own concern, proven in test_integral_helper; per-bucket source allocation is
    # proven in the engine tests. This asserts the seam: a power-only device is no
    # longer stuck at zero.)
    coordinator = entry.runtime_data
    subentry_id = next(iter(entry.subentries))
    lights = coordinator.data.devices[subentry_id]
    assert lights.energy_kwh > Decimal(0)

    # Its cost is not published yet, and that is correct: the house meter stops
    # reporting after 22:05 while the lights keep drawing, so most of this energy
    # has no meter reading behind it and no known price. Charging it at import and
    # correcting later is what HEA-85 removed.
    assert lights.naive_cost == Decimal(0)

    # When - the quiet span passes with the meter still silent
    freezer.move_to(datetime(2026, 7, 9, 1, 0, tzinfo=UTC))
    async_fire_time_changed(hass, fire_all=True)
    await hass.async_block_till_done()

    # Then - the charge falls due at the import rate, through the whole stack.
    # Deferred, never dropped.
    settled = coordinator.data.devices[subentry_id]
    assert settled.naive_cost > Decimal(0)
    assert settled.actual_cost > Decimal(0)


async def test_a_watt_hour_device_is_normalised_to_kwh(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a device whose energy sensor reports in Wh, not kWh
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    hass.states.async_set("sensor.grid_import", "0", _ENERGY)
    watt_hours = {"unit_of_measurement": "Wh", "device_class": "energy"}
    hass.states.async_set("sensor.coarse_step_energy", "0", watt_hours)
    entry = _entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    # When - it climbs by 600 Wh over the interval
    freezer.move_to(datetime(2026, 7, 8, 22, 5, tzinfo=UTC))
    hass.states.async_set("sensor.grid_import", "1.0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "600", watt_hours)
    await hass.async_block_till_done()
    freezer.move_to(datetime(2026, 7, 8, 22, 30, tzinfo=UTC))
    async_fire_time_changed(hass, fire_all=True)
    await hass.async_block_till_done()

    # Then - that is accounted as 0.6 kWh, not 600
    aircon = entry.runtime_data.data.devices[next(iter(entry.subentries))]
    assert aircon.energy_kwh == Decimal("0.6")


async def test_a_device_sensor_that_is_late_back_is_counted_in_its_own_unit(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a cloud-polled plug that has not reconnected when the integration
    # is set up, so Home Assistant holds no state for it at all and nothing can
    # be known about what unit it counts in. Ordinary, a few seconds into a
    # restart, and how GitHub #24 was reported: the source's unit was read once
    # at construction and a plug that missed that instant was counted in kWh
    # for the rest of the runtime - 70.7 kWh where the truth was under 1
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    hass.states.async_set("sensor.grid_import", "0", _ENERGY)
    entry = _entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    # When - the plug comes back, reporting watt hours, and climbs by 600 of them
    watt_hours = {"unit_of_measurement": "Wh", "device_class": "energy"}
    freezer.move_to(datetime(2026, 7, 8, 22, 1, tzinfo=UTC))
    hass.states.async_set("sensor.coarse_step_energy", "0", watt_hours)
    await hass.async_block_till_done()
    freezer.move_to(datetime(2026, 7, 8, 22, 5, tzinfo=UTC))
    hass.states.async_set("sensor.grid_import", "1.0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "600", watt_hours)
    await hass.async_block_till_done()
    freezer.move_to(datetime(2026, 7, 8, 22, 30, tzinfo=UTC))
    async_fire_time_changed(hass, fire_all=True)
    await hass.async_block_till_done()

    # Then - 0.6 kWh, the same as if it had been there all along. A unit is a
    # property of each reading, not a snapshot of the instant the integration
    # happened to start
    aircon = entry.runtime_data.data.devices[next(iter(entry.subentries))]
    assert aircon.energy_kwh == Decimal("0.6")


async def test_a_counter_that_changes_unit_is_not_booked_across_the_change(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a plug counting kWh, which has been running long enough to have a
    # baseline
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    hass.states.async_set("sensor.grid_import", "0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "0.5", _ENERGY)
    entry = _entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    # When - a firmware update switches the same counter to watt hours, so the
    # number leaps from 0.5 to 500 while nothing at all was consumed
    watt_hours = {"unit_of_measurement": "Wh", "device_class": "energy"}
    freezer.move_to(datetime(2026, 7, 8, 22, 5, tzinfo=UTC))
    hass.states.async_set("sensor.grid_import", "1.0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "500", watt_hours)
    await hass.async_block_till_done()
    freezer.move_to(datetime(2026, 7, 8, 22, 30, tzinfo=UTC))
    async_fire_time_changed(hass, fire_all=True)
    await hass.async_block_till_done()

    # Then - nothing is booked. The baseline is denominated in the unit it was
    # taken in, so the difference between 0.5 kWh and 500 Wh is not energy: it
    # is two unrelated numbers, and 499.5 of anything is not what happened
    aircon = entry.runtime_data.data.devices[next(iter(entry.subentries))]
    assert aircon.energy_kwh == Decimal(0)

    # And - counting resumes from the new baseline, in the new unit
    freezer.move_to(datetime(2026, 7, 8, 22, 35, tzinfo=UTC))
    hass.states.async_set("sensor.grid_import", "2.0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "700", watt_hours)
    await hass.async_block_till_done()
    freezer.move_to(datetime(2026, 7, 8, 23, 0, tzinfo=UTC))
    async_fire_time_changed(hass, fire_all=True)
    await hass.async_block_till_done()

    aircon = entry.runtime_data.data.devices[next(iter(entry.subentries))]
    assert aircon.energy_kwh == Decimal("0.2")


async def test_the_coordinator_reports_warming_up_until_an_interval_closes(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a freshly configured home, metering from its first minute
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    hass.states.async_set("sensor.grid_import", "0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "0", _ENERGY)
    entry = _entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    coordinator = entry.runtime_data

    # When - readings arrive but the lateness margin has not yet elapsed
    freezer.move_to(datetime(2026, 7, 8, 22, 5, tzinfo=UTC))
    hass.states.async_set("sensor.grid_import", "1.0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "0.6", _ENERGY)
    await hass.async_block_till_done()

    # Then - the integration is warming up: counting, with nothing to show for it
    assert coordinator.is_warming_up() is True

    # When - the finalisation timer fires past the margin
    freezer.move_to(datetime(2026, 7, 8, 22, 30, tzinfo=UTC))
    async_fire_time_changed(hass, fire_all=True)
    await hass.async_block_till_done()

    # Then - it is warming up no longer
    assert coordinator.is_warming_up() is False


CIRCUIT_ENTITY = "sensor.kitchen_circuit_energy"


def _nested_entry() -> MockConfigEntry:
    """A household tracking a circuit and one appliance sitting on it."""
    return MockConfigEntry(
        domain=DOMAIN,
        data={
            CONF_PRICE_ENTITY: "sensor.price",
            CONF_CURRENCY: "EUR",
            CONF_GRID_IMPORT_ENTITY: "sensor.grid_import",
        },
        subentries_data=[
            ConfigSubentryData(
                subentry_type=SUBENTRY_TYPE_DEVICE,
                title="Kitchen Circuit",
                data={CONF_NAME: "Kitchen Circuit", CONF_ENERGY_ENTITY: CIRCUIT_ENTITY},
                unique_id=None,
            ),
            ConfigSubentryData(
                subentry_type=SUBENTRY_TYPE_DEVICE,
                title="Coarse Step Aircon",
                data={
                    CONF_NAME: "Coarse Step Aircon",
                    CONF_ENERGY_ENTITY: "sensor.coarse_step_energy",
                },
                unique_id=None,
            ),
        ],
    )


def _device_ids(entry: MockConfigEntry) -> list[str]:
    """The tracked devices' subentry ids, in entry order, without the grid's."""
    return [
        subentry_id
        for subentry_id, subentry in entry.subentries.items()
        if subentry.subentry_type == SUBENTRY_TYPE_DEVICE
    ]


def _energy_prefs(included_in_stat: str | None) -> MagicMock:
    """An energy manager whose device list optionally declares the hierarchy."""
    aircon: dict[str, str] = {"stat_consumption": "sensor.coarse_step_energy"}
    if included_in_stat is not None:
        aircon["included_in_stat"] = included_in_stat
    manager = MagicMock()
    manager.data = {
        "energy_sources": [],
        "device_consumption": [{"stat_consumption": CIRCUIT_ENTITY}, aircon],
    }
    return manager


async def _run_nested(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, manager: MagicMock
) -> MockConfigEntry:
    """One interval where the circuit carries 0.6 and the aircon 0.4 of it."""
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    for entity in ("sensor.grid_import", CIRCUIT_ENTITY, "sensor.coarse_step_energy"):
        hass.states.async_set(entity, "0", _ENERGY)
    entry = _nested_entry()
    entry.add_to_hass(hass)
    with patch(
        "custom_components.home_energy_advisor.coordinator.async_get_manager",
        AsyncMock(return_value=manager),
    ):
        await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()
        freezer.move_to(datetime(2026, 7, 8, 22, 5, tzinfo=UTC))
        hass.states.async_set("sensor.grid_import", "1.0", _ENERGY)
        hass.states.async_set(CIRCUIT_ENTITY, "0.6", _ENERGY)
        hass.states.async_set("sensor.coarse_step_energy", "0.4", _ENERGY)
        await hass.async_block_till_done()
        freezer.move_to(datetime(2026, 7, 8, 22, 30, tzinfo=UTC))
        async_fire_time_changed(hass, fire_all=True)
        await hass.async_block_till_done()
    return entry


async def test_the_energy_dashboards_hierarchy_reaches_the_engine(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given / When - the Energy Dashboard says the aircon's energy is already
    # inside the kitchen circuit's counter, which is what a clamp on a breaker
    # measures
    entry = await _run_nested(hass, freezer, _energy_prefs(CIRCUIT_ENTITY))

    # Then - the circuit books what it used itself, 0.6 - 0.4, and the aircon is
    # not counted against it a second time
    coordinator = entry.runtime_data
    circuit, aircon = (coordinator.data.devices[sub] for sub in _device_ids(entry))
    assert circuit.energy_kwh == Decimal("0.2")
    assert aircon.energy_kwh == Decimal("0.4")
    assert coordinator.data.untracked.energy_kwh == Decimal("0.4")


async def test_the_devices_sensor_says_which_device_each_one_sits_inside(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """The hierarchy has to reach a card, and it only knows row keys (HEA-153).

    The engine is keyed by subentry id. A card never sees one: a row is
    identified by the slug of its Actual Cost entity, because that survives a
    rename and is what exists on a Spanish install (ADR-0018). So the parent has
    to be published as the parent's own row key, not as the id we hold it by.
    """
    # Given / When - the Energy Dashboard says the aircon sits on the circuit
    await _run_nested(hass, freezer, _energy_prefs(CIRCUIT_ENTITY))

    # Then - the aircon's row names the circuit's row, by the key a card matches
    # on, and the circuit names nothing because it sits inside nothing
    state = hass.states.get("sensor.home_energy_advisor_devices")
    assert state is not None
    rows = {row["name"]: row for row in state.attributes["devices"]}
    assert rows["Coarse Step Aircon"]["upstream"] == rows["Kitchen Circuit"]["key"]
    assert rows["Kitchen Circuit"]["upstream"] is None

    # ...and the rows that are not devices carry the key too, so a card can read
    # it without knowing which kind of row it has
    assert rows["Untracked Energy Devices"]["upstream"] is None


async def test_a_flat_household_says_no_device_sits_inside_another(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given / When - no hierarchy declared, which is every household today
    entry = await _run_nested(hass, freezer, _energy_prefs(None))

    # Then - nothing claims a parent. A card indenting on a stale or guessed
    # value would invent a hierarchy the household never declared
    state = hass.states.get("sensor.home_energy_advisor_devices")
    assert state is not None
    assert [row["upstream"] for row in state.attributes["devices"]] == [
        None for _ in state.attributes["devices"]
    ]
    assert len(_device_ids(entry)) == 2


async def test_a_household_that_declares_no_hierarchy_is_accounted_flat(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given / When - the same two devices, and an Energy Dashboard that says
    # nothing about how they relate. This is the path every household without
    # nesting is on, and it must be untouched
    entry = await _run_nested(hass, freezer, _energy_prefs(None))

    # Then - both book their own counters. The circuit genuinely contains the
    # aircon here and is double counting it, which is the household's to declare
    # rather than ours to infer
    coordinator = entry.runtime_data
    circuit, aircon = (coordinator.data.devices[sub] for sub in _device_ids(entry))
    assert circuit.energy_kwh == Decimal("0.6")
    assert aircon.energy_kwh == Decimal("0.4")


async def test_a_household_whose_energy_data_cannot_be_read_still_sets_up(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given / When - the Energy Dashboard's data cannot be read at all
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    for entity in ("sensor.grid_import", CIRCUIT_ENTITY, "sensor.coarse_step_energy"):
        hass.states.async_set(entity, "0", _ENERGY)
    entry = _nested_entry()
    entry.add_to_hass(hass)
    with patch(
        "custom_components.home_energy_advisor.coordinator.async_get_manager",
        AsyncMock(side_effect=RuntimeError("no energy data")),
    ):
        await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()
        freezer.move_to(datetime(2026, 7, 8, 22, 5, tzinfo=UTC))
        hass.states.async_set("sensor.grid_import", "1.0", _ENERGY)
        hass.states.async_set(CIRCUIT_ENTITY, "0.6", _ENERGY)
        hass.states.async_set("sensor.coarse_step_energy", "0.4", _ENERGY)
        await hass.async_block_till_done()
        freezer.move_to(datetime(2026, 7, 8, 22, 30, tzinfo=UTC))
        async_fire_time_changed(hass, fire_all=True)
        await hass.async_block_till_done()

    # Then - the integration loads and accounts normally. Nesting is an
    # improvement on the figures, never a precondition for them, so a household
    # who has never opened the Energy Dashboard must not be held up by it.
    #
    # Which means these are the *flat* figures, the same ones
    # `test_a_household_that_declares_no_hierarchy_is_accounted_flat` pins: each
    # device books its own counter, un-netted. Had the unreadable manager left
    # the engine believing a hierarchy it could not read, the circuit would book
    # 0.2 here instead of 0.6.
    assert entry.state is ConfigEntryState.LOADED
    circuit, aircon = (
        entry.runtime_data.data.devices[sub] for sub in _device_ids(entry)
    )
    assert circuit.energy_kwh == Decimal("0.6")
    assert aircon.energy_kwh == Decimal("0.4")


def _nesting_listener(manager: MagicMock) -> Callable[[], Awaitable[None]]:
    """The callback the coordinator registered with the energy manager."""
    manager.async_listen_updates.assert_called_once()
    listener = manager.async_listen_updates.call_args.args[0]
    assert callable(listener)
    return cast("Callable[[], Awaitable[None]]", listener)


async def test_editing_the_energy_dashboard_re_nests_without_a_restart(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """The live mirror, which is the whole of HEA-168 rather than a convenience.

    A household describes their wiring in the Energy Dashboard and expects the
    figures to follow. Rebuilding the engine to take a new hierarchy would be a
    regression dressed as a config update - it would throw away the battery
    ledger, the open buckets and the retained ring (ADR-0021) - so what is
    asserted here is both halves: the new hierarchy applies, *and* what was
    already accounted is still there.
    """
    # Given - a household accounted flat, with a real total already booked
    manager = _energy_prefs(None)
    entry = await _run_nested(hass, freezer, manager)
    coordinator = entry.runtime_data
    circuit_key, aircon_key = _device_ids(entry)
    assert coordinator.data.devices[circuit_key].energy_kwh == Decimal("0.6")

    # When - they declare in the Energy Dashboard that the aircon sits on the
    # circuit, and Home Assistant tells every listener
    manager.data["device_consumption"][1]["included_in_stat"] = CIRCUIT_ENTITY
    with patch(
        "custom_components.home_energy_advisor.coordinator.async_get_manager",
        AsyncMock(return_value=manager),
    ):
        await _nesting_listener(manager)()

        # ...and a further interval is accounted under the new hierarchy
        freezer.move_to(datetime(2026, 7, 8, 22, 35, tzinfo=UTC))
        hass.states.async_set("sensor.grid_import", "2.0", _ENERGY)
        hass.states.async_set(CIRCUIT_ENTITY, "1.2", _ENERGY)
        hass.states.async_set("sensor.coarse_step_energy", "0.7", _ENERGY)
        await hass.async_block_till_done()
        await _tick(hass, freezer, datetime(2026, 7, 8, 23, 0, tzinfo=UTC))

    # Then - the second interval nets, 0.6 of circuit less 0.3 of aircon, and it
    # is *added* to what the first interval booked. A rebuilt engine would read
    # 0.3 here, having lost everything before the edit.
    devices = entry.runtime_data.data.devices
    assert devices[circuit_key].energy_kwh == Decimal("0.9")
    assert devices[aircon_key].energy_kwh == Decimal("0.7")

    # ...and what the cards read followed the same edit, with nothing reloaded.
    # The figures and the hierarchy a card draws come from one copy of this, held
    # by the engine, so they cannot come to disagree about it (HEA-153)
    state = hass.states.get("sensor.home_energy_advisor_devices")
    assert state is not None
    rows = {row["name"]: row for row in state.attributes["devices"]}
    assert rows["Coarse Step Aircon"]["upstream"] == rows["Kitchen Circuit"]["key"]


async def test_the_nesting_listener_is_harmless_once_its_entry_is_gone(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """`async_listen_updates` has no unsubscribe, checked in Home Assistant.

    Nothing removes a listener, so every reload leaves another one behind, bound
    to a coordinator that is no longer accounting for anybody. They are called
    for the rest of the run, every time the household touches the Energy
    Dashboard, which is why this is guarded rather than left to teardown.
    """
    # Given - a household whose entry has since been unloaded
    manager = _energy_prefs(None)
    entry = await _run_nested(hass, freezer, manager)
    listener = _nesting_listener(manager)
    await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()

    # When - the household edits the Energy Dashboard, and the listener that
    # outlived the entry is called with it
    manager.data["device_consumption"][1]["included_in_stat"] = CIRCUIT_ENTITY
    read_again = AsyncMock(return_value=manager)
    with patch(
        "custom_components.home_energy_advisor.coordinator.async_get_manager",
        read_again,
    ):
        await listener()

    # Then - it does not raise, and it does not go and read the preferences: a
    # dead coordinator re-nesting itself would be accounting nobody reads, on a
    # hierarchy nobody asked it about.
    read_again.assert_not_called()
    assert entry.state is ConfigEntryState.NOT_LOADED


def _aircon_with_a_yearly_counter(hass: HomeAssistant) -> str:
    """Register the aircon's meter and a yearly counter on one HA device.

    Returns the yearly counter's entity id, which is what a household picks in
    the Energy Dashboard when the device offers both.
    """
    owner = MockConfigEntry(domain="shelly")
    owner.add_to_hass(hass)
    device = dr.async_get(hass).async_get_or_create(
        config_entry_id=owner.entry_id, identifiers={("shelly", "aircon")}
    )
    registry = er.async_get(hass)
    lifetime = registry.async_get_or_create(
        "sensor",
        "shelly",
        "aircon_energy",
        device_id=device.id,
        suggested_object_id="coarse_step_energy",
    )
    assert lifetime.entity_id == "sensor.coarse_step_energy"
    return registry.async_get_or_create(
        "sensor",
        "shelly",
        "aircon_energy_year",
        device_id=device.id,
        suggested_object_id="coarse_step_energy_year",
    ).entity_id


async def test_nesting_by_another_sensor_of_a_tracked_device_is_put_to_the_household(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """The double count nothing else would show (HEA-271, discussion 58).

    A device offering a lifetime and a yearly counter is tracked from one and
    nested in the Energy Dashboard by the other. Netting needs the two counters
    the household declared contain each other, so the pair is not applied - and
    then the aircon is counted twice, alone and inside the circuit, while every
    figure still looks plausible.
    """
    # Given / When - the Energy Dashboard nests the aircon by its yearly counter
    manager = _energy_prefs(CIRCUIT_ENTITY)
    manager.data["device_consumption"][1]["stat_consumption"] = (
        _aircon_with_a_yearly_counter(hass)
    )
    entry = await _run_nested(hass, freezer, manager)
    _circuit_key, aircon_key = _device_ids(entry)

    # Then - the household is told which sensor to choose, in either place
    issue = ir.async_get(hass).async_get_issue(
        DOMAIN, issues.nesting_misread_issue_id(aircon_key)
    )
    assert issue is not None
    assert issue.translation_placeholders == {
        "name": "Coarse Step Aircon",
        "named": "sensor.coarse_step_energy_year",
        "read": "sensor.coarse_step_energy",
    }

    # ...and the diagnostics say the pair was skipped, and why
    nesting = (await async_get_config_entry_diagnostics(hass, entry))["nesting"]
    assert nesting == {
        "applied": [],
        "skipped": [
            {
                "entity": "sensor.coarse_step_energy_year",
                "inside": CIRCUIT_ENTITY,
                "reason": "another_sensor",
                "device": "Coarse Step Aircon",
                "parent": "Kitchen Circuit",
            }
        ],
    }

    # When - the household picks the sensor we read in the Energy Dashboard
    manager.data["device_consumption"][1]["stat_consumption"] = (
        "sensor.coarse_step_energy"
    )
    with patch(
        "custom_components.home_energy_advisor.coordinator.async_get_manager",
        AsyncMock(return_value=manager),
    ):
        await _nesting_listener(manager)()

    # Then - the Repair clears itself and the nesting is in force
    assert not _has_issue(hass, issues.nesting_misread_issue_id(aircon_key))
    nesting = (await async_get_config_entry_diagnostics(hass, entry))["nesting"]
    assert nesting == {
        "applied": [{"device": "Coarse Step Aircon", "inside": "Kitchen Circuit"}],
        "skipped": [],
    }


async def test_a_repair_left_by_a_removed_device_is_withdrawn(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a nesting Repair standing from an earlier run, for a device that
    # is no longer tracked
    stale = issues.nesting_misread_issue_id("gone")
    issues.async_raise(
        hass,
        stale,
        issues.ISSUE_NESTING_MISREAD,
        {"name": "Gone", "named": "sensor.a", "read": "sensor.b"},
    )

    # When - the integration starts and reads the Energy Dashboard
    await _run_nested(hass, freezer, _energy_prefs(CIRCUIT_ENTITY))

    # Then - nothing the Energy Dashboard says now names it, so it is cleared
    assert not _has_issue(hass, stale)


async def test_diagnostics_say_when_the_energy_dashboard_could_not_be_read(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - an Energy Dashboard whose data cannot be read
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    entry = _nested_entry()
    entry.add_to_hass(hass)
    with patch(
        "custom_components.home_energy_advisor.coordinator.async_get_manager",
        AsyncMock(side_effect=RuntimeError("no energy data")),
    ):
        await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()

    # When - the diagnostics are downloaded
    result = await async_get_config_entry_diagnostics(hass, entry)

    # Then - the nesting is None, not an empty list a reader would take for
    # "no nesting declared"
    assert result["nesting"] is None


def _battery_entry(*, soc: bool = True) -> MockConfigEntry:
    """A household with a battery, optionally telling us what is in it."""
    # The capacity is a number where every other value here is an entity id, so
    # the mapping holds both rather than being inferred as one or the other.
    data: dict[str, Any] = {
        CONF_PRICE_ENTITY: "sensor.price",
        CONF_CURRENCY: "EUR",
        CONF_GRID_IMPORT_ENTITY: "sensor.grid_import",
        CONF_BATTERY_CHARGE_ENTITY: "sensor.battery_charge",
        CONF_BATTERY_DISCHARGE_ENTITY: "sensor.battery_discharge",
        CONF_HOUSE_CONSUMPTION_ENTITY: "sensor.house_load",
    }
    if soc:
        data[CONF_BATTERY_SOC_ENTITY] = "sensor.battery_level"
        data[CONF_BATTERY_CAPACITY_KWH] = 5.0
    return MockConfigEntry(domain=DOMAIN, data=data, subentries_data=[])


async def _charged_home(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, entry: MockConfigEntry
) -> MockConfigEntry:
    """A household that charged 4 kWh from the grid, so the ledger holds some."""
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    for entity in (
        "sensor.grid_import",
        "sensor.battery_charge",
        "sensor.battery_discharge",
        "sensor.house_load",
    ):
        hass.states.async_set(entity, "0", _ENERGY)
    hass.states.async_set("sensor.battery_level", "80", {"device_class": "battery"})
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    freezer.move_to(datetime(2026, 7, 8, 22, 5, tzinfo=UTC))
    hass.states.async_set("sensor.grid_import", "4.0", _ENERGY)
    hass.states.async_set("sensor.battery_charge", "4.0", _ENERGY)
    await hass.async_block_till_done()
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 30, tzinfo=UTC))
    return entry


def _stored(entry: MockConfigEntry) -> Decimal:
    return Decimal(entry.runtime_data.diagnostics()["battery"]["stored_kwh"])


async def test_the_ledger_is_written_down_to_what_the_battery_reports(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a household whose ledger holds the 4 kWh it saw charged
    entry = await _charged_home(hass, freezer, _battery_entry())
    assert _stored(entry) == Decimal("4.0")

    # When - the battery says it is at 20 % of its 5 kWh
    hass.states.async_set("sensor.battery_level", "20", {"device_class": "battery"})
    await hass.async_block_till_done()
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 31, tzinfo=UTC))

    # Then - the books say 1 kWh, because that is what is in there. Without this
    # the inventory only ever rises, and its one self-correction - being drained
    # to empty - is exactly what the excess prevents (HEA-178)
    assert _stored(entry) == Decimal("1.0")


async def test_a_battery_that_says_nothing_leaves_the_ledger_alone(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a household whose battery reports its level
    entry = await _charged_home(hass, freezer, _battery_entry())

    # When - that sensor goes unavailable, as any sensor may
    hass.states.async_set("sensor.battery_level", "unavailable")
    await hass.async_block_till_done()
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 31, tzinfo=UTC))

    # Then - the ledger is untouched. Reading silence as zero would empty it and
    # price every later discharge at nothing, which is this ticket's own defect
    # with the sign reversed
    assert _stored(entry) == Decimal("4.0")


async def test_a_household_who_configured_no_level_is_unaffected(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given / When - a battery household who has not answered the optional
    # questions, which is every existing install
    entry = await _charged_home(hass, freezer, _battery_entry(soc=False))
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 31, tzinfo=UTC))

    # Then - the ledger behaves exactly as it did before any of this existed
    assert _stored(entry) == Decimal("4.0")


async def test_a_configured_device_with_no_figures_at_all_is_reported(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """The silence that cost a morning (HEA-192).

    On the demo instance, seven of nine devices ended up with no entities at all
    after a batch of additions. Every figure for them was absent rather than
    wrong, their energy fell into Untracked, the whole-home total stayed right,
    and **nothing anywhere said so** - no Repair, no log line, and a dashboard
    that simply had fewer devices on it than the household had configured.

    The cause has not been reproduced outside that instance. This reports the
    state whatever causes it, which is the half that can be made reliable.
    """
    # Given - a running home whose device then loses its entities, which is the
    # end state observed, reached directly rather than through the race
    entry = await _setup_running_home(hass, freezer)
    registry = er.async_get(hass)
    subentry_id = next(iter(entry.subentries))
    theirs = [
        ours for ours in _ours(hass, entry) if ours.config_subentry_id == subentry_id
    ]
    assert theirs, "the fixture must start with a device that has figures"
    for ours in theirs:
        registry.async_remove(ours.entity_id)
    await hass.async_block_till_done()

    # When - the health pass runs
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 6, tzinfo=UTC))

    # Then - the device is named, so a household can see which of the ones they
    # added is reporting nothing. Named rather than counted: with eight missing,
    # "eight devices" sends them looking at all of them
    issue = ir.async_get(hass).async_get_issue(
        DOMAIN, issues.device_without_figures_issue_id(subentry_id)
    )
    assert issue is not None
    assert issue.translation_placeholders == {
        "name": entry.subentries[subentry_id].title
    }


async def test_a_device_whose_figures_are_merely_disabled_is_not_reported_as_missing(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a device whose figures exist but are switched off, which HEA-190
    # already reports and which must not be told twice in two different voices
    entry = await _home_whose_entities_arrive_disabled(hass, freezer)
    subentry_id = next(iter(entry.subentries))

    # When
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 6, tzinfo=UTC))

    # Then - registered is registered. A disabled figure is a household's own
    # setting and has its own Repair; this one is for a figure that was never
    # created at all
    assert not _has_issue(hass, issues.device_without_figures_issue_id(subentry_id))


async def test_a_device_that_never_draws_anything_is_never_reported_as_missing(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """A device that is off for the season, which is HEA-24's rule and its trap.

    "No figures" means no figures *exist*, never "every figure reads zero". The
    two are a word apart and lead opposite ways: a device that is genuinely off
    all summer reads zero correctly, for months, and a Repair about it is one a
    household must dismiss over and over for a device that is behaving (HEA-176,
    HEA-24).

    Whoever next touches this check will be tempted to ask whether the figures
    carry anything, because that is what the wording sounds like. This is here to
    fail them.
    """
    # Given - a configured device whose source sits at zero and never moves, the
    # radiator nobody has plugged in since spring
    entry = await _setup_running_home(hass, freezer)
    subentry_id = next(iter(entry.subentries))
    issue_id = issues.device_without_figures_issue_id(subentry_id)

    # When - a full day of it, long past any grace period
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 6, tzinfo=UTC))
    assert not _has_issue(hass, issue_id)
    await _tick(hass, freezer, datetime(2026, 7, 9, 22, 6, tzinfo=UTC))

    # Then - still nothing, and the reason is that its figures exist. This home
    # is grid-only, so HEA-175 has deliberately disabled the device's by-source
    # figures as well - which makes the point twice over: some of them are off on
    # purpose, it still draws nothing, and neither fact is a fault
    assert not _has_issue(hass, issue_id)
    theirs = [
        ours for ours in _ours(hass, entry) if ours.config_subentry_id == subentry_id
    ]
    assert theirs, "a device with no registry entries would be the fault, not this"

    # ...and the figure a household reads is published, enabled, and honestly zero
    published = hass.states.get("sensor.coarse_step_aircon_energy_used")
    assert published is not None, "the figure a household reads must exist"
    assert published.state == "0.000000"


async def _home_whose_entities_arrive_disabled(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> MockConfigEntry:
    """A grid-only home set up with "Enable newly added entities" switched off.

    Home Assistant applies that preference in `async_get_or_create`, so it has to
    be set before the platform registers anything - which is also the order a
    household meets it in, having switched it off at some earlier point.
    """
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    hass.states.async_set("sensor.grid_import", "0", _ENERGY)
    hass.states.async_set("sensor.coarse_step_energy", "0", _ENERGY)
    entry = _entry()
    entry.add_to_hass(hass)
    hass.config_entries.async_update_entry(entry, pref_disable_new_entities=True)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


def _ours(hass: HomeAssistant, entry: MockConfigEntry) -> list[er.RegistryEntry]:
    return er.async_entries_for_config_entry(er.async_get(hass), entry.entry_id)


async def test_a_figure_that_arrived_disabled_is_named_in_repairs(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """The household-facing half of the GitHub 32 diagnosis (HEA-190).

    `Thorinair` added a device, every entity arrived disabled, and nothing he
    could see said why. He had not knowingly switched the setting off, so no
    amount of looking would have led him to it - he opened an issue instead.
    """
    # Given - that household: the preference off, so the platform's figures were
    # all registered disabled
    entry = await _home_whose_entities_arrive_disabled(hass, freezer)
    issue_id = new_entities_disabled_issue_id(entry.entry_id)

    # When - the health pass runs
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 6, tzinfo=UTC))

    # Then - the Repair names how many figures are not reaching them. All 33 were
    # caught by the preference, but only the 11 we asked to be enabled are a
    # fault: the other 22 are HEA-175's and ADR-0033's, disabled on purpose
    # because this home has no generation or battery to measure
    disabled = [
        ours
        for ours in _ours(hass, entry)
        if ours.disabled_by is er.RegistryEntryDisabler.INTEGRATION
    ]
    assert len(disabled) == 33
    issue = ir.async_get(hass).async_get_issue(DOMAIN, issue_id)
    assert issue is not None
    assert issue.translation_placeholders == {"count": "11"}


async def test_a_grid_only_home_is_not_told_about_figures_we_switched_off(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - the same home with the preference left alone, which is almost every
    # household. HEA-175 and ADR-0033 still disable twenty-two by-source, battery
    # and forgone figures here, with the same `INTEGRATION` disabler the
    # preference uses
    entry = await _setup_running_home(hass, freezer)
    by_us = [
        ours
        for ours in _ours(hass, entry)
        if ours.disabled_by is er.RegistryEntryDisabler.INTEGRATION
    ]
    assert len(by_us) == 22, "the fixture must be a home we deliberately quieten"

    # When
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 6, tzinfo=UTC))

    # Then - nothing. A Repair on almost every grid-only install is HEA-24's
    # exact failure, and the disabler cannot tell these apart from the
    # preference's - only asking what we requested can
    assert not _has_issue(hass, new_entities_disabled_issue_id(entry.entry_id))


async def test_the_repair_waits_for_the_figures_not_for_the_setting(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """Turning the setting back on does not re-enable what already arrived.

    Home Assistant reads `pref_disable_new_entities` once, in
    `async_get_or_create`. So a household who finds the setting and fixes it
    still has disabled entities, still has no figures, and would have had the
    only signal about it taken away. The Repair tracks the symptom instead.
    """
    # Given - the raised Repair
    entry = await _home_whose_entities_arrive_disabled(hass, freezer)
    issue_id = new_entities_disabled_issue_id(entry.entry_id)
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 6, tzinfo=UTC))
    assert _has_issue(hass, issue_id)

    # When - they find the setting and turn it back on
    hass.config_entries.async_update_entry(entry, pref_disable_new_entities=False)
    await hass.async_block_till_done()
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 11, tzinfo=UTC))

    # Then - it stays open, because their figures still do not work
    assert _has_issue(hass, issue_id)

    # When - they enable the figures themselves, which is what actually fixes it
    registry = er.async_get(hass)
    for ours in _ours(hass, entry):
        if ours.disabled_by is er.RegistryEntryDisabler.INTEGRATION:
            registry.async_update_entity(ours.entity_id, disabled_by=None)
    await hass.async_block_till_done()
    await _tick(hass, freezer, datetime(2026, 7, 8, 22, 16, tzinfo=UTC))

    # Then - and only then - it clears
    assert not _has_issue(hass, issue_id)


def _solar_entry() -> MockConfigEntry:
    """A home whose panels serve the house, with one tracked device on them."""
    return MockConfigEntry(
        domain=DOMAIN,
        data={
            CONF_PRICE_ENTITY: "sensor.price",
            CONF_CURRENCY: "EUR",
            CONF_GRID_IMPORT_ENTITY: "sensor.grid_import",
            CONF_GENERATION_ENTITY: "sensor.generation",
            CONF_HOUSE_CONSUMPTION_ENTITY: "sensor.house_load",
        },
        subentries_data=[
            ConfigSubentryData(
                subentry_type=SUBENTRY_TYPE_DEVICE,
                title="Coarse Step Aircon",
                data={
                    CONF_NAME: "Coarse Step Aircon",
                    CONF_ENERGY_ENTITY: "sensor.coarse_step_energy",
                },
                unique_id=None,
            )
        ],
    )


def _two_array_entry() -> MockConfigEntry:
    """Panels on two inverter inputs, no single meter holding both (HEA-219).

    At the current schema version, so the list is what the household stored
    rather than something a migration made.
    """
    return MockConfigEntry(
        domain=DOMAIN,
        version=4,
        data={
            CONF_PRICE_ENTITY: "sensor.price",
            CONF_CURRENCY: "EUR",
            CONF_GRID_IMPORT_ENTITY: "sensor.grid_import",
            CONF_GRID_EXPORT_ENTITY: "sensor.grid_export",
            CONF_GENERATION_ENTITY: [
                "sensor.east_array_energy",
                "sensor.west_array_energy",
            ],
        },
    )


async def _two_arrays_at_zero(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> MockConfigEntry:
    freezer.move_to(datetime(2026, 7, 8, 12, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    for meter in (
        "sensor.grid_import",
        "sensor.grid_export",
        "sensor.east_array_energy",
        "sensor.west_array_energy",
    ):
        hass.states.async_set(meter, "0", _ENERGY)
    entry = _two_array_entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def test_every_generation_meter_reaches_the_accounting(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given
    entry = await _two_arrays_at_zero(hass, freezer)

    # When - the east array makes 1.5 kWh and the west 0.5, the house imports 1
    # and exports 1
    freezer.move_to(datetime(2026, 7, 8, 12, 5, tzinfo=UTC))
    hass.states.async_set("sensor.east_array_energy", "1.5", _ENERGY)
    hass.states.async_set("sensor.west_array_energy", "0.5", _ENERGY)
    hass.states.async_set("sensor.grid_import", "1.0", _ENERGY)
    hass.states.async_set("sensor.grid_export", "1.0", _ENERGY)
    await hass.async_block_till_done()
    await _tick(hass, freezer, datetime(2026, 7, 8, 12, 30, tzinfo=UTC))

    # Then - the house used 1 imported plus 2 generated less 1 exported
    untracked = entry.runtime_data.data.untracked
    assert untracked.energy_kwh == Decimal("2.0")
    assert untracked.energy_from_generation == Decimal("1.0")
    # and the diagnostics name both arrays against the one role
    house_sources = entry.runtime_data.diagnostics()["config"]["house_sources"]
    assert {"role": "generation", "entity": "sensor.east_array_energy"} in house_sources
    assert {"role": "generation", "entity": "sensor.west_array_energy"} in house_sources


async def test_one_array_going_unavailable_raises_its_own_repair(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - a running two-array home whose west meter then goes unavailable
    await _two_arrays_at_zero(hass, freezer)
    freezer.move_to(datetime(2026, 7, 8, 12, 1, tzinfo=UTC))
    hass.states.async_set("sensor.west_array_energy", "unavailable")
    await hass.async_block_till_done()

    # When - the outage passes the one-hour grace
    await _tick(hass, freezer, datetime(2026, 7, 8, 13, 5, tzinfo=UTC))

    # Then - the Repair names that meter, and not the one still reporting
    assert _has_issue(hass, source_unavailable_issue_id("sensor.west_array_energy"))
    assert not _has_issue(hass, source_unavailable_issue_id("sensor.east_array_energy"))


async def _one_busy_interval(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, *, charging: str | None
) -> MockConfigEntry:
    """One interval in which the house imports, generates and charges at once.

    Discussion 35's household, 09:50: import 0.0117, generation 0.0204, charge
    0.0212 kWh, and no house meter (HEA-233).
    """
    freezer.move_to(datetime(2026, 10, 16, 9, 50, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.3948")
    meters = (
        "grid_import",
        "grid_export",
        "solar",
        "battery_charge",
        "battery_discharge",
    )
    for meter in meters:
        hass.states.async_set(f"sensor.{meter}", "0", _ENERGY)
    data = {
        CONF_PRICE_ENTITY: "sensor.price",
        CONF_CURRENCY: "EUR",
        CONF_GRID_IMPORT_ENTITY: "sensor.grid_import",
        CONF_GRID_EXPORT_ENTITY: "sensor.grid_export",
        CONF_GENERATION_ENTITY: ["sensor.solar"],
        CONF_BATTERY_CHARGE_ENTITY: "sensor.battery_charge",
        CONF_BATTERY_DISCHARGE_ENTITY: "sensor.battery_discharge",
    }
    if charging is not None:
        data[CONF_BATTERY_CHARGING] = charging
    entry = MockConfigEntry(domain=DOMAIN, version=5, data=data)
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    freezer.move_to(datetime(2026, 10, 16, 9, 55, tzinfo=UTC))
    hass.states.async_set("sensor.grid_import", "0.0117", _ENERGY)
    hass.states.async_set("sensor.solar", "0.0204", _ENERGY)
    hass.states.async_set("sensor.battery_charge", "0.0212", _ENERGY)
    await hass.async_block_till_done()
    await _tick(hass, freezer, datetime(2026, 10, 16, 10, 20, tzinfo=UTC))
    return entry


async def test_a_battery_charged_from_the_grid_too_is_booked_import_first(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given / When - the household says an optimiser charges it from the grid
    entry = await _one_busy_interval(hass, freezer, charging="grid_too")

    # Then - the import went into the battery and the house kept the sunshine
    untracked = entry.runtime_data.data.untracked
    assert untracked.energy_from_generation == Decimal("0.0109")
    assert untracked.energy_from_grid == Decimal(0)
    # and the diagnostics say which answer is in force
    config = entry.runtime_data.diagnostics()["config"]
    assert config["battery_charging"] == "grid_too"


async def test_a_household_that_never_answered_charges_from_spare_solar(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given / When - an entry that holds no answer
    entry = await _one_busy_interval(hass, freezer, charging=None)

    # Then - the panels filled the battery while the grid ran the house, and the
    # diagnostics name the default rather than leaving its absence to be read
    untracked = entry.runtime_data.data.untracked
    assert untracked.energy_from_grid == Decimal("0.0109")
    assert untracked.energy_from_generation == Decimal(0)
    config = entry.runtime_data.diagnostics()["config"]
    assert config["battery_charging"] == "spare_solar"


def _export_prefs(
    *, price_entity: str | None = None, number: float | None = None
) -> MagicMock:
    """An energy manager whose grid source declares what export earns.

    The **flow-list** shape, which is what a household configured before 2026.9
    has and what a stored preference is migrated *from*. The newer on-source
    shape is built by `_export_prefs_on_source` below.

    This docstring used to say the other shape was "exercised elsewhere". It was
    not: that was true of the *meter* reader in the config flow, which is safe
    because `stat_energy_to` means the same thing in both. The prices do not, and
    claiming coverage that did not exist is what let 0.8.0 ship reading the
    import price as the export one (HEA-209).
    """
    flow: dict[str, object] = {"stat_energy_to": "sensor.grid_export"}
    if price_entity is not None:
        flow["entity_energy_price"] = price_entity
    if number is not None:
        flow["number_energy_price"] = number
    manager = MagicMock()
    manager.data = {
        "energy_sources": [
            {
                "type": "grid",
                "flow_from": [{"stat_energy_from": "sensor.grid_import"}],
                "flow_to": [flow],
            }
        ],
        "device_consumption": [],
    }
    return manager


async def _run_solar(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, manager: MagicMock
) -> MockConfigEntry:
    """One interval the sun serves entirely, with the aircon taking 0.5 kWh.

    The grid meter is present and never moves, so the interval's blend is the
    sun alone and the device's generation share is exactly its own draw.
    """
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    hass.states.async_set("sensor.export_price", "0.05")
    for entity in (
        "sensor.grid_import",
        "sensor.generation",
        "sensor.house_load",
        "sensor.coarse_step_energy",
    ):
        hass.states.async_set(entity, "0", _ENERGY)
    entry = _solar_entry()
    entry.add_to_hass(hass)
    with patch(
        "custom_components.home_energy_advisor.coordinator.async_get_manager",
        AsyncMock(return_value=manager),
    ):
        await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()
        freezer.move_to(datetime(2026, 7, 8, 22, 5, tzinfo=UTC))
        hass.states.async_set("sensor.generation", "1.0", _ENERGY)
        hass.states.async_set("sensor.house_load", "1.0", _ENERGY)
        hass.states.async_set("sensor.coarse_step_energy", "0.5", _ENERGY)
        await hass.async_block_till_done()
        freezer.move_to(datetime(2026, 7, 8, 22, 30, tzinfo=UTC))
        async_fire_time_changed(hass, fire_all=True)
        await hass.async_block_till_done()
    return entry


async def test_the_export_price_reaches_the_engine_from_the_energy_dashboard(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """The rate is read where the household already declared it (ADR-0026).

    No field of our own asks for it: a second copy would be a second source of
    truth, and it would diverge the first time somebody edited one and not the
    other with nothing on any screen to say which was in force.
    """
    # Given / When - a solar home whose Energy Dashboard names an export price
    # entity reading five cents
    entry = await _run_solar(
        hass, freezer, _export_prefs(price_entity="sensor.export_price")
    )

    # Then - the half kilowatt hour of sunshine the aircon used is booked as
    # having given up five cents a unit
    coordinator = entry.runtime_data
    aircon = next(iter(coordinator.data.devices.values()))
    assert aircon.energy_from_generation == Decimal("0.5")
    assert aircon.forgone_export == Decimal("0.025")
    # And the cost itself has not moved: this is published beside it, never in it
    assert aircon.actual_cost == Decimal(0)


async def test_a_static_export_price_is_read_too(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """A household can price export with a number instead of a sensor."""
    # Given / When - the same home, priced at a flat twenty cents
    entry = await _run_solar(hass, freezer, _export_prefs(number=0.2))

    # Then - the same half kilowatt hour at that rate
    coordinator = entry.runtime_data
    aircon = next(iter(coordinator.data.devices.values()))
    assert aircon.forgone_export == Decimal("0.1")


async def test_a_household_who_declares_no_export_price_forgoes_nothing(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """Today's behaviour, for a home with no export arrangement.

    For them self-consumed generation really is free, and ADR-0026 promises them
    no figure rather than a guessed rate.
    """
    # Given / When - a grid source that names no export price at all
    entry = await _run_solar(hass, freezer, _export_prefs())

    # Then - the sunshine was used, and nothing was given up
    coordinator = entry.runtime_data
    aircon = next(iter(coordinator.data.devices.values()))
    assert aircon.energy_from_generation == Decimal("0.5")
    assert aircon.forgone_export == Decimal(0)


async def test_editing_the_export_price_reaches_the_engine_without_a_restart(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """The claim that justifies reading it live rather than copying it.

    A copy taken at setup would answer with the rate that was in force when the
    integration last loaded, and nothing on any screen would say so. This is the
    same contract the device hierarchy already has (HEA-153).

    The edit lands before any generation has been served, so the figure below can
    only have come from the new rate: there is no earlier energy for the old one
    to have priced.
    """
    # Given - a solar home set up against a five-cent export price
    freezer.move_to(datetime(2026, 7, 8, 22, 0, tzinfo=UTC))
    hass.states.async_set("sensor.price", "0.30")
    hass.states.async_set("sensor.export_price", "0.05")
    for entity in (
        "sensor.grid_import",
        "sensor.generation",
        "sensor.house_load",
        "sensor.coarse_step_energy",
    ):
        hass.states.async_set(entity, "0", _ENERGY)
    manager = _export_prefs(price_entity="sensor.export_price")
    entry = _solar_entry()
    entry.add_to_hass(hass)
    with patch(
        "custom_components.home_energy_advisor.coordinator.async_get_manager",
        AsyncMock(return_value=manager),
    ):
        await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()

        # When - the household repoints the Energy Dashboard at a dearer price
        # and it tells its listeners, before any sunshine has been accounted for
        hass.states.async_set("sensor.better_tariff", "0.20")
        manager.data["energy_sources"][0]["flow_to"][0]["entity_energy_price"] = (
            "sensor.better_tariff"
        )
        await manager.async_listen_updates.call_args[0][0]()
        await hass.async_block_till_done()

        # And - an interval the sun serves entirely, the aircon taking half of it
        freezer.move_to(datetime(2026, 7, 8, 22, 5, tzinfo=UTC))
        hass.states.async_set("sensor.generation", "1.0", _ENERGY)
        hass.states.async_set("sensor.house_load", "1.0", _ENERGY)
        hass.states.async_set("sensor.coarse_step_energy", "0.5", _ENERGY)
        await hass.async_block_till_done()
        freezer.move_to(datetime(2026, 7, 8, 22, 30, tzinfo=UTC))
        async_fire_time_changed(hass, fire_all=True)
        await hass.async_block_till_done()

    # Then - twenty cents a unit, not five. A copy taken at setup would read
    # 0.025 here, which is what makes this worth asserting.
    aircon = next(iter(entry.runtime_data.data.devices.values()))
    assert aircon.energy_from_generation == Decimal("0.5")
    assert aircon.forgone_export == Decimal("0.5") * Decimal("0.20")
    assert aircon.forgone_export == Decimal("0.100")


def _export_prefs_on_source(
    *, export_entity: str | None = None, export_number: float | None = None
) -> MagicMock:
    """The 2026.9 shape, where a grid source carries its flows itself.

    Modelled on the reference instance's real preferences, which is where the
    difference showed up. **The two shapes do not name the export price the
    same.** In the flow lists above it is `entity_energy_price` on the `flow_to`
    entry; here that key means the *import* price, and the export one has a
    suffix of its own. Reading the source as though it were a flow therefore
    picks up the import price and calls it export.

    The import price is always present, because that is the case that made the
    fault invisible: a fallback only misfires when there is something to fall
    back onto (HEA-209).
    """
    manager = MagicMock()
    manager.data = {
        "energy_sources": [
            {
                "type": "grid",
                "name": "Electricity",
                "stat_energy_from": "sensor.grid_import",
                "stat_energy_to": "sensor.grid_export",
                "entity_energy_price": "sensor.price",
                "number_energy_price": None,
                "entity_energy_price_export": export_entity,
                "number_energy_price_export": export_number,
                "cost_adjustment_day": 0,
            }
        ],
        "device_consumption": [],
    }
    return manager


async def test_the_export_price_is_read_from_the_modern_preference_shape(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """The shape most households are on, and the one 0.8.0 got wrong (HEA-209).

    The import price is five cents dearer per unit than the export price here,
    so the two readings are told apart by the figure rather than by inspection.
    """
    # Given / When - a grid source in the on-source shape, exporting at five
    # cents while importing at thirty
    entry = await _run_solar(
        hass, freezer, _export_prefs_on_source(export_entity="sensor.export_price")
    )

    # Then - half a kilowatt hour of sunshine at the *export* rate
    coordinator = entry.runtime_data
    aircon = next(iter(coordinator.data.devices.values()))
    assert aircon.forgone_export == Decimal("0.025")
    # And - not at the import rate, which is what reading the source as though
    # it were a flow produces, and which is six times the right answer
    assert aircon.forgone_export != Decimal("0.5") * Decimal("0.30")


async def test_an_import_price_is_never_mistaken_for_an_export_price(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """A household who are paid nothing for export forgo nothing.

    The reference instance is exactly this: an import price configured, no
    export price, and a correct Forgone Export of zero throughout. 0.8.0 would
    have valued every unit of their self-consumed generation at the import rate
    and added it to the cost column, growing every sunny day.
    """
    # Given / When - an import price and no export price at all
    entry = await _run_solar(hass, freezer, _export_prefs_on_source())

    # Then - the sunshine was used, and nothing was given up
    coordinator = entry.runtime_data
    aircon = next(iter(coordinator.data.devices.values()))
    assert aircon.energy_from_generation == Decimal("0.5")
    assert aircon.forgone_export == Decimal(0)


async def test_a_static_export_price_is_read_from_the_modern_shape_too(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given / When - the same shape, priced with a number rather than a sensor
    entry = await _run_solar(hass, freezer, _export_prefs_on_source(export_number=0.2))

    # Then
    coordinator = entry.runtime_data
    aircon = next(iter(coordinator.data.devices.values()))
    assert aircon.forgone_export == Decimal("0.1")


def _compensated_by(statistic: str) -> MagicMock:
    """The on-source shape, export credited by a compensation total, not a price."""
    manager = _export_prefs_on_source()
    manager.data["energy_sources"][0]["stat_compensation"] = statistic
    return manager


def _own_price_sensors(hass: HomeAssistant) -> None:
    """This integration's export price and export compensation, as provided.

    The export price reads five cents, as `_run_solar` sets the household's.
    """
    registry = er.async_get(hass)
    for key in ("export_price", "export_compensation"):
        registry.async_get_or_create(
            "sensor",
            DOMAIN,
            f"provided_current_plan_{key}",
            suggested_object_id=f"home_energy_advisor_{key}",
        )
    hass.states.async_set("sensor.home_energy_advisor_export_price", "0.05")


async def test_the_export_price_follows_this_integrations_own_compensation_back(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """Export credited by our own total is priced at our own export price (HEA-331).

    A capped plan's export is told to the Energy Dashboard as a running total,
    which has no rate in it. Where the total is this integration's, the rate it
    is built from is its export price sensor, so the engine reads that.
    """
    # Given - the Energy Dashboard credits export by this integration's total
    _own_price_sensors(hass)

    # When
    entry = await _run_solar(
        hass, freezer, _compensated_by("sensor.home_energy_advisor_export_compensation")
    )

    # Then - half a kilowatt hour of sunshine at five cents
    aircon = next(iter(entry.runtime_data.data.devices.values()))
    assert aircon.forgone_export == Decimal("0.025")


async def test_a_compensation_total_of_the_households_own_has_no_price_in_it(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    # Given - our sensors exist, but the Energy Dashboard credits export by a
    # total the household keeps itself
    _own_price_sensors(hass)

    # When
    entry = await _run_solar(hass, freezer, _compensated_by("sensor.my_compensation"))

    # Then - no rate is guessed from it
    aircon = next(iter(entry.runtime_data.data.devices.values()))
    assert aircon.forgone_export == Decimal(0)
