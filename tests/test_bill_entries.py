"""A bill is entered as its own entry, and its check shown (ADR-0049, HEA-335).

Its figures first: the first day it charges, how many days, its fixed charges,
its percentage taxes, its total, and any export credit. Then each
period's kWh and amount, the list filled in with the periods of the plans the
household was on for those days. Its last step shows the check, and saving
keeps the bill. Opening a saved bill shows its check again, worked out afresh.
"""

from __future__ import annotations

from datetime import timedelta
from typing import TYPE_CHECKING, Any

import pytest
from homeassistant.config_entries import SOURCE_RECONFIGURE, SOURCE_USER
from homeassistant.data_entry_flow import FlowResultType
from pytest_homeassistant_custom_component.components.recorder.common import (
    async_wait_recording_done,
)
from tests.known_homes import (
    GRID_ONLY,
    SPANISH_TIME_OF_USE,
    KnownHome,
    entry_of,
    record,
)

from custom_components.home_energy_advisor.const import (
    CONF_BILL_DAYS,
    CONF_BILL_EXPORT_CREDIT,
    CONF_BILL_FIRST_DAY,
    CONF_BILL_FIXED,
    CONF_BILL_LINE_AMOUNT,
    CONF_BILL_LINE_KWH,
    CONF_BILL_LINES,
    CONF_BILL_TAXES,
    CONF_BILL_TOTAL,
    SUBENTRY_TYPE_BILL,
)

if TYPE_CHECKING:
    from homeassistant.core import HomeAssistant
    from pytest_homeassistant_custom_component.common import MockConfigEntry

pytestmark = pytest.mark.usefixtures("recorder_mock")

# The recorded day as a supplier charging the home's own prices billed it, each
# figure before a 10% tax: 1.5 kWh at 0.245 and 1.0 kWh at 0.098, a 1.47
# daily charge, and nothing exported that it paid for here.
_FIGURES = {
    CONF_BILL_FIRST_DAY: SPANISH_TIME_OF_USE.day.date().isoformat(),
    CONF_BILL_DAYS: 1,
    CONF_BILL_FIXED: 1.3364,
    CONF_BILL_TAXES: 0.1760,
    CONF_BILL_TOTAL: 1.9360,
}
_LINES = [
    {"name": "0.245", CONF_BILL_LINE_KWH: 1.5, CONF_BILL_LINE_AMOUNT: 0.3341},
    {"name": "0.098", CONF_BILL_LINE_KWH: 1.0, CONF_BILL_LINE_AMOUNT: 0.0891},
]


async def _set_up(hass: HomeAssistant, home: KnownHome) -> MockConfigEntry:
    await record(hass, home)
    await async_wait_recording_done(hass)
    entry = entry_of(home)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def _start(hass: HomeAssistant, entry: MockConfigEntry) -> Any:  # noqa: ANN401 - a flow result
    return await hass.config_entries.subentries.async_init(
        (entry.entry_id, SUBENTRY_TYPE_BILL), context={"source": SOURCE_USER}
    )


async def _answer(hass: HomeAssistant, flow: Any, answer: dict[str, Any]) -> Any:  # noqa: ANN401 - a flow result
    return await hass.config_entries.subentries.async_configure(flow["flow_id"], answer)


def _default_of(flow: Any, key: str) -> Any:  # noqa: ANN401 - a form's default
    """What a form fills a field in with."""
    field = next(marker for marker in flow["data_schema"].schema if marker == key)
    return field.default()


def _bills(entry: MockConfigEntry) -> list[Any]:
    return [
        subentry
        for subentry in entry.subentries.values()
        if subentry.subentry_type == SUBENTRY_TYPE_BILL
    ]


async def test_its_periods_are_filled_in_from_the_plans_the_household_was_on(
    hass: HomeAssistant,
) -> None:
    # Given a home on a banded plan for the recorded day
    entry = await _set_up(hass, SPANISH_TIME_OF_USE)

    # When a bill's figures for that day are entered
    flow = await _answer(hass, await _start(hass, entry), _FIGURES)

    # Then its periods are asked for by the plan's bands, which go by price
    assert flow["step_id"] == "lines"
    assert [line["name"] for line in _default_of(flow, CONF_BILL_LINES)] == [
        "0.245",
        "0.098",
    ]


async def test_a_bill_is_saved_after_its_check_is_shown(hass: HomeAssistant) -> None:
    # Given a home whose recorded prices are its bill's
    entry = await _set_up(hass, SPANISH_TIME_OF_USE)
    flow = await _answer(hass, await _start(hass, entry), _FIGURES)

    # When its periods are entered
    flow = await _answer(hass, flow, {CONF_BILL_LINES: _LINES})

    # Then its check is shown, every figure agreeing, before it is kept
    assert flow["step_id"] == "result"
    check = flow["description_placeholders"]["check"]
    assert "0.245" in check
    assert "Agrees" in check
    assert "HEA is low" not in check
    assert "HEA is high" not in check
    saved = await _answer(hass, flow, {})
    assert saved["type"] is FlowResultType.CREATE_ENTRY
    (bill,) = _bills(entry)
    assert bill.data[CONF_BILL_DAYS] == 1
    assert bill.data[CONF_BILL_LINES] == _LINES


