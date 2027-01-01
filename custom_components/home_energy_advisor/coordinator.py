"""Runtime coordinator: wires the HA state machine to the accounting runtime.

Feeds every configured meter's state changes into a pure-Python ``Accountant``
(HEA-21 stage A), finalises completed intervals on a timer, and publishes the
per-device running totals as the coordinator data the sensors (HEA-22) read.

The coordinator is push-mode: it never polls. State-change events and the
finalisation timer drive ``async_set_updated_data``. Config changes are picked up
by the config entry reloading (the reconfigure/options flows request it), which
rebuilds the coordinator from scratch.
"""

from __future__ import annotations

import logging
from collections import Counter
from datetime import timedelta
from decimal import Decimal, InvalidOperation
from typing import TYPE_CHECKING

from homeassistant.components.energy.data import async_get_manager
from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.core import callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import (
    async_track_state_change_event,
    async_track_state_report_event,
    async_track_time_interval,
)
from homeassistant.helpers.start import async_at_started
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator
from homeassistant.util import dt as dt_util

from . import issues
from .accountant_store import AccountantStore, SnapshotStatus
from .battery_capacity import Capacity, capacity_of
from .const import (
    CONF_BATTERY_CHARGE_ENTITY,
    CONF_BATTERY_CHARGING,
    CONF_BATTERY_DISCHARGE_ENTITY,
    CONF_CURRENCY,
    CONF_CYCLE_QUARTERLY,
    CONF_CYCLE_WEEKLY,
    CONF_CYCLE_YEARLY,
    CONF_DEVICE_COST_BOUNDS,
    CONF_ENERGY_ENTITY,
    CONF_GENERATION_ENTITY,
    CONF_GRID_EXPORT_ENTITY,
    CONF_GRID_IMPORT_ENTITY,
    CONF_HOUSE_CONSUMPTION_ENTITY,
    CONF_POWER_ENTITY,
    DEFAULT_CURRENCY,
    DOMAIN,
    SIGNAL_RESET_TOTALS,
    SUBENTRY_TYPE_DEVICE,
)
from .energy_dashboard import async_check as async_check_energy_dashboard
from .energy_dashboard import export_price_of, legacy_prefs
from .engine.accountant import Accountant, SourceRole, Totals
from .engine.battery_shares import BatteryMeters
from .engine.energy_source import EnergyUnit, energy_unit
from .engine.house_balance import ChargeSource
from .engine.level_log import LevelLog, LevelReason
from .house_inputs import (
    Battery,
    batteries_of,
    battery_meters,
    grid_meters,
    grid_meters_of,
    house_entities,
)
from .nesting import Nesting, nesting_of
from .source_history import async_has_ever_reported

if TYPE_CHECKING:
    from collections.abc import Mapping
    from datetime import datetime
    from typing import Any

    from homeassistant.core import (
        CALLBACK_TYPE,
        Event,
        EventStateChangedData,
        EventStateReportedData,
        HomeAssistant,
        State,
    )

    from .engine.accountant import DeviceTotals

_LOGGER = logging.getLogger(__name__)

_FINALIZE_INTERVAL = timedelta(minutes=1)
_UNAVAILABLE = {"unavailable", "unknown"}

# HEA-24 Repairs. A critical input (price or a house-level source) may be gone
# this long before a Repair is raised - long enough to ride out restarts and brief
# outages, short enough to surface a genuinely dead sensor the same day.
_UNAVAILABLE_GRACE = timedelta(hours=1)
# ADR-0024. How long the reading that moves a device's figures may be unavailable,
# or absent, before that device's Last Reading sensor withdraws itself to say so
# (HEA-176). The figures themselves never follow: what a device has cost so far
# stays true however long its meter has been quiet. Longer than the engine's own
# settle window - three buckets of lateness plus the bucket - so a figure is never
# called stale while its last real energy is still being published; long enough to
# ride out a restart or an integration reload; and half the hour a critical input
# gets before a Repair, because an unavailable entity clears itself while a Repair
# has to be dismissed by hand.
_SOURCE_STALE_GRACE = timedelta(minutes=30)
# How far the published totals may sit above the metered house before the
# household is told. Calibrated rather than chosen: replaying 72 h of real
# readings forgives nothing at all, and drifting those same readings through a
# synthetic over-read gives 0.01 % at 1 %, 0.17 % at 10 % and 0.61 % at 25 %. One
# percent is therefore far outside anything reporting latency produces, and needs
# roughly a 30-40 % over-read to reach - egregious, which is the bar a Repair
# nobody can act on has to clear (HEA-69, HEA-82). It is the floor: device
# meters each read a percent or two off with nothing counted twice, and the more
# of the house they measure the further that lifts the total, so the limit grows
# with the tracked share (HEA-297).
_UNRECONCILED_SHARE_FLOOR = Decimal("0.01")
_UNRECONCILED_SHARE_PER_TRACKED = Decimal("0.03")


def unreconciled_limit(tracked_share: Decimal) -> Decimal:
    """The unreconciled share past which meter accuracy no longer explains it."""
    allowed = _UNRECONCILED_SHARE_PER_TRACKED * tracked_share
    return max(_UNRECONCILED_SHARE_FLOOR, allowed)


# Where the scale-change Repair sends a household for the full instructions.
# The Repair itself stays short: the fix is a template sensor, and a YAML
# snippet inside a notification is a thing people paste without reading - which
# on a scale problem means getting the direction wrong and being out by a
# hundred rather than by ten (HEA-159).
_SCALE_HELP_URL = (
    "https://github.com/consultingtedds/ha-home-energy-advisor"
    "/blob/main/docs/troubleshooting.md#a-device-paused-after-its-firmware-updated"
)

# Where the implausible-source Repair sends a household: what being set aside
# does to their figures, and how to tell a faulty sensor from a sparse one
# (HEA-226).
_IMPLAUSIBLE_HELP_URL = (
    "https://github.com/consultingtedds/ha-home-energy-advisor"
    "/blob/main/docs/troubleshooting.md"
    "#a-device-is-reporting-more-energy-than-the-whole-house"
)

# Two places, as kWh: enough to compare with a sensor's history, and no false
# precision in a notification.
_KWH_SHOWN = Decimal("0.01")

_ROLE_BY_CONF: dict[str, SourceRole] = {
    CONF_GRID_IMPORT_ENTITY: SourceRole.GRID_IMPORT,
    CONF_GRID_EXPORT_ENTITY: SourceRole.GRID_EXPORT,
    CONF_GENERATION_ENTITY: SourceRole.GENERATION,
    CONF_BATTERY_CHARGE_ENTITY: SourceRole.BATTERY_CHARGE,
    CONF_BATTERY_DISCHARGE_ENTITY: SourceRole.BATTERY_DISCHARGE,
    CONF_HOUSE_CONSUMPTION_ENTITY: SourceRole.HOUSE_CONSUMPTION,
}
# The roles whose meters live on the battery and grid entries, not on the house's.
_BATTERY_CONF = frozenset({CONF_BATTERY_CHARGE_ENTITY, CONF_BATTERY_DISCHARGE_ENTITY})
_GRID_CONF = frozenset({CONF_GRID_IMPORT_ENTITY, CONF_GRID_EXPORT_ENTITY})

type HeaConfigEntry = ConfigEntry[HeaCoordinator]


