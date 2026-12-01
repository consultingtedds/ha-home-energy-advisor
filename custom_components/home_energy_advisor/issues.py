"""Repairs issue registry for Home Energy Advisor (HEA-24).

The single home for the integration's issue keys and the thin wrappers that raise
and clear them, so every caller uses the same translation keys and severity - the
coordinator (runtime health of sources, the price entity, and the Untracked
remainder) and the helper-sync modules (a native helper the user deleted, which
HEA re-created). Almost every issue is informational (``is_fixable=False``): the
fix is an action in Home Assistant itself. Two are answered here
(``repairs.py``): a change in the Energy Dashboard, which only this integration
can take, and an impossible hour in a meter's statistics, which it offers to
correct (ADR-0045).
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from homeassistant.helpers import issue_registry as ir

from .const import DOMAIN

if TYPE_CHECKING:
    from datetime import datetime

    from homeassistant.core import HomeAssistant

# Translation keys - each has a matching block under ``issues`` in strings.json.
ISSUE_SOURCE_REMOVED = "source_removed"
ISSUE_SOURCE_UNAVAILABLE = "source_unavailable"
ISSUE_SOURCE_NEVER_REPORTED = "source_never_reported"
ISSUE_PRICE_UNAVAILABLE = "price_unavailable"
ISSUE_HELPER_RECREATED = "helper_recreated"
ISSUE_CYCLE_HELPER_RECREATED = "cycle_helper_recreated"
# Replaces the old negative-remainder issue, which fired on over-drawn buckets.
# Those are now carried and repaid rather than clamped (ADR-0015), so they are
# ordinary coarse-counter timing rather than a fault; what is worth telling a
# household about is a disagreement that never reconciles (HEA-82).
ISSUE_UNRECONCILED_ENERGY = "unreconciled_energy"
ISSUE_IMPLAUSIBLE_SOURCE = "implausible_source"
ISSUE_IMPLAUSIBLE_STEP = "implausible_step"
# Two ways an input's unit stops it being counted, kept apart because the
# remedies differ and so does the timing. A stated unit the engine cannot
# convert is knowable at once and will never improve on its own; a sensor that
# reports numbers without saying what they are may simply be reconnecting, so
# it is given the same grace an unavailable input gets (HEA-156).
ISSUE_SOURCE_UNIT_UNSUPPORTED = "source_unit_unsupported"
ISSUE_SOURCE_UNIT_MISSING = "source_unit_missing"
# A refused step whose size looks like the counter's scale moving rather than
# energy (HEA-159). Deliberately separate from the step Repair beside it: that
# one says a counter was replaced, this one says the same counter is now
# reporting in a different size of unit, and they send a household to different
# places.
ISSUE_RESCALED_SOURCE = "rescaled_source"
# Figures the integration asked to be enabled that Home Assistant registered
# disabled, which only its "Enable newly added entities" preference does. Keyed
# off the entities rather than off that preference, because Home Assistant reads
# it once at registration: turning it back on leaves everything already created
# disabled, so a check on the preference would clear while the figures are still
# missing (HEA-190).
ISSUE_NEW_ENTITIES_DISABLED = "new_entities_disabled"
# A device the household configured that carries no figures at all - not disabled
# ones, none. Its energy falls into the Untracked remainder, so every total stays
# right and nothing else notices; the household simply has a device that reports
# nothing for ever (HEA-192).
ISSUE_DEVICE_WITHOUT_FIGURES = "device_without_figures"
# The Energy Dashboard's house differs from the one entered here, which the
# household is asked about rather than having it applied (ADR-0030). Fixable: the
# answer is a choice this integration acts on.
ISSUE_ENERGY_DASHBOARD_CHANGED = "energy_dashboard_changed"
# The Energy Dashboard nests a tracked device by a sensor other than the one
# read here, so the nesting cannot be applied and the device is counted twice
# (HEA-271). Keyed per device: each is its own sensor to repoint.
ISSUE_NESTING_MISREAD = "nesting_misread"
# An hour of a grid, house, generation or battery meter's statistics that no
# home could use, found by the daily check (ADR-0045). Fixable: the household is
# offered a correction, which this integration makes once they confirm it.
ISSUE_IMPOSSIBLE_HOUR = "impossible_hour"
# The same for the Energy Dashboard's cost or compensation for an hour: a
# statistic of its own, with a Repair of its own, so the household chooses which
# to correct (ADR-0045).
ISSUE_IMPOSSIBLE_COST = "impossible_cost"
# The same for the compensation export earned, told as money earned (HEA-329).
ISSUE_IMPOSSIBLE_EARNING = "impossible_earning"
# The current plan has no daily charge yet, or has just taken over from a typed
# plan the household had marked as its own (ADR-0042). Fixable: the answer is its
# daily charge and cap, which this integration saves.
ISSUE_CURRENT_PLAN = "current_plan"
# A plan named in the current plan's periods was deleted, so the hours it
# covered cannot be priced (HEA-307). Fixable: the household chooses the plans
# it has been on again, or says it deleted the plan on purpose.
ISSUE_PERIOD_PLAN_GONE = "period_plan_gone"


def source_removed_issue_id(entity_id: str) -> str:
    """Stable issue id for a configured entity that has left the registry."""
    return f"{ISSUE_SOURCE_REMOVED}_{entity_id}"


def source_unavailable_issue_id(entity_id: str) -> str:
    """Stable issue id for a critical input unavailable past the grace period."""
    return f"{ISSUE_SOURCE_UNAVAILABLE}_{entity_id}"


def source_never_reported_issue_id(entity_id: str) -> str:
    """Stable issue id for a device source that has never produced a reading."""
    return f"{ISSUE_SOURCE_NEVER_REPORTED}_{entity_id}"


def price_unavailable_issue_id(entity_id: str) -> str:
    """Stable issue id for an import price unavailable past the grace period.

    Keyed by entity, since each grid source can have its own (ADR-0032).
    """
    return f"{ISSUE_PRICE_UNAVAILABLE}_{entity_id}"


def helper_recreated_issue_id(subentry_id: str) -> str:
    """Stable issue id for a device whose deleted Integral helper was re-created."""
    return f"{ISSUE_HELPER_RECREATED}_{subentry_id}"


def implausible_source_issue_id(name: str) -> str:
    """Stable issue id for a device whose source claims more than the house."""
    return f"{ISSUE_IMPLAUSIBLE_SOURCE}_{name}"


def implausible_step_issue_id(entity_id: str) -> str:
    """Stable issue id for an input whose counter leapt and was not counted."""
    return f"{ISSUE_IMPLAUSIBLE_STEP}_{entity_id}"


def source_unit_unsupported_issue_id(entity_id: str) -> str:
    """Stable issue id for an input counting in a unit the engine cannot use."""
    return f"{ISSUE_SOURCE_UNIT_UNSUPPORTED}_{entity_id}"


def source_unit_missing_issue_id(entity_id: str) -> str:
    """Stable issue id for an input that never says what it is counting in."""
    return f"{ISSUE_SOURCE_UNIT_MISSING}_{entity_id}"


def device_without_figures_issue_id(subentry_id: str) -> str:
    """Stable issue id for a configured device carrying no figures.

    Keyed per device, unlike the disabled-entities issue beside it: there the
    household has one setting to change however many figures it caught, and here
    each device is its own fault with its own name to go and look at.
    """
    return f"{ISSUE_DEVICE_WITHOUT_FIGURES}_{subentry_id}"


def new_entities_disabled_issue_id(entry_id: str) -> str:
    """Stable issue id for figures registered disabled against our will.

    Keyed by config entry rather than by entity: the household has one thing to
    go and do about it however many figures are affected, and a Repair per
    silenced entity would be two dozen notifications saying the same sentence.
    """
    return f"{ISSUE_NEW_ENTITIES_DISABLED}_{entry_id}"


def rescaled_source_issue_id(entity_id: str) -> str:
    """Stable issue id for an input whose counter changed the scale it reports in."""
    return f"{ISSUE_RESCALED_SOURCE}_{entity_id}"


def energy_dashboard_changed_issue_id(entry_id: str) -> str:
    """Stable issue id for an Energy Dashboard that differs from what is entered.

    One per entry, whatever differs: the household gives one answer for all of
    it.
    """
    return f"{ISSUE_ENERGY_DASHBOARD_CHANGED}_{entry_id}"


def impossible_issue_id(
    translation_key: str, statistic_id: str, start: datetime
) -> str:
    """Stable issue id for one impossible hour of one statistic (ADR-0045).

    One per statistic and hour, so each is answered, or ignored, on its own:
    a meter's hour and its Energy Dashboard cost are two.
    """
    return f"{translation_key}_{statistic_id}_{int(start.timestamp())}"


def nesting_misread_issue_id(subentry_id: str) -> str:
    """Stable issue id for a device the Energy Dashboard nests by another sensor."""
    return f"{ISSUE_NESTING_MISREAD}_{subentry_id}"


def async_raised_subjects(hass: HomeAssistant, translation_key: str) -> set[str]:
    """Every subject this integration is currently accusing under one issue key.

    The subject is whatever the id builders above append - a device name, an
    entity id. An issue outlives the run that raised it, so a check that retracts
    only what it raised itself can never withdraw one left standing by an earlier
    run: the accusation becomes permanent, and a household who has since deleted
    the device or repointed the sensor has no way to answer it (HEA-146).

    Reading the registry back at startup gives a check the same view of its own
    outstanding accusations that it had before the restart, so the ordinary
    clearing path can reach them.
    """
    prefix = f"{translation_key}_"
    return {
        issue_id.removeprefix(prefix)
        for domain, issue_id in ir.async_get(hass).issues
        if domain == DOMAIN and issue_id.startswith(prefix)
    }


def async_raise(
    hass: HomeAssistant,
    issue_id: str,
    translation_key: str,
    placeholders: dict[str, str] | None = None,
    learn_more_url: str | None = None,
) -> None:
    """Raise (or refresh) an informational Repairs issue. Idempotent per id.

    ``learn_more_url`` is for a fix too long to live in a notification. A Repair
    describing a several-line template sensor would be pasted without being
    read, and on a scale problem that means getting the direction wrong - so the
    detail belongs on a page where it can take its time (HEA-159).
    """
    ir.async_create_issue(
        hass,
        DOMAIN,
        issue_id,
        is_fixable=False,
        severity=ir.IssueSeverity.WARNING,
        translation_key=translation_key,
        translation_placeholders=placeholders,
        learn_more_url=learn_more_url,
    )


def async_ask(
    hass: HomeAssistant,
    issue_id: str,
    translation_key: str,
    placeholders: dict[str, str],
    fix_data: dict[str, str | int | float | None],
) -> None:
    """Raise (or refresh) a Repair the household answers here. Idempotent per id.

    ``fix_data`` is what ``repairs.py`` is handed to start the answer with.
    """
    ir.async_create_issue(
        hass,
        DOMAIN,
        issue_id,
        is_fixable=True,
        data=fix_data,
        severity=ir.IssueSeverity.WARNING,
        translation_key=translation_key,
        translation_placeholders=placeholders,
    )


def async_clear(hass: HomeAssistant, issue_id: str) -> None:
    """Delete a previously raised issue; a no-op if it is not present."""
    ir.async_delete_issue(hass, DOMAIN, issue_id)