async def test_lines_that_miss_the_bill_s_total_are_refused(
    hass: HomeAssistant,
) -> None:
    # Given a bill's figures entered, its total 1.94
    entry = await _set_up(hass, SPANISH_TIME_OF_USE)
    flow = await _answer(hass, await _start(hass, entry), _FIGURES)

    # When a line is typed with a figure wrong, so the parts come to 4.94
    wrong = [{**_LINES[0], CONF_BILL_LINE_AMOUNT: 3.341}, _LINES[1]]
    flow = await _answer(hass, flow, {CONF_BILL_LINES: wrong})

    # Then it is asked again, giving both sums to find the mistake by
    assert flow["step_id"] == "lines"
    assert flow["errors"] == {"base": "bill_does_not_add_up"}
    placeholders = flow["description_placeholders"]
    assert placeholders["parts"] == "4.94"
    assert placeholders["total"] == "1.94"


async def test_a_bill_coming_to_nothing_before_tax_is_refused(
    hass: HomeAssistant,
) -> None:
    # Given a bill whose fixed credit outweighs its energy and fixed charges
    entry = await _set_up(hass, SPANISH_TIME_OF_USE)
    figures = {**_FIGURES, CONF_BILL_FIXED: -5.0, CONF_BILL_TAXES: 0.0}
    flow = await _answer(hass, await _start(hass, entry), figures)

    # When its periods are entered, the parts coming to less than nothing
    flow = await _answer(hass, flow, {CONF_BILL_LINES: _LINES})

    # Then it is asked again: there is no tax factor to take from nothing
    assert flow["step_id"] == "lines"
    assert flow["errors"] == {"base": "bill_nothing_to_check"}


async def test_a_line_naming_no_period_is_refused(hass: HomeAssistant) -> None:
    # Given a bill's figures entered for a home on a banded plan
    entry = await _set_up(hass, SPANISH_TIME_OF_USE)
    flow = await _answer(hass, await _start(hass, entry), _FIGURES)

    # When a line is renamed to a period the plan does not have
    renamed = [{**_LINES[0], "name": "Peak"}, _LINES[1]]
    flow = await _answer(hass, flow, {CONF_BILL_LINES: renamed})

    # Then it is asked again, naming the periods there are
    assert flow["step_id"] == "lines"
    assert flow["errors"] == {"base": "bill_unknown_period"}
    assert flow["description_placeholders"]["periods"] == "0.245, 0.098"


async def test_a_home_with_no_banded_plan_enters_one_energy_line(
    hass: HomeAssistant,
) -> None:
    # Given a home whose current plan follows a sensor, with no plan with bands
    entry = await _set_up(hass, GRID_ONLY)
    figures = {
        **_FIGURES,
        CONF_BILL_FIRST_DAY: GRID_ONLY.day.date().isoformat(),
        CONF_BILL_FIXED: 2.6,
        CONF_BILL_TAXES: 0.3582,
        CONF_BILL_TOTAL: 3.9400,
    }

    # When its bill is entered with one energy amount and no kWh
    flow = await _answer(hass, await _start(hass, entry), figures)
    (line,) = _default_of(flow, CONF_BILL_LINES)
    flow = await _answer(
        hass,
        flow,
        {CONF_BILL_LINES: [{"name": line["name"], CONF_BILL_LINE_AMOUNT: 0.9818}]},
    )

    # Then its check compares the totals
    assert flow["step_id"] == "result"
    assert "Agrees" in flow["description_placeholders"]["check"]


async def test_a_bill_that_cannot_be_checked_says_why_and_is_kept(
    hass: HomeAssistant,
) -> None:
    # Given a home whose current plan has gone
    entry = await _set_up(hass, SPANISH_TIME_OF_USE)
    hass.config_entries.async_remove_subentry(entry, "current")
    flow = await _answer(hass, await _start(hass, entry), _FIGURES)

    # When its bill is entered
    flow = await _answer(hass, flow, {CONF_BILL_LINES: _LINES})

    # Then the check says why there is none, and the bill can still be kept
    assert flow["step_id"] == "result"
    assert "current plan" in flow["description_placeholders"]["check"]
    saved = await _answer(hass, flow, {})
    assert saved["type"] is FlowResultType.CREATE_ENTRY