class HeaCoordinator(DataUpdateCoordinator[Totals]):
    """Drives the accounting runtime from Home Assistant state changes."""

    def __init__(
        self,
        hass: HomeAssistant,
        entry: HeaConfigEntry,
        *,
        power_energy_entities: dict[str, str] | None = None,
    ) -> None:
        super().__init__(hass, _LOGGER, name=DOMAIN, config_entry=entry)
        self._entry = entry
        # Each grid source's import meter is priced on its own (ADR-0032): by an
        # entity, followed, which several registers may share, or by a fixed
        # number.
        self._grids = grid_meters_of(entry)
        self._metered_by_price: dict[str, list[str]] = {}
        for grid in self._grids.values():
            if grid.price_entity is not None:
                self._metered_by_price.setdefault(grid.price_entity, []).append(
                    grid.imported
                )
        # Every meter under each role: generation can have several (HEA-219), and
        # the battery and grid roles hold every battery's and every grid
        # source's, from their own entries (ADR-0031, ADR-0032).
        self._batteries = batteries_of(entry)
        house_sources = {
            role: meters
            for conf, role in _ROLE_BY_CONF.items()
            if (meters := _meters_for(entry, conf))
        }
        house_meters = {
            entity for meters in house_sources.values() for entity in meters
        }
        devices = {
            subentry_id: subentry.data[CONF_ENERGY_ENTITY]
            for subentry_id, subentry in entry.subentries.items()
            if subentry.subentry_type == SUBENTRY_TYPE_DEVICE
            and CONF_ENERGY_ENTITY in subentry.data
        }
        # Power-only devices reach the same pipeline through the energy sensor of
        # an auto-created native Integral helper (ADR-0004 / HEA-34).
        devices.update(power_energy_entities or {})
        self._energy_entities = {*house_meters, *devices.values()}
        # Reverse maps label each observed meter for the diagnostics download.
        self._role_of_entity = {
            entity: role for role, meters in house_sources.items() for entity in meters
        }
        self._device_of_entity = {entity: sub for sub, entity in devices.items()}
        self._house_sources = house_sources
        # Repairs health monitoring (HEA-24). Critical inputs (price + house-level
        # sources) raise a Repair when unavailable past the grace period; any
        # configured entity does when it leaves Home Assistant entirely. The
        # auto-created helper outputs of power-only devices are excluded - their
        # health is the helper's concern (surfaced via the helper-recreated Repair).
        helper_outputs = set((power_energy_entities or {}).values())
        self._critical_entities = {*house_meters, *self._metered_by_price}
        self._monitored_entities = self._critical_entities | (
            set(self._device_of_entity) - helper_outputs
        )
        self._unhealthy_since: dict[str, datetime] = {}
        self._input_issues: dict[str, str] = {}
        # HEA-69. Device sources are watched for one thing device unavailability
        # deliberately does not cover: never having reported at all. Helper
        # outputs are included - a power-only device whose power sensor is dead
        # yields a helper that never reports, and the user's loss is identical.
        self._device_sources = set(self._device_of_entity)
        self._reporting_seen: set[str] = set()
        self._silent_since: dict[str, datetime] = {}
        # ADR-0024. When each device's reading last arrived, which have said
        # nothing since when, and so which devices' Last Reading sensor is
        # withdrawn rather than published.
        self._stale_since: dict[str, datetime] = {}
        self._stale_devices: frozenset[str] = frozenset()
        self._last_reading: dict[str, datetime] = {}
        self._history_probed: set[str] = set()
        self._unreconciled_raised = False
        self._implausible_sources: set[str] = set()
        # Which of those this run has written, details and all. One standing from
        # an earlier run, or an earlier version, is written once more so it
        # carries what the current message needs (HEA-226).
        self._implausible_written: set[str] = set()
        # Inputs whose counter leapt, so the Repair is raised once and cleared once.
        self._refused_steps: frozenset[str] = frozenset()
        # Inputs the engine cannot count because of their unit, and when each
        # first went unit-less, so a reconnection is not mistaken for a fault.
        self._unsupported_units: set[str] = set()
        self._missing_units: set[str] = set()
        self._unitless_since: dict[str, datetime] = {}
        # Inputs whose counter changed the size of unit it reports in.
        self._rescaled_sources: set[str] = set()
        # The `unique_id` of every figure the sensor platform asked to be enabled,
        # which it tells us once it has offered them all. Empty until then, so a
        # health pass that runs first finds nothing to complain about rather than
        # mistaking an unbuilt platform for a suppressed one (HEA-190).
        self._should_reach_the_household: frozenset[str] = frozenset()
        self._devices = devices
        # HEA-178. What each battery actually holds, so the stored-cost ledger can
        # be written down to it, and what each level read, for the diagnostics
        # (HEA-212). Optional, and only useful as a pair: a percentage says
        # nothing in kWh without the capacity to scale it by.
        self._level_logs = {battery: LevelLog() for battery in self._batteries}
        # The capacity each level was last read against, and where it came from,
        # for the diagnostics (HEA-244). The engine keeps the figure itself.
        self._capacities: dict[str, Capacity] = {}
        # HEA-233. An entry holding no answer is on the one true of most
        # batteries.
        self._charge_source = ChargeSource(
            entry.data.get(CONF_BATTERY_CHARGING, ChargeSource.SPARE_SOLAR)
        )
        self._accountant = self._new_accountant()
        self._store = AccountantStore(self.hass, entry.entry_id)
        self._restored: Totals | None = None
        self._carried_a_snapshot = False
        self._snapshot_status = SnapshotStatus.ABSENT
        self._snapshot_age: timedelta | None = None
        # Followed separately from the meters, because the Energy Dashboard can
        # repoint it while we are running and the meter tracker is a fixed list.
        self._export_price_entity: str | None = None
        self._unfollow_export_price: CALLBACK_TYPE | None = None
        # The Energy Dashboard's nesting as last read, for the diagnostics
        # (HEA-271). None until it has been read at all.
        self._nesting: Nesting | None = None

    async def _async_follow_energy_prefs(self) -> None:
        """Take the hierarchy and the export price from the Energy Dashboard.

        A household describes their wiring once, where Home Assistant already
        asks for it: a device-consumption entry naming the device whose total
        already contains it. Holding a second copy here would be a maintenance
        burden with no case behind it - there is no hierarchy somebody would
        want only in this integration.

        The export price is read for the same reason (ADR-0026). A household who
        exports has already declared what they are paid, and a second copy would
        diverge the first time one was edited and not the other, with nothing on
        any screen to say which was in force. That is why the import price - a
        precondition this cannot run without - is asked for and copied, while
        these two are read where they live.

        The house inputs are not followed, but a change to them there is asked
        about from here, on the same reads (ADR-0030). At startup that question
        waits until Home Assistant has started: the comparison reads each grid
        meter's unit, and a meter that has not published yet - a template sensor
        with no registry entry - would read as gone, so an answer the household
        gave was asked again after every restart (HEA-252, discussion 51).

        Subscribed rather than read once, so re-nesting in the Energy Dashboard
        reaches the engine without a restart. `async_listen_updates` has **no
        unsubscribe**, so the callback cannot be handed to `async_on_unload` and
        guards on the entry's state instead.

        Failure is swallowed for the same reason the config flow's prefill
        swallows it: a household with no Energy Dashboard configured is
        ordinary, and nesting is an improvement on the figures rather than a
        precondition for them.
        """
        try:
            manager = await async_get_manager(self.hass)
        except Exception:  # noqa: BLE001 - both are optional; never block setup
            return
        prefs = legacy_prefs(manager.data)
        self._apply_nesting(prefs)
        self._apply_export_price(prefs)
        self._entry.async_on_unload(
            async_at_started(self.hass, self._async_check_once_started)
        )
        manager.async_listen_updates(self._async_energy_prefs_changed)

    async def _async_check_once_started(self, _hass: HomeAssistant) -> None:
        """Ask about the Energy Dashboard's house, now every meter has reported."""
        try:
            manager = await async_get_manager(self.hass)
        except Exception:  # noqa: BLE001 - as above; never block anything
            return
        await async_check_energy_dashboard(
            self.hass, self._entry, legacy_prefs(manager.data)
        )

    async def _async_energy_prefs_changed(self) -> None:
        """Re-read both after the household edited the Energy Dashboard."""
        if self._entry.state is not ConfigEntryState.LOADED:
            # The listener outlives the entry, so a reloaded or removed
            # household would otherwise be accounted by a dead coordinator.
            return
        try:
            manager = await async_get_manager(self.hass)
        except Exception:  # noqa: BLE001 - as above; a failed re-read changes nothing
            return
        prefs = legacy_prefs(manager.data)
        self._apply_nesting(prefs)
        self._apply_export_price(prefs)
        await async_check_energy_dashboard(self.hass, self._entry, prefs)

    def _apply_nesting(self, prefs: Any) -> None:  # noqa: ANN401 - untyped HA prefs
        """Hand the engine the nesting, and name any it could not take (HEA-271).

        A Repair stands for each device the Energy Dashboard nests by a sensor
        other than the one we read. Cleared against the registry rather than
        against what this run raised, so one left by an earlier run, or by a
        device since removed, is withdrawn too (HEA-146).
        """
        self._nesting = nesting_of(
            prefs, self._device_of_entity, self._owner_by_ha_device().get
        )
        self._accountant.set_nesting(self._nesting.applied)
        misread = self._nesting.misread
        standing = issues.async_raised_subjects(self.hass, issues.ISSUE_NESTING_MISREAD)
        for subentry_id in standing - misread.keys():
            issues.async_clear(self.hass, issues.nesting_misread_issue_id(subentry_id))
        for subentry_id, named in misread.items():
            issues.async_raise(
                self.hass,
                issues.nesting_misread_issue_id(subentry_id),
                issues.ISSUE_NESTING_MISREAD,
                {
                    "name": self._device_name(subentry_id),
                    "named": named,
                    "read": self._devices[subentry_id],
                },
            )

    def _owner_by_ha_device(self) -> dict[str, str]:
        """Each entity on a Home Assistant device we track exactly one device of.

        Matched from the sensor the household chose, power or energy, so a device
        tracked by its power is found by its own energy sensor too. A Home
        Assistant device carrying two of ours is left out: which one the Energy
        Dashboard meant is a guess.
        """
        registry = er.async_get(self.hass)
        tracked: dict[str, set[str]] = {}
        for subentry_id, subentry in self._entry.subentries.items():
            if subentry_id not in self._devices:
                continue
            source = subentry.data.get(CONF_ENERGY_ENTITY) or subentry.data.get(
                CONF_POWER_ENTITY
            )
            entity = registry.async_get(source) if source else None
            if entity is not None and entity.device_id is not None:
                tracked.setdefault(entity.device_id, set()).add(subentry_id)
        return {
            entity.entity_id: next(iter(owners))
            for device_id, owners in tracked.items()
            if len(owners) == 1
            for entity in er.async_entries_for_device(registry, device_id)
        }

    def _apply_export_price(self, prefs: Any) -> None:  # noqa: ANN401 - untyped HA prefs
        """Point the engine at what exporting earns, however it is declared.

        A flat number is recorded outright. An entity is followed, because a
        household on a dynamic tariff has a rate that moves and the figure is
        accumulated against the rate in force at the time rather than an average
        (ADR-0026).

        Re-subscribed rather than registered once: the entity can change under
        us when the household edits the Energy Dashboard, and the tracker set up
        at startup names a fixed list. Doing nothing where it has not changed
        keeps an edit elsewhere in the preferences from dropping a reading.
        """
        entity, number = export_price_of(self.hass, prefs)
        if number is not None:
            self._accountant.record_export_price(dt_util.utcnow(), number)
        if entity == self._export_price_entity:
            return
        if self._unfollow_export_price is not None:
            self._unfollow_export_price()
            self._unfollow_export_price = None
        self._export_price_entity = entity
        if entity is None:
            return
        self._feed_export_price(self.hass.states.get(entity))
        self._unfollow_export_price = async_track_state_change_event(
            self.hass, [entity], self._handle_export_price_change
        )

    @callback
    def _handle_export_price_change(self, event: Event[EventStateChangedData]) -> None:
        self._feed_export_price(event.data["new_state"])

    def _feed_export_price(self, state: State | None) -> None:
        """Record a rate, and say nothing where there is none to record.

        An unavailable export price is not a fault to report. It leaves the
        figure accumulating at the last rate known, which is the same treatment
        every other price gets and better than claiming the energy was free.
        """
        if state is None or state.state in _UNAVAILABLE:
            return
        price = _to_decimal(state.state)
        if price is not None:
            self._accountant.record_export_price(state.last_updated, price)

    @property
    def nesting(self) -> Mapping[str, str]:
        """Which device sits inside which, as subentry ids, child to parent.

        Asked of the engine rather than kept here. The hierarchy belongs to the
        Energy Dashboard, is read from it live, and is held in exactly one place
        in this process - so the figures and the cards cannot come to disagree
        about it, whatever order anything is set up in (HEA-153).

        Empty on every household that has declared nothing, which is all of them
        so far.
        """
        return self._accountant.nesting

    def _new_accountant(self) -> Accountant:
        return Accountant(
            house_sources=self._house_sources,
            device_energy_entities=self._devices,
            charge_source=self._charge_source,
            batteries={
                battery_id: BatteryMeters(
                    charge=tuple(filter(None, [battery.charge])),
                    discharge=tuple(filter(None, [battery.discharge])),
                )
                for battery_id, battery in self._batteries.items()
            },
        )

    @property
    def restored(self) -> Totals | None:
        """Totals carried in from the snapshot, or ``None`` on a cold start.

        The sensors read this to work out how much of their restored state the
        engine is already holding, so the two do not both count it.
        """
        return self._restored

    async def _async_restore_accounting(self) -> None:
        """Carry the previous run's accounting in, if there is any to trust.

        The store checks that a snapshot is present, stamped and recent; only
        the engine can say whether it is *shaped* right. A snapshot written by a
        build that keyed the state differently would raise here, so the engine
        gets a fresh accountant and the household loses one restart's accounting
        rather than the integration failing to start.
        """
        loaded = await self._store.async_load(now=dt_util.utcnow())
        self._snapshot_status = loaded.status
        self._snapshot_age = loaded.age
        if loaded.state is None:
            return
        try:
            self._accountant.restore(loaded.state)
        except KeyError, TypeError, ValueError, InvalidOperation:
            _LOGGER.warning(
                "Ignoring an accounting snapshot this version cannot read; "
                "accounting resumes from the sensors' restored totals"
            )
            self._accountant = self._new_accountant()
            self._snapshot_status = SnapshotStatus.INCOMPATIBLE
            return
        self._carried_a_snapshot = True

    async def async_start(self) -> None:
        """Restore, baseline current states, subscribe, and start the timer."""
        await self._async_restore_accounting()
        await self._async_follow_energy_prefs()
        self._adopt_standing_accusations()
        for entity_id in self._energy_entities:
            self._feed_energy(entity_id, self.hass.states.get(entity_id))
        for entity_id in self._metered_by_price:
            self._feed_price(entity_id, self.hass.states.get(entity_id))
        self._record_fixed_prices()
        # *After* the readings above, not before them (HEA-183). Each one carries
        # its meter's own timestamp, so a counter that moved since the snapshot
        # was written books that movement here, into intervals that have already
        # closed - and it settles on the next finalisation.
        #
        # This is what the sensors measure their restored state against, to take
        # the baseline that sits under the engine's running figure. Read before
        # those readings land, it describes an engine that has not yet counted
        # them while the restored state already holds them, so the gap between
        # the snapshot and now is published twice. Read after, the two agree
        # however old the snapshot is.
        #
        # Settled first, because those readings land in intervals that closed
        # while nothing was running, and an unsettled interval is not in
        # ``totals()`` yet. Without this the figure below still describes the
        # snapshot, the sensors take their baseline against it, and the gap
        # arrives again when the first tick settles it.
        #
        # Still ``None`` where no snapshot was carried, which is a different
        # statement from "carried, and it was zero": a cold start has nothing to
        # measure against, and a sensor reads that as having no history rather
        # than as a history of nothing.
        if self._carried_a_snapshot:
            self._accountant.finalize(dt_util.utcnow())
            self._restored = self._accountant.totals()

        self._entry.async_on_unload(
            async_track_state_change_event(
                self.hass,
                [*self._energy_entities, *self._metered_by_price],
                self._handle_state_change,
            )
        )
        # Polled integrations (aircon ~1/min, Tuya cloud) re-report an unchanged
        # counter between its rare steps. Tracking those reports advances each
        # source's last-seen time, so when the counter finally moves the delta spans
        # only the poll interval rather than the whole quiet stretch - keeping late
        # portions few and shallow (HEA-48 / ADR-0006). Price is not tracked here:
        # its unchanged re-reports carry no new information.
        self._entry.async_on_unload(
            async_track_state_report_event(
                self.hass, list(self._energy_entities), self._handle_state_report
            )
        )
        self._entry.async_on_unload(
            async_track_time_interval(self.hass, self._handle_tick, _FINALIZE_INTERVAL)
        )
        # Before the first publication rather than at the first tick, so a restart
        # does not report every device's last reading as unknown for a minute.
        self._refresh_source_health(dt_util.utcnow())
        self.async_set_updated_data(self._accountant.totals())

    @callback
    def _handle_state_change(self, event: Event[EventStateChangedData]) -> None:
        entity_id = event.data["entity_id"]
        state = event.data["new_state"]
        # Both at once where a meter also prices: nothing forbids it, and the
        # tracker delivers the change only once.
        if entity_id in self._metered_by_price:
            self._feed_price(entity_id, state)
        if entity_id in self._energy_entities:
            self._feed_energy(entity_id, state)

    @callback
    def _handle_state_report(self, event: Event[EventStateReportedData]) -> None:
        self._feed_energy(event.data["entity_id"], event.data["new_state"])

    @callback
    def async_flush(self) -> None:
        """Seal in-flight accounting and publish once, before the entry unloads.

        A reload - restart, or any options/config change - otherwise discards up to
        ~20 min of unfinalised buckets. Finalising them here and publishing while
        the sensors still exist lets each RestoreSensor bank the totals into its
        restore baseline on removal, so nothing is lost across the reload (HEA-53).
        """
        self._accountant.flush(dt_util.utcnow())
        self.async_set_updated_data(self._accountant.totals())

    @callback
    def async_reset_totals(self) -> None:
        """Rebases this household's accumulated totals to zero (HEA-57).

        Both halves are needed. Clearing only the engine's running totals leaves
        every sensor reading the restore baseline it adds on top; clearing only
        the baselines leaves the current run to be re-added on the next publish.
        The signal goes out before the publish so the sensors are already rebased
        when they recompute.
        """
        self._accountant.reset_totals()
        async_dispatcher_send(
            self.hass, SIGNAL_RESET_TOTALS.format(entry_id=self._entry.entry_id)
        )
        self.async_set_updated_data(self._accountant.totals())

    @callback
    def _handle_tick(self, now: datetime) -> None:
        self._accountant.finalize(now)
        self._check_input_health(now)
        self._check_sources_ever_reported(now)
        self._check_remainder_health()
        self._check_source_plausibility()
        self._check_refused_steps()
        self._check_rescaled_sources()
        self._check_source_units(now)
        self._check_the_figures_reach_the_household()
        self._check_every_device_has_figures()
        self._reconcile_battery(now)
        self._refresh_source_health(now)
        self.async_set_updated_data(self._accountant.totals())
        self._store.async_schedule_save(
            self._accountant.snapshot, now_func=dt_util.utcnow
        )

    def _check_sources_ever_reported(self, now: datetime) -> None:
        """Name, in Repairs, a device source that has never produced a reading.

        A device configured against a source that never reports accumulates
        nothing and shows zero indefinitely, which reads as a quiet appliance
        rather than a misconfiguration (HEA-69).

        Silence alone is not evidence: a seasonal device is legitimately off for
        months, and HEA-24 settled that device unavailability must never raise a
        Repair. Only a source that has *never* reported qualifies, and for one
        already configured before this run began, the recorder settles it.
        """
        for entity in self._device_sources:
            if self._is_reporting(entity):
                self._mark_source_reporting(entity)
            elif self._is_silent_past_grace(entity, now):
                self._probe_source_history(entity)

    def _is_reporting(self, entity: str) -> bool:
        return (state := self.hass.states.get(entity)) is not None and (
            state.state not in _UNAVAILABLE
        )

    def _mark_source_reporting(self, entity: str) -> None:
        """Record the first reading seen this run, and retract any accusation.

        Clearing runs on that first reading rather than only when this run raised
        the issue, so a Repair left standing by a previous run is retracted too.
        """
        if entity in self._reporting_seen:
            return
        self._reporting_seen.add(entity)
        self._silent_since.pop(entity, None)
        issues.async_clear(self.hass, issues.source_never_reported_issue_id(entity))

    def _is_silent_past_grace(self, entity: str, now: datetime) -> bool:
        """Whether a never-yet-seen source has been silent long enough to ask."""
        if entity in self._reporting_seen:
            return False
        # Timed from the first tick of this run, not from the state's own
        # timestamps: a source that has never reported has nothing to measure
        # from, and restarting the clock each run only ever delays the question.
        since = self._silent_since.setdefault(entity, now)
        return now - since >= _UNAVAILABLE_GRACE

    def _probe_source_history(self, entity: str) -> None:
        """Ask the recorder, once per source, whether it ever worked."""
        if entity in self._history_probed:
            return
        self._history_probed.add(entity)
        self._entry.async_create_background_task(
            self.hass,
            self._async_judge_silent_source(entity),
            f"{DOMAIN}_history_{entity}",
        )

    async def _async_judge_silent_source(self, entity: str) -> None:
        """Raise the Repair only for a source with no history to speak for it.

        An unanswerable question - no recorder - is not evidence, so it is
        treated the same as history found: say nothing. Wrongly accusing a
        working sensor costs more than staying quiet about a broken one.
        """
        if await async_has_ever_reported(self.hass, entity) is not False:
            return
        issues.async_raise(
            self.hass,
            issues.source_never_reported_issue_id(entity),
            issues.ISSUE_SOURCE_NEVER_REPORTED,
            {
                "entity_id": entity,
                "name": self._device_name(self._device_of_entity[entity]),
            },
        )

    def _adopt_standing_accusations(self) -> None:
        """Take over the Repairs a previous run raised and has not withdrawn.

        Both checks below retract by comparing what they found against what they
        raised, and both would otherwise start each run believing they had raised
        nothing - leaving a household who deleted the device or repointed the
        sensor with a permanent accusation about neither (HEA-146).
        """
        self._implausible_sources = issues.async_raised_subjects(
            self.hass, issues.ISSUE_IMPLAUSIBLE_SOURCE
        )
        self._refused_steps = frozenset(
            issues.async_raised_subjects(self.hass, issues.ISSUE_IMPLAUSIBLE_STEP)
        )

    def _check_source_plausibility(self) -> None:
        """Name, in Repairs, any device whose source is claiming the impossible.

        The engine has already stopped booking that energy (HEA-60); this is the
        half that tells the user, because a device silently frozen at a stale
        figure is exactly the kind of quiet wrongness the product exists to avoid.
        Raised per device so the message can name the one to go and look at.

        A device that is no longer configured is passed over. Deleting one from
        its device page removes the subentry and reloads the entry asynchronously,
        so this can run against a device that has already gone - and the only
        name left to call it by is its subentry id, which means nothing to the
        household and names nothing they can open (HEA-146).
        """
        devices_by_name = {
            self._device_name(device): device
            for device in self._accountant.implausible_devices()
            if device in self._entry.subentries
        }
        implausible = set(devices_by_name)
        # Written once per run, not once per accusation: a Repair standing from
        # before a restart is still accused, but carries the details of the
        # version that raised it, and the message names figures it may not hold.
        # Once written it is left alone, so its figures do not move under a
        # household reading them.
        for name in implausible - self._implausible_written:
            issues.async_raise(
                self.hass,
                issues.implausible_source_issue_id(name),
                issues.ISSUE_IMPLAUSIBLE_SOURCE,
                self._implausible_details(name, devices_by_name[name]),
                learn_more_url=_IMPLAUSIBLE_HELP_URL,
            )
        for name in self._implausible_sources - implausible:
            issues.async_clear(self.hass, issues.implausible_source_issue_id(name))
        self._implausible_sources = implausible
        # Everything still accused has now been written in this run; a device
        # cleared and accused again is written afresh.
        self._implausible_written = set(implausible)

    def _implausible_details(self, name: str, device: str) -> dict[str, str]:
        """The Repair's evidence: the sensor, and the two figures it was judged on.

        Given in the notification itself so a household can check them against
        the sensor's own history without opening anything else, and so a report
        quoting the notification carries what is needed to look into it.
        """
        claimed, house = self._accountant.plausibility_evidence(device)
        return {
            "name": name,
            "entity": self._devices.get(device, ""),
            "claimed": str(claimed.quantize(_KWH_SHOWN)),
            "house": str(house.quantize(_KWH_SHOWN)),
        }

    def _check_refused_steps(self) -> None:
        """Name, in Repairs, any input whose counter leapt and was refused.

        The engine has already declined to book it (HEA-137); this is the half
        that says so. A household who replaced a sensor sees why their figures
        did not move, and one whose site genuinely draws past the limit learns
        that it does - which is the only way that case ever reaches us.
        """
        refused = self._accountant.refused_steps()
        for entity in refused - self._refused_steps:
            issues.async_raise(
                self.hass,
                issues.implausible_step_issue_id(entity),
                issues.ISSUE_IMPLAUSIBLE_STEP,
                {"entity_id": entity},
            )
        for entity in self._refused_steps - refused:
            issues.async_clear(self.hass, issues.implausible_step_issue_id(entity))
        self._refused_steps = refused

    def _check_rescaled_sources(self) -> None:
        """Name an input whose counter changed the scale it reports in (HEA-159).

        The engine has refused the step, so the figures are safe; this says what
        happened, because the Repair beside it - "reporting more energy than the
        whole house" - is true and sends the household to look at the wrong
        thing. What they need to know is that a firmware update changed the size
        of the unit their counter reports in.

        It says the factor and **not** which way to correct it. The direction is
        not the answer: the reference instance's plugs were multiplied by ten on
        one day and divided by ten four days later, and the second change was the
        vendor putting it *right*. Identical evidence, opposite conclusions - so
        the household, who can see the appliance and its rating, decides.
        """
        rescaled = self._accountant.rescaled_sources()
        for entity, change in rescaled.items():
            if entity in self._rescaled_sources:
                continue
            issues.async_raise(
                self.hass,
                issues.rescaled_source_issue_id(entity),
                issues.ISSUE_RESCALED_SOURCE,
                {
                    "entity_id": entity,
                    # Whole, because every factor worth naming is a power of
                    # ten. Trimming trailing zeros instead turns "10" into "1".
                    "factor": f"{change.factor:.0f}",
                },
                learn_more_url=_SCALE_HELP_URL,
            )
        for entity in self._rescaled_sources - set(rescaled):
            issues.async_clear(self.hass, issues.rescaled_source_issue_id(entity))
        self._rescaled_sources = set(rescaled)

    @callback
    def set_figures_that_should_reach_the_household(self, unique_ids: set[str]) -> None:
        """Record which figures the sensor platform asked to be enabled.

        Passed in rather than worked out here. The decision about which concepts a
        household's configuration can carry lives in the sensor platform, which
        this module cannot import without a cycle - and recomputing it would be a
        second copy of that rule, free to drift from the one that acted.
        """
        self._should_reach_the_household = frozenset(unique_ids)

    def _check_the_figures_reach_the_household(self) -> None:
        """Name, in Repairs, a figure Home Assistant registered disabled (HEA-190).

        Home Assistant lets a household switch off "Enable newly added entities"
        per integration. With it off, everything created afterwards arrives
        disabled, so a device added later publishes nothing - which is what was
        reported on GitHub 32, by a household who had not knowingly set it and so
        had no way to reason their way to it.

        **Keyed off the entities, not off that preference.** Home Assistant reads
        it once, in `async_get_or_create`, so turning it back on leaves everything
        already created disabled. A check on the preference would clear the moment
        it was flipped, while the figures were still missing - taking the only
        signal away at the point it was most needed.

        **Only figures we asked to be enabled count.** A preference-disabled
        entity carries `RegistryEntryDisabler.INTEGRATION`, and so does one
        HEA-175 quietened on purpose, so the disabler cannot tell them apart: a
        grid-only household has sixteen of the latter and nothing wrong with them.
        What separates the two is what we requested, which only the platform
        knows. One switched off by the household is `USER` and is their business.
        """
        silenced = [
            entity
            for entity in er.async_entries_for_config_entry(
                er.async_get(self.hass), self._entry.entry_id
            )
            if entity.disabled_by is er.RegistryEntryDisabler.INTEGRATION
            and entity.unique_id in self._should_reach_the_household
        ]
        issue_id = issues.new_entities_disabled_issue_id(self._entry.entry_id)
        if not silenced:
            issues.async_clear(self.hass, issue_id)
            return
        issues.async_raise(
            self.hass,
            issue_id,
            issues.ISSUE_NEW_ENTITIES_DISABLED,
            {"count": str(len(silenced))},
        )

    def _check_every_device_has_figures(self) -> None:
        """Name, in Repairs, a configured device carrying no figures at all (HEA-192).

        Not disabled figures - none. On the demo instance a batch of additions
        left seven devices of nine like this: the household had configured them,
        the dashboard showed fewer devices than they had added, their energy fell
        into the Untracked remainder, and every total stayed exactly right. So
        nothing else here could notice, and nothing did.

        **Only asked once the platform has reported.** A subentry exists before
        its entities do, so without that guard this would fire on every setup in
        the gap between the two. `_should_reach_the_household` is set at the end
        of the sensor platform's setup and is the signal that the gap has closed.

        Registered is enough. A figure the household switched off, or one Home
        Assistant disabled on arrival, is still a figure and has its own Repair
        next door; telling them twice in two voices about one cause is how a
        household learns to read neither (HEA-24).
        """
        if not self._should_reach_the_household:
            return
        ours = er.async_entries_for_config_entry(
            er.async_get(self.hass), self._entry.entry_id
        )
        carried = {entity.config_subentry_id for entity in ours}
        for subentry_id, subentry in self._entry.subentries.items():
            if subentry.subentry_type != SUBENTRY_TYPE_DEVICE:
                continue
            issue_id = issues.device_without_figures_issue_id(subentry_id)
            if subentry_id in carried:
                issues.async_clear(self.hass, issue_id)
                continue
            issues.async_raise(
                self.hass,
                issue_id,
                issues.ISSUE_DEVICE_WITHOUT_FIGURES,
                {"name": subentry.title},
            )

    def _check_source_units(self, now: datetime) -> None:
        """Name, in Repairs, an input whose unit stops it being counted (HEA-156).

        The engine has already refused those readings (HEA-149), which is safe
        and entirely silent: the device sits at zero for ever, its energy falls
        into the Untracked remainder, and the household's figures are short by
        it with nothing anywhere saying why. This is the half that says so.

        Two situations, told apart because their remedies and their timing
        differ:

        * **A stated unit the engine cannot convert** - megawatt hours, joules.
          Knowable the moment it is reported and it will never improve on its
          own, so waiting would be an hour of silence for nothing.
        * **No unit at all.** Every source looks like this while its integration
          reconnects, which is precisely the case HEA-149 exists to tolerate, so
          it gets the same grace an unavailable input gets. A Repair that fires
          on every reconnection is one a household learns to dismiss (HEA-24).

        An *unavailable* sensor is passed over entirely. It carries no unit
        either, but silence is not a mislabelled unit, and device unavailability
        never raises a Repair at all (HEA-24).
        """
        unsupported: set[str] = set()
        missing: set[str] = set()
        for entity in self._energy_entities:
            fault = self._unit_fault(entity, now)
            if fault is issues.ISSUE_SOURCE_UNIT_UNSUPPORTED:
                unsupported.add(entity)
            elif fault is issues.ISSUE_SOURCE_UNIT_MISSING:
                missing.add(entity)
        self._reconcile_unit_issues(unsupported, missing)

    def _unit_fault(self, entity: str, now: datetime) -> str | None:
        """Which unit fault this input warrants now, or ``None`` for none.

        Also keeps the unit-less clock: it starts when a reading is first *seen*
        without one and is dropped the moment the sensor recovers, so a source
        that flaps in and out never accumulates its way to an accusation.
        """
        state = self.hass.states.get(entity)
        if state is None or state.state in _UNAVAILABLE:
            self._unitless_since.pop(entity, None)
            return None
        if _unit_of(state) is not EnergyUnit.UNKNOWN:
            self._unitless_since.pop(entity, None)
            return None
        if _stated_unit(state):
            self._unitless_since.pop(entity, None)
            return issues.ISSUE_SOURCE_UNIT_UNSUPPORTED
        since = self._unitless_since.setdefault(entity, now)
        if now - since < _UNAVAILABLE_GRACE:
            return None
        return issues.ISSUE_SOURCE_UNIT_MISSING

    def _reconcile_unit_issues(self, unsupported: set[str], missing: set[str]) -> None:
        """Raise what is newly true and withdraw what no longer is (HEA-146)."""
        for entity in unsupported - self._unsupported_units:
            state = self.hass.states.get(entity)
            issues.async_raise(
                self.hass,
                issues.source_unit_unsupported_issue_id(entity),
                issues.ISSUE_SOURCE_UNIT_UNSUPPORTED,
                {"entity_id": entity, "unit": _stated_unit(state) if state else ""},
            )
        for entity in self._unsupported_units - unsupported:
            issues.async_clear(
                self.hass, issues.source_unit_unsupported_issue_id(entity)
            )
        for entity in missing - self._missing_units:
            issues.async_raise(
                self.hass,
                issues.source_unit_missing_issue_id(entity),
                issues.ISSUE_SOURCE_UNIT_MISSING,
                {"entity_id": entity},
            )
        for entity in self._missing_units - missing:
            issues.async_clear(self.hass, issues.source_unit_missing_issue_id(entity))
        self._unsupported_units = unsupported
        self._missing_units = missing

    def _reconcile_battery(self, now: datetime) -> None:
        """Tell the engine what the battery holds, where the household has said.

        Silence leaves the ledger exactly as it is, and that is the important
        half: a missing, unavailable or unreadable level read as zero would empty
        the ledger and price every later discharge at nothing - the drift this
        corrects, with its sign reversed. A household who answered neither
        optional question is on the path they were on before it existed.
        """
        levels = self._battery_levels(now)
        if levels is not None:
            self._accountant.reconcile_battery(
                sum(levels.values(), Decimal(0)),
                now,
                levels=levels,
                capacities={
                    battery_id: capacity.kwh
                    for battery_id, capacity in self._capacities.items()
                },
            )

    def _battery_levels(self, now: datetime) -> dict[str, Decimal] | None:
        """What each battery holds, or ``None`` where the pool's contents are unknown.

        The pool holds the sum, weighted by each battery's capacity as Home
        Assistant weights them (ADR-0031). So every battery has to be able to
        say: one without a level and capacity, or whose level cannot be read
        just now, leaves the pool's contents unknown, and the ledger is left as
        it is rather than written down against part of a battery.
        """
        if not self._batteries or not all(
            battery.knows_its_contents for battery in self._batteries.values()
        ):
            return None
        read = {
            battery_id: self._battery_available(battery_id, battery, now)
            for battery_id, battery in self._batteries.items()
        }
        # An empty battery reads zero, which is a level like any other.
        levels = {
            battery_id: level for battery_id, level in read.items() if level is not None
        }
        return levels if len(levels) == len(read) else None

    def _battery_available(
        self, battery_id: str, battery: Battery, now: datetime
    ) -> Decimal | None:
        """How much energy one battery holds, or ``None`` where it cannot say.

        A percentage of the usable capacity `capacity_of` says is in force,
        because a percentage is the sensor almost every battery integration
        publishes. Anything outside 0-100 is
        refused rather than clamped: a reading that is not a percentage is not a
        percentage read badly, and guessing at it would write the ledger down on
        the strength of a misconfiguration.

        Every reading is logged with what was made of it, for the diagnostics
        (HEA-212).
        """
        log = self._level_logs[battery_id]
        capacity = capacity_of(
            self.hass, battery, self._accountant.battery_capacity(battery_id)
        )
        if battery.level is None or capacity is None:
            return None
        self._capacities[battery_id] = capacity
        state = self.hass.states.get(battery.level)
        if state is None or state.state in _UNAVAILABLE:
            read = None if state is None else state.state
            log.record(now, read, None, LevelReason.UNAVAILABLE)
            return None
        percent = _to_decimal(state.state)
        if percent is None or not (0 <= percent <= 100):  # noqa: PLR2004 - a percentage
            log.record(now, state.state, None, LevelReason.NOT_A_PERCENTAGE)
            return None
        available = capacity.kwh * percent / 100
        log.record(now, state.state, available, LevelReason.USED)
        return available

    def _refresh_source_health(self, now: datetime) -> None:
        """Take each device's last reading, and say whose has stopped (ADR-0024).

        Both halves of what the Last Reading sensor publishes: the moment itself,
        and whether it is old enough that the figures beside it have stopped
        moving. Recomputed on the same tick that publishes, so a household sees
        this change within one publication rather than on a clock of its own.

        Judged on the entity that feeds the engine, which for a power-only device
        is the auto-created Integral helper rather than the power sensor the
        household chose. That is the reading whose silence freezes the figures,
        and the helper propagates its own source's unavailability, so both kinds
        of device are covered by watching one entity each.
        """
        readings = self._accountant.last_reading_at()
        self._last_reading = {
            device: readings[entity]
            for device, entity in self._devices.items()
            if entity in readings
        }
        self._stale_devices = frozenset(
            device
            for device, entity in self._devices.items()
            if self._is_stale(entity, now)
        )

    def _is_stale(self, entity: str, now: datetime) -> bool:
        """Whether this reading has been gone long enough to withdraw."""
        since = self._silence_began(entity, now)
        return since is not None and now - since >= _SOURCE_STALE_GRACE

    def _silence_began(self, entity: str, now: datetime) -> datetime | None:
        """When this reading stopped saying anything, or ``None`` while it speaks.

        A state that is present dates its own onset, so a missed tick or a restart
        cannot start the clock again. One that is absent from Home Assistant has
        no timestamp to offer, so it is timed from the first tick that found it
        missing - which can only ever delay a withdrawal, never hasten one.
        """
        state = self.hass.states.get(entity)
        if state is None:
            return self._stale_since.setdefault(entity, now)
        self._stale_since.pop(entity, None)
        return state.last_changed if state.state in _UNAVAILABLE else None

    def _check_input_health(self, now: datetime) -> None:
        """Raise or clear the source/price Repairs from each input's health."""
        for entity in self._monitored_entities:
            self._reconcile_input_issue(entity, self._pending_issue(entity, now))

    def _pending_issue(self, entity: str, now: datetime) -> tuple[str, str] | None:
        """The (issue_id, translation_key) an input warrants now, or ``None``.

        ``None`` means healthy, or not yet past the grace period - either way no
        issue should stand.
        """
        state = self.hass.states.get(entity)
        if state is None:
            return self._removed_issue(entity, now)
        self._unhealthy_since.pop(entity, None)
        if state.state in _UNAVAILABLE and entity in self._critical_entities:
            return self._unavailable_issue(entity, state, now)
        return None

    def _removed_issue(self, entity: str, now: datetime) -> tuple[str, str] | None:
        # A removed entity has no state, so no onset timestamp - track from the
        # first tick that sees it gone and let the grace period ride out restarts.
        since = self._unhealthy_since.setdefault(entity, now)
        if now - since < _UNAVAILABLE_GRACE:
            return None
        return (issues.source_removed_issue_id(entity), issues.ISSUE_SOURCE_REMOVED)

    def _unavailable_issue(
        self, entity: str, state: State, now: datetime
    ) -> tuple[str, str] | None:
        # Measure the outage from when the state actually went unavailable, so a
        # missed tick or a restart cannot reset the clock.
        if now - state.last_changed < _UNAVAILABLE_GRACE:
            return None
        if entity in self._metered_by_price:
            return (
                issues.price_unavailable_issue_id(entity),
                issues.ISSUE_PRICE_UNAVAILABLE,
            )
        return (
            issues.source_unavailable_issue_id(entity),
            issues.ISSUE_SOURCE_UNAVAILABLE,
        )

    def _reconcile_input_issue(
        self, entity: str, pending: tuple[str, str] | None
    ) -> None:
        """Drive the issue registry to match the entity's pending issue, if any."""
        current = self._input_issues.get(entity)
        desired = pending[0] if pending is not None else None
        if desired == current:
            return
        if current is not None:
            issues.async_clear(self.hass, current)
        if pending is not None:
            issue_id, translation_key = pending
            issues.async_raise(
                self.hass, issue_id, translation_key, {"entity_id": entity}
            )
            self._input_issues[entity] = issue_id
        else:
            self._input_issues.pop(entity, None)

    def _check_remainder_health(self) -> None:
        """Raise or clear the Repair for totals that never reconcile (HEA-82).

        Judged on energy the house meters never accounted for, not on over-drawn
        buckets: since the carry landed those are ordinary coarse-counter timing,
        absorbed and repaid within the quiet span. What survives that is the
        household's own meters disagreeing, and it is the only thing that can now
        lift the published total above the meter.

        Both raising and clearing follow the same figure, so a household that
        fixes a double-counted sensor sees this go away on its own: the forgiven
        total stops growing while good energy keeps accumulating beneath it.
        """
        share = self._accountant.unreconciled_share()
        tracked = self._accountant.tracked_share()
        egregious = share >= unreconciled_limit(tracked)
        if egregious and not self._unreconciled_raised:
            issues.async_raise(
                self.hass,
                issues.ISSUE_UNRECONCILED_ENERGY,
                issues.ISSUE_UNRECONCILED_ENERGY,
                {"share": f"{share:.1%}", "tracked": f"{tracked:.1%}"},
            )
            self._unreconciled_raised = True
        elif not egregious and self._unreconciled_raised:
            issues.async_clear(self.hass, issues.ISSUE_UNRECONCILED_ENERGY)
            self._unreconciled_raised = False

    def _feed_energy(self, entity_id: str, state: State | None) -> None:
        if state is None:
            return
        value = None if state.state in _UNAVAILABLE else _to_decimal(state.state)
        # ``last_reported`` (every write), not ``last_updated`` (only on change), so
        # an unchanged re-report still advances the source's last-seen time and
        # shrinks the next delta's span (HEA-48). They coincide on a real change.
        self._accountant.observe(entity_id, state.last_reported, value, _unit_of(state))

    def _feed_price(self, entity_id: str, state: State | None) -> None:
        """Record a price entity's rate on every import meter it prices."""
        if state is None or state.state in _UNAVAILABLE:
            return
        price = _to_decimal(state.state)
        if price is None:
            return
        for meter in self._metered_by_price[entity_id]:
            self._accountant.record_price(state.last_updated, price, meter)

    def _record_fixed_prices(self) -> None:
        """Record each fixed price, which holds from before anything is counted.

        Stamped now, and applied to earlier intervals too, because the earliest
        rate a meter holds prices anything before it.
        """
        now = dt_util.utcnow()
        for grid in self._grids.values():
            if grid.fixed_price is not None:
                self._accountant.record_price(now, grid.fixed_price, grid.imported)

    def is_warming_up(self) -> bool:
        """Whether the engine is counting but has not yet closed an interval.

        True for roughly the first twenty minutes of a runtime's life. On its own
        that is not enough to tell a first install from a routine restart - the
        accountant is rebuilt from nothing every startup, so a household with
        months of history passes through this state too. The sensors pair it with
        their own restored baseline to tell the two apart (HEA-47).
        """
        return not self._accountant.has_finalised()

    @property
    def stale_devices(self) -> frozenset[str]:
        """The devices whose readings have stopped arriving, by subentry id.

        Read by each device's Last Reading sensor, which withdraws itself rather
        than keep offering a timestamp as though it were current (ADR-0024). The
        cost figures never consult this: what a device has cost so far stays true
        however long its meter has been quiet.
        """
        return self._stale_devices

    def last_reading_at(self, device_key: str) -> datetime | None:
        """When this device's source last produced a reading the engine counted.

        ``None`` where it never has - a device configured minutes ago, or one
        whose source has never reported at all (HEA-69).
        """
        return self._last_reading.get(device_key)

    @property
    def settled_until(self) -> datetime | None:
        """The instant up to which every published figure is complete (HEA-140).

        Read by the devices sensor and drawn on by the cards, so a household can
        tell a finished hour from one still filling rather than reading the
        difference as a disagreement with the Energy Dashboard.
        """
        return self._accountant.settled_until()

    def diagnostics(self) -> dict[str, Any]:
        """Assemble the diagnostics download (HEA-24) as JSON-safe primitives.

        Joins the entry configuration, the engine's per-source accumulator state
        and decision log, the battery's stored-cost ledger, the house energy
        still awaiting the counterpart that explains it, and the running totals -
        everything needed to explain any published figure without a live
        instance.
        """
        return {
            "entry": self._entry_diagnostics(),
            "config": self._config_diagnostics(),
            "sources": self._source_diagnostics(),
            "battery": self._accountant.battery_diagnostics(),
            # What each battery's level read, and what was made of it (HEA-212).
            "battery_level": [
                {
                    "battery": self._batteries[battery_id].name,
                    "readings": log.diagnostics(),
                }
                for battery_id, log in self._level_logs.items()
            ],
            "balance": self._accountant.balance_diagnostics(),
            "nesting": self._nesting_diagnostics(),
            "snapshot": self._snapshot_diagnostics(),
            "totals": self._totals_diagnostics(),
        }

    def _entry_diagnostics(self) -> dict[str, Any]:
        """The config entry's own settings, which decide whether any of it lands.

        Everything else in this download describes what the engine worked out.
        None of it reaches a household if Home Assistant has been told not to
        enable the entities carrying it, and that is a per-integration setting
        buried in a menu: with `pref_disable_new_entities` set, every entity
        created afterwards arrives disabled, so a device added later tracks
        nothing at all.

        Reported because a household hit exactly that and sent a full download
        with the report, which could not say so - the file knew what the engine
        knew and nothing about the entry it was running in (HEA-189, GitHub 32).

        Our own entry's settings rather than anything of the household's, so
        there is nothing here to redact.
        """
        # `.value` rather than `str()`: both are tuple-valued enums, so `str()`
        # prints the member name and a reader would have to know ours to match it
        # against Home Assistant's own wording.
        disabled_by = self._entry.disabled_by
        ours = er.async_entries_for_config_entry(
            er.async_get(self.hass), self._entry.entry_id
        )
        # The same question from the other side. The preference above explains
        # entities disabled *on arrival*; this covers ones switched off since,
        # and says plainly how much of what we publish a household is not seeing.
        #
        # Counted *by who disabled them*, because the two mean opposite things.
        # A grid-only household has sixteen of ours disabled by the integration
        # on purpose - the by-source and battery figures that could only ever
        # read zero (HEA-175) - and reporting that beside a household's own
        # choices as one number would make the normal case look alarming.
        off = Counter(
            entity.disabled_by.value
            for entity in ours
            if entity.disabled_by is not None
        )
        return {
            "state": self._entry.state.value,
            "source": self._entry.source,
            "disabled_by": None if disabled_by is None else disabled_by.value,
            "pref_disable_new_entities": self._entry.pref_disable_new_entities,
            "pref_disable_polling": self._entry.pref_disable_polling,
            "entities": {
                "total": len(ours),
                "disabled": sum(off.values()),
                "disabled_by": dict(sorted(off.items())),
            },
        }

    def _snapshot_diagnostics(self) -> dict[str, Any]:
        """Whether this run carried the previous one's accounting, and why not.

        A run that started cold prices battery discharge at zero until the
        stored-cost ledger refills, and holds no open buckets from before the
        restart. Both change what the figures say, so the download has to name
        the cause rather than leave them unaccountable.
        """
        return {
            "status": str(self._snapshot_status),
            "age_seconds": (
                None
                if self._snapshot_age is None
                else self._snapshot_age.total_seconds()
            ),
        }

    def _config_diagnostics(self) -> dict[str, Any]:
        data = self._entry.data
        options = self._entry.options
        # Lists (not entity-keyed dicts) so the diagnostics platform can redact
        # entity ids and device names as field values without key collisions.
        return {
            # Every grid source, with what prices its import (ADR-0032).
            "grid_meters": [
                {
                    "name": grid.name,
                    "import": grid.imported,
                    "price_entity": grid.price_entity,
                    "fixed_price": (
                        None if grid.fixed_price is None else str(grid.fixed_price)
                    ),
                    "export": grid.exported,
                }
                for grid in self._grids.values()
            ],
            # Which entity the export rate is being read from, or absent where
            # the household declares none. Read live from the Energy Dashboard
            # rather than configured here, so the download is the only place
            # that can say what is actually in force (ADR-0026).
            "export_price_entity": self._export_price_entity,
            # What those two entities last gave the engine, and since when - so a
            # download answers "did my new rate take?" without waiting for
            # generation to be used at it (HEA-210).
            "rates_in_force": self._accountant.rates_in_force(dt_util.utcnow()),
            # Every battery and what it holds, including the two settings its loss
            # is measured with. Said outright as none where they are not set: their
            # absence from the file was once read as "not set" when it was not
            # (HEA-212).
            "batteries": [
                {
                    "name": battery.name,
                    "charge": battery.charge,
                    "discharge": battery.discharge,
                    "level_entity": battery.level,
                    "capacity_kwh": (
                        None if battery.capacity is None else str(battery.capacity)
                    ),
                    "capacity_entity": battery.capacity_entity,
                    # What the level was last read against: the sensor's
                    # reading, the last one used while it was silent, or the
                    # typed figure (ADR-0035).
                    "capacity_in_force": (
                        None
                        if (capacity := self._capacities.get(battery_id)) is None
                        else {"kwh": str(capacity.kwh), "source": capacity.source.value}
                    ),
                }
                for battery_id, battery in self._batteries.items()
            ],
            # Named even where the household never chose, for the same reason.
            "battery_charging": self._charge_source.value,
            "currency": data.get(CONF_CURRENCY, DEFAULT_CURRENCY),
            "house_sources": [
                {"role": role.value, "entity": entity}
                for role, meters in self._house_sources.items()
                for entity in meters
            ],
            "opt_in_cycles": {
                flag: bool(options.get(flag))
                for flag in (
                    CONF_CYCLE_WEEKLY,
                    CONF_CYCLE_QUARTERLY,
                    CONF_CYCLE_YEARLY,
                )
            },
            "device_cost_bounds": bool(options.get(CONF_DEVICE_COST_BOUNDS)),
            "devices": [
                {"id": sub_id, "name": self._device_name(sub_id), "entity": entity}
                for entity, sub_id in self._device_of_entity.items()
            ],
        }

    def _nesting_diagnostics(self) -> dict[str, Any] | None:
        """The nesting in force, and every pair skipped with why (HEA-271).

        A skipped pair counts its device twice, once on its own and again inside
        its parent, so a household asking whether their nesting is honoured
        needs both lists. None where the Energy Dashboard could not be read.
        """
        if self._nesting is None:
            return None

        def name(sub_id: str | None) -> str | None:
            return self._device_name(sub_id) if sub_id is not None else None

        return {
            "applied": [
                {"device": name(child), "inside": name(parent)}
                for child, parent in self._nesting.applied.items()
            ],
            "skipped": [
                {
                    "entity": pair.entity,
                    "inside": pair.inside,
                    "reason": pair.reason.value,
                    "device": name(pair.device),
                    "parent": name(pair.parent),
                }
                for pair in self._nesting.skipped
            ],
        }

    def _source_diagnostics(self) -> list[dict[str, Any]]:
        result: list[dict[str, Any]] = []
        for entity, snap in self._accountant.source_diagnostics().items():
            role = self._role_of_entity.get(entity)
            sub_id = self._device_of_entity.get(entity)
            result.append(
                {
                    "entity_id": entity,
                    "role": role.value if role is not None else None,
                    "device_id": sub_id,
                    "device": self._device_name(sub_id) if sub_id is not None else None,
                    "unit": snap.unit.value,
                    "last_value": _stringify(snap.last_value),
                    "last_at": snap.last_at.isoformat() if snap.last_at else None,
                    "decisions": [
                        {
                            "at": decision.at.isoformat(),
                            "reason": decision.reason.value,
                            "kwh": _stringify(decision.kwh),
                        }
                        for decision in snap.recent_decisions
                    ],
                }
            )
        return result

    def _totals_diagnostics(self) -> dict[str, Any]:
        # ``data`` is always populated by ``async_start`` before ``runtime_data``
        # (and so this method) can be reached.
        totals = self.data
        return {
            "devices": {
                sub_id: _totals_to_dict(device)
                for sub_id, device in totals.devices.items()
            },
            "untracked": _totals_to_dict(totals.untracked),
            "whole_home": _totals_to_dict(totals.whole_home),
        }

    def _device_name(self, sub_id: str) -> str:
        subentry = self._entry.subentries.get(sub_id)
        return subentry.title if subentry is not None else sub_id


