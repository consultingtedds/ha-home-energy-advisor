"""Finished months' savings, kept between payback's loads while they hold (HEA-353).

Payback works out what the installation saved a month at a time, back to the
first cost (ADR-0050), and a finished month's answer seldom changes. Each is
kept in memory until Home Assistant restarts, and given again only while
everything it was worked out from is as it was:

- the plans, the meters and the prices followed, as `MeasuredFrom` holds them;
- each meter's running total as the month opened and as it closed, so a reading
  corrected anywhere shows at the next load;
- the statistics this integration writes itself, which forget every month once
  they are written.

A change that leaves all of those as they were is not seen until a restart: a
price's recorded history rewritten by something else, a past holiday added to
the calendar, or energy moved from one hour to another of the same month.
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
from datetime import date, timedelta
from typing import TYPE_CHECKING

from homeassistant.components.recorder.const import DOMAIN as RECORDER_DOMAIN
from homeassistant.components.recorder.statistics import statistics_during_period
from homeassistant.core import callback
from homeassistant.helpers.recorder import get_instance
from homeassistant.util import dt as dt_util

from .const import DOMAIN

if TYPE_CHECKING:
    from collections.abc import Iterable, Mapping
    from decimal import Decimal

    from homeassistant.config_entries import ConfigEntry
    from homeassistant.core import HomeAssistant

    from .plan_comparison import MeasuredFrom

_KEPT = f"{DOMAIN}_finished_months"
_A_DAY = timedelta(days=1)
# As long as any month, so a month's first day is within it of its last.
_A_MONTH = timedelta(days=31)

# The first and last day of a month, or of the part of one payback counts.
type Month = tuple[date, date]
# Each meter's running total, where it had one.
type Totals = Mapping[str, float]


@dataclass(frozen=True)
class _Kept:
    saved: Decimal
    opened: Totals
    closed: Totals


class FinishedMonths:
    """One household's finished months, and what they were worked out from.

    `working` is held while payback is worked out, so a second load waits for
    the months the first is working out rather than working them out beside it.
    """

    def __init__(self) -> None:
        self.working = asyncio.Lock()
        self._measured: MeasuredFrom | None = None
        self._totals: Mapping[date, Totals] = {}
        self._months: dict[Month, _Kept] = {}

    def begin(self, measured: MeasuredFrom, totals: Mapping[date, Totals]) -> None:
        """Start a load: forget every month, if what they came from has changed."""
        if measured != self._measured:
            self._months.clear()
        self._measured = measured
        self._totals = totals

    def saved(self, month: Month) -> Decimal | None:
        """What a kept month saved, if its meters still read as they did."""
        kept = self._months.get(month)
        if kept is None or (kept.opened, kept.closed) != self._read(month):
            return None
        return kept.saved

    def keep(self, month: Month, saved: Decimal) -> None:
        """Keep what a month saved, unless it was forgotten while worked out."""
        if self._measured is not None:
            self._months[month] = _Kept(saved, *self._read(month))

    def forget(self) -> None:
        """Forget every month, and keep none a load under way works out."""
        self._months.clear()
        self._measured = None

    def _read(self, month: Month) -> tuple[Totals, Totals]:
        first, last = month
        return self._totals.get(first, {}), self._totals.get(last + _A_DAY, {})


@callback
def finished_months_of(hass: HomeAssistant, entry: ConfigEntry) -> FinishedMonths:
    """The household's finished months, which outlast a reload of its entry."""
    households: dict[str, FinishedMonths] = hass.data.setdefault(_KEPT, {})
    return households.setdefault(entry.entry_id, FinishedMonths())


@callback
def async_remove(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Drop what was kept for a household that removed the integration."""
    hass.data.get(_KEPT, {}).pop(entry.entry_id, None)


@callback
def async_forget(hass: HomeAssistant) -> None:
    """Forget every month kept, so the next load works each out again."""
    for months in hass.data.get(_KEPT, {}).values():
        months.forget()


async def async_forget_once_written(hass: HomeAssistant) -> None:
    """Forget every month kept, once the statistics queued so far are written.

    The recorder writes them from its own queue, and a month worked out before
    then would be kept with the statistics they replace.
    """
    if RECORDER_DOMAIN in hass.config.components:
        await get_instance(hass).async_block_till_done()
    async_forget(hass)


async def async_totals(
    hass: HomeAssistant, meters: frozenset[str], months: Iterable[Month]
) -> Mapping[date, Totals]:
    """Each meter's running total as each month opens and closes, by local day."""
    days = sorted({day for first, last in months for day in (first, last + _A_DAY)})
    if RECORDER_DOMAIN not in hass.config.components or not meters or not days:
        return {}
    return await get_instance(hass).async_add_executor_job(
        _totals_before, hass, set(meters), days
    )


def _totals_before(
    hass: HomeAssistant, meters: set[str], days: list[date]
) -> Mapping[date, Totals]:
    """Each meter's last total before each of these days. Database reads.

    Read from the day before alone, and from the month before that only for a
    meter silent all that day, so no read grows with the years (HEA-310). A
    meter silent for the whole month has nothing in it to correct.
    """
    return {day: _last_totals(hass, meters, day) for day in days}


def _last_totals(hass: HomeAssistant, meters: set[str], day: date) -> Totals:
    the_day_before = day - _A_DAY
    found = _totals_within(hass, meters, the_day_before, day)
    silent = meters - found.keys()
    if not silent:
        return found
    return {
        **found,
        **_totals_within(hass, silent, day - _A_MONTH, the_day_before),
    }


def _totals_within(
    hass: HomeAssistant, meters: set[str], first: date, until: date
) -> dict[str, float]:
    """Each meter's last total from `first` to before `until`, where it has one."""
    found = statistics_during_period(
        hass,
        dt_util.start_of_local_day(first),
        dt_util.start_of_local_day(until),
        meters,
        "hour",
        {"energy": "kWh"},
        {"sum"},
    )
    return {
        meter: total
        for meter, rows in found.items()
        if rows and (total := rows[-1].get("sum")) is not None
    }