async def test_keeping_a_bill_does_not_reload_the_accounting(
    hass: HomeAssistant,
) -> None:
    # Given a home set up and running
    entry = await _set_up(hass, SPANISH_TIME_OF_USE)
    running = entry.runtime_data

    # When a bill is kept
    flow = await _answer(hass, await _start(hass, entry), _FIGURES)
    flow = await _answer(hass, flow, {CONF_BILL_LINES: _LINES})
    await _answer(hass, flow, {})
    await hass.async_block_till_done()

    # Then the accounting carries on as it was: a bill is not one of its inputs
    assert entry.runtime_data is running


async def test_opening_a_kept_bill_shows_its_check_again(hass: HomeAssistant) -> None:
    # Given a kept bill
    entry = await _set_up(hass, SPANISH_TIME_OF_USE)
    flow = await _answer(hass, await _start(hass, entry), _FIGURES)
    flow = await _answer(hass, flow, {CONF_BILL_LINES: _LINES})
    await _answer(hass, flow, {})
    (bill,) = _bills(entry)

    # When it is opened
    opened = await hass.config_entries.subentries.async_init(
        (entry.entry_id, SUBENTRY_TYPE_BILL),
        context={"source": SOURCE_RECONFIGURE, "subentry_id": bill.subentry_id},
    )

    # Then its check is shown, with the choice of editing its figures
    assert opened["type"] is FlowResultType.MENU
    placeholders = opened["description_placeholders"]
    assert placeholders is not None
    assert "Agrees" in placeholders["check"]
    assert opened["menu_options"] == ["figures", "done"]


async def test_a_kept_bill_closes_unchanged_when_done(hass: HomeAssistant) -> None:
    # Given a kept bill, opened
    entry = await _set_up(hass, SPANISH_TIME_OF_USE)
    flow = await _answer(hass, await _start(hass, entry), _FIGURES)
    flow = await _answer(hass, flow, {CONF_BILL_LINES: _LINES})
    await _answer(hass, flow, {})
    (bill,) = _bills(entry)
    opened = await hass.config_entries.subentries.async_init(
        (entry.entry_id, SUBENTRY_TYPE_BILL),
        context={"source": SOURCE_RECONFIGURE, "subentry_id": bill.subentry_id},
    )

    # When it is closed as it is
    done = await hass.config_entries.subentries.async_configure(
        opened["flow_id"], {"next_step_id": "done"}
    )

    # Then nothing about it changes
    assert done["type"] is FlowResultType.ABORT
    assert done["reason"] == "bill_checked"
    assert _bills(entry)[0].data == bill.data


async def test_a_kept_bill_s_figures_can_be_corrected(hass: HomeAssistant) -> None:
    # Given a kept bill with its export credit missed out
    entry = await _set_up(hass, SPANISH_TIME_OF_USE)
    flow = await _answer(hass, await _start(hass, entry), _FIGURES)
    flow = await _answer(hass, flow, {CONF_BILL_LINES: _LINES})
    await _answer(hass, flow, {})
    (bill,) = _bills(entry)

    # When it is opened and its figures corrected
    opened = await hass.config_entries.subentries.async_init(
        (entry.entry_id, SUBENTRY_TYPE_BILL),
        context={"source": SOURCE_RECONFIGURE, "subentry_id": bill.subentry_id},
    )
    flow = await hass.config_entries.subentries.async_configure(
        opened["flow_id"], {"next_step_id": "figures"}
    )
    assert _default_of(flow, CONF_BILL_FIXED) == _FIGURES[CONF_BILL_FIXED]
    flow = await _answer(hass, flow, {**_FIGURES, CONF_BILL_EXPORT_CREDIT: 0.05})
    assert [line["name"] for line in _default_of(flow, CONF_BILL_LINES)] == [
        "0.245",
        "0.098",
    ]
    flow = await _answer(hass, flow, {CONF_BILL_LINES: _LINES})
    done = await _answer(hass, flow, {})

    # Then the same bill holds the corrected figures
    assert done["type"] is FlowResultType.ABORT
    assert done["reason"] == "reconfigure_successful"
    (corrected,) = _bills(entry)
    assert corrected.data[CONF_BILL_EXPORT_CREDIT] == pytest.approx(0.05)


async def test_a_bill_of_more_days_takes_its_dates_from_the_first_day(
    hass: HomeAssistant,
) -> None:
    # Given a home, and a bill of two days from its recorded day
    entry = await _set_up(hass, SPANISH_TIME_OF_USE)
    figures = {**_FIGURES, CONF_BILL_DAYS: 2}

    # When it is entered
    flow = await _answer(hass, await _start(hass, entry), figures)
    flow = await _answer(hass, flow, {CONF_BILL_LINES: _LINES})
    saved = await _answer(hass, flow, {})

    # Then it is named by its dates, the last day charged included
    last = SPANISH_TIME_OF_USE.day.date() + timedelta(days=1)
    assert saved["title"] == f"{_FIGURES[CONF_BILL_FIRST_DAY]} to {last.isoformat()}"