def _meters_for(entry: HeaConfigEntry, conf: str) -> tuple[str, ...]:
    """Every meter under one house input, from whichever entries hold it."""
    if conf in _BATTERY_CONF:
        return battery_meters(entry, conf)
    if conf in _GRID_CONF:
        return grid_meters(entry, conf)
    return house_entities(entry.data, conf)


def _to_decimal(raw: str) -> Decimal | None:
    try:
        return Decimal(raw)
    except InvalidOperation, ValueError:
        return None


def _stated_unit(state: State) -> str:
    """The unit the sensor claims, or the empty string if it claims none.

    Distinct from :func:`_unit_of`, which answers what the engine can *count*
    in. A sensor reporting megawatt hours and one reporting nothing at all are
    both uncountable, but only the first has said something - and a household
    can act on being told which unit was refused (HEA-156).
    """
    unit = state.attributes.get("unit_of_measurement")
    return unit.strip() if isinstance(unit, str) else ""


def _unit_of(state: State) -> EnergyUnit:
    """What this reading counts in, or ``UNKNOWN`` where the state cannot say.

    Read from every state rather than once at startup. A sensor that has not
    reconnected yet carries no unit at all, and a counter whose firmware changed
    carries a different one from the day before - a source told its unit once
    is wrong in both cases and has no way of finding out (GitHub #24, HEA-149).

    Anything that is not an energy unit reads as unknown, so a source reporting
    kilowatts is left uncounted rather than counted as though it were energy.
    """
    unit = state.attributes.get("unit_of_measurement")
    if not isinstance(unit, str):
        return EnergyUnit.UNKNOWN
    return energy_unit(unit)


def _stringify(value: Decimal | None) -> str | None:
    """Render a Decimal for diagnostics without losing precision to float."""
    return None if value is None else str(value)


def _totals_to_dict(totals: DeviceTotals) -> dict[str, str]:
    """A device's running figures as strings, safe to serialise verbatim."""
    return {
        "energy_kwh": str(totals.energy_kwh),
        "actual_cost": str(totals.actual_cost),
        "naive_cost": str(totals.naive_cost),
        "cost_savings": str(totals.cost_savings),
        "energy_from_grid": str(totals.energy_from_grid),
        "energy_from_generation": str(totals.energy_from_generation),
        "energy_from_battery": str(totals.energy_from_battery),
        "energy_from_battery_solar": str(totals.energy_from_battery_solar),
        # Always here, whether or not this household publishes them as sensors:
        # a figure that fails to sit inside its own bounds is the first thing to
        # look for when a cost is disputed (ADR-0016).
        "cost_floor": str(totals.cost_floor),
        "cost_ceiling": str(totals.cost_ceiling),
        # Here whether or not the household publishes it, for the same reason as
        # the bounds: a figure disputed as "my solar is not free" is answered by
        # this one, and a download that omitted it could not say so (ADR-0026).
        "forgone_export": str(totals.forgone_export),
    }
