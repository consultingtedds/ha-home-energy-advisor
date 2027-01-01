"""What the installation cost, entered as entries, and its payback (HEA-242).

Each entry is its own: a cost, a grant, a yearly rebate, or what was recovered
before the statistics reach, at most one of those. None of them is read by the
accounting. Payback works out what the installation saved month by month, as
the plan comparison does: against the plan marked as the one the household
would be on without it, or the current plan where none is (HEA-341). A month it
cannot work out says why.
"""

from __future__ import annotations

from dataclasses import replace
from datetime import date, timedelta
from types import MappingProxyType
from typing import TYPE_CHECKING, Any

import pytest
from homeassistant.config_entries import (
    SOURCE_RECONFIGURE,
    SOURCE_USER,
    ConfigSubentry,
)
from homeassistant.const import CONF_NAME
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.components.recorder.common import (
    async_wait_recording_done,
)
from tests.known_homes import SPANISH_TIME_OF_USE, entry_of, record

from custom_components.home_energy_advisor import payback as payback_module
from custom_components.home_energy_advisor.const import (
    CONF_COST_AMOUNT,
    CONF_COST_DAY,
    CONF_COST_KIND,
    CONF_COST_YEARS,
    CONF_GENERATION_ENTITY,
    CONF_HOUSE_CONSUMPTION_ENTITY,
    CONF_PLAN_FOLLOWS,
    CONF_PLAN_WITHOUT_INSTALLATION,
    COST_KIND_COST,
    COST_KIND_GRANT,
    COST_KIND_REBATE,
    COST_KIND_RECOVERED,
    SUBENTRY_TYPE_INSTALLATION_COST,
)
from custom_components.home_energy_advisor.diagnostics import (
    async_get_config_entry_diagnostics,
)
from custom_components.home_energy_advisor.payback import async_payback
from custom_components.home_energy_advisor.plan_comparison import async_compare_plans

if TYPE_CHECKING:
    from homeassistant.core import HomeAssistant
    from pytest_homeassistant_custom_component.common import MockConfigEntry
    from pytest_homeassistant_custom_component.typing import WebSocketGenerator

pytestmark = pytest.mark.usefixtures("recorder_mock")

# The reference home's shape with panels: what the house used is its house
# meter's, which here reads the same as its import.
_INSTALLED = replace(
    SPANISH_TIME_OF_USE,
    house={
        CONF_GENERATION_ENTITY: ["sensor.generation"],
        CONF_HOUSE_CONSUMPTION_ENTITY: "sensor.grid_import",
    },
)
_DAY = _INSTALLED.day.date()
_TOMORROW = _DAY + timedelta(days=1)
_PANELS = {
    CONF_NAME: "Panels",
    CONF_COST_DAY: _DAY.isoformat(),
    CONF_COST_AMOUNT: 5400.0,
}


async def _home(hass: HomeAssistant) -> MockConfigEntry:
    await record(hass, _INSTALLED)
    await async_wait_recording_done(hass)
    entry = entry_of(_INSTALLED)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


def _mark_without_installation(hass: HomeAssistant, entry: MockConfigEntry) -> None:
    """Mark the flat offer as the plan the household would be on without it."""
    plan = entry.subentries["flat_offer"]
    hass.config_entries.async_update_subentry(
        entry, plan, data={**plan.data, CONF_PLAN_WITHOUT_INSTALLATION: True}
    )


async def _save(
    hass: HomeAssistant, entry: MockConfigEntry, kind: str, data: dict[str, Any]
) -> None:
    hass.config_entries.async_add_subentry(
        entry,
        ConfigSubentry(
            data=MappingProxyType({CONF_COST_KIND: kind, **data}),
            subentry_type=SUBENTRY_TYPE_INSTALLATION_COST,
            title=data[CONF_NAME],
            unique_id=None,
        ),
    )
    await hass.async_block_till_done()


async def _start(hass: HomeAssistant, entry: MockConfigEntry) -> Any:  # noqa: ANN401 - a flow result
    return await hass.config_entries.subentries.async_init(
        (entry.entry_id, SUBENTRY_TYPE_INSTALLATION_COST),
        context={"source": SOURCE_USER},
    )


async def _answer(hass: HomeAssistant, flow: Any, answer: dict[str, Any]) -> Any:  # noqa: ANN401 - a flow result
    return await hass.config_entries.subentries.async_configure(flow["flow_id"], answer)


def _costs(entry: MockConfigEntry) -> list[Any]:
    return [
        subentry
        for subentry in entry.subentries.values()
        if subentry.subentry_type == SUBENTRY_TYPE_INSTALLATION_COST
    ]


# Entering them


async def test_a_cost_is_kept_under_its_name(hass: HomeAssistant) -> None:
    # Given a home set up and running
    entry = await _home(hass)
    running = entry.runtime_data

    # When a cost is chosen from the kinds and entered
    flow = await _start(hass, entry)
    assert flow["type"] is FlowResultType.MENU
    flow = await _answer(hass, flow, {"next_step_id": COST_KIND_COST})
    saved = await _answer(hass, flow, _PANELS)
    await hass.async_block_till_done()

    # Then it is kept under its name, and the accounting carries on as it was
    assert saved["type"] is FlowResultType.CREATE_ENTRY
    (cost,) = _costs(entry)
    assert cost.title == "Panels"
    assert dict(cost.data) == {CONF_COST_KIND: COST_KIND_COST, **_PANELS}
    assert entry.runtime_data is running


async def test_a_rebate_is_asked_for_its_years(hass: HomeAssistant) -> None:
    # Given
    entry = await _home(hass)
    flow = await _answer(
        hass, await _start(hass, entry), {"next_step_id": COST_KIND_REBATE}
    )

    # When a property tax reduction is entered
    rebate = {
        CONF_NAME: "Property tax reduction",
        CONF_COST_DAY: "2026-09-01",
        CONF_COST_AMOUNT: 180.0,
        CONF_COST_YEARS: 3,
    }
    await _answer(hass, flow, rebate)

    # Then
    (cost,) = _costs(entry)
    assert dict(cost.data) == {CONF_COST_KIND: COST_KIND_REBATE, **rebate}


async def test_only_one_recovered_amount_can_be_entered(hass: HomeAssistant) -> None:
    # Given what was recovered before the statistics already entered
    entry = await _home(hass)
    await _save(
        hass,
        entry,
        COST_KIND_RECOVERED,
        {CONF_NAME: "Before", CONF_COST_DAY: "2026-06-30", CONF_COST_AMOUNT: 910.0},
    )

    # When a second is started
    flow = await _answer(
        hass, await _start(hass, entry), {"next_step_id": COST_KIND_RECOVERED}
    )

    # Then it is refused: two would leave it unclear which days each covers
    assert flow["type"] is FlowResultType.ABORT
    assert flow["reason"] == "recovered_once"


async def test_a_kept_cost_is_corrected_where_it_was_entered(
    hass: HomeAssistant,
) -> None:
    # Given a grant kept
    entry = await _home(hass)
    await _save(
        hass,
        entry,
        COST_KIND_GRANT,
        {CONF_NAME: "Grant", CONF_COST_DAY: "2026-10-20", CONF_COST_AMOUNT: 1500.0},
    )
    (grant,) = _costs(entry)

    # When it is opened and its amount corrected
    flow = await hass.config_entries.subentries.async_init(
        (entry.entry_id, SUBENTRY_TYPE_INSTALLATION_COST),
        context={"source": SOURCE_RECONFIGURE, "subentry_id": grant.subentry_id},
    )
    assert flow["step_id"] == COST_KIND_GRANT
    corrected = {
        CONF_NAME: "Grant",
        CONF_COST_DAY: "2026-10-20",
        CONF_COST_AMOUNT: 1350.0,
    }
    done = await _answer(hass, flow, corrected)

    # Then it keeps its kind, with the new amount
    assert done["reason"] == "reconfigure_successful"
    (grant,) = _costs(entry)
    assert dict(grant.data) == {CONF_COST_KIND: COST_KIND_GRANT, **corrected}


# Payback


async def test_the_saving_is_the_comparison_s_for_the_same_days(
    hass: HomeAssistant,
) -> None:
    # Given panels bought on the recorded day, against the flat offer
    entry = await _home(hass)
    _mark_without_installation(hass, entry)
    await _save(hass, entry, COST_KIND_COST, _PANELS)

    # When payback is worked out the day after
    result = await async_payback(hass, entry, _TOMORROW)

    # Then the saving is what the comparison gives from the panels' day to today
    compared = await async_compare_plans(
        hass,
        entry,
        dt_util.start_of_local_day(_DAY),
        dt_util.start_of_local_day(_TOMORROW + timedelta(days=1)),
    )
    saved = compared["installation"]["saved"]
    assert saved > 0
    assert result["plan"] == "Flat offer"
    assert result["spent"] == pytest.approx(5400.0)
    assert result["saved"] == pytest.approx(saved)
    assert result["recovered"] == pytest.approx(saved)
    assert result["unpriced"] == []
    # and a year of saving runs from the first whole month after the panels
    assert result["outlook"] == "too_soon"
    year_on = date(_DAY.year + 1, _DAY.month + 1, 1)
    assert result["projection_from"] == year_on.isoformat()
    assert result["spent_line"] == [[_DAY.isoformat(), pytest.approx(5400.0)]]
    assert result["recovered_line"] == [[_TOMORROW.isoformat(), pytest.approx(saved)]]
    # with nothing projected before then
    assert result["projected_line"] == []


async def test_a_month_before_the_statistics_says_there_were_none(
    hass: HomeAssistant,
) -> None:
    # Given panels bought in September, before anything was recorded
    entry = await _home(hass)
    _mark_without_installation(hass, entry)
    await _save(hass, entry, COST_KIND_COST, {**_PANELS, CONF_COST_DAY: "2026-09-10"})

    # When
    result = await async_payback(hass, entry, _TOMORROW)

    # Then September is named, not counted as saving nothing
    assert result["unpriced"] == [
        {"first_day": "2026-09-10", "last_day": "2026-09-30", "why": "no_data"}
    ]


async def test_with_no_plan_marked_the_current_plan_measures_it(
    hass: HomeAssistant,
) -> None:
    # Given panels, and no plan marked as the one without the installation
    entry = await _home(hass)
    await _save(hass, entry, COST_KIND_COST, _PANELS)

    # When
    result = await async_payback(hass, entry, _TOMORROW)

    # Then it is measured against the current plan buying everything from the
    # grid, as the comparison measures it, and says so (HEA-341)
    compared = await async_compare_plans(
        hass,
        entry,
        dt_util.start_of_local_day(_DAY),
        dt_util.start_of_local_day(_TOMORROW + timedelta(days=1)),
    )
    measure = compared["installation"]
    assert measure["current"] is True
    assert measure["saved"] > 0
    assert result["plan"] == measure["plan"]
    assert result["plan_current"] is True
    assert result["saved"] == pytest.approx(measure["saved"])
    assert result["unpriced"] == []


async def test_a_marked_plan_is_not_the_current_one(hass: HomeAssistant) -> None:
    # Given the flat offer marked
    entry = await _home(hass)
    _mark_without_installation(hass, entry)
    await _save(hass, entry, COST_KIND_COST, _PANELS)

    # When
    result = await async_payback(hass, entry, _TOMORROW)

    # Then
    assert result["plan"] == "Flat offer"
    assert result["plan_current"] is False


async def test_with_no_plan_at_all_the_months_say_so(hass: HomeAssistant) -> None:
    # Given panels, no plan marked, and the current plan removed
    entry = await _home(hass)
    await _save(hass, entry, COST_KIND_COST, _PANELS)
    (current,) = (
        subentry
        for subentry in entry.subentries.values()
        if subentry.data.get(CONF_PLAN_FOLLOWS)
    )
    hass.config_entries.async_remove_subentry(entry, current.subentry_id)
    await hass.async_block_till_done()

    # When
    result = await async_payback(hass, entry, _TOMORROW)

    # Then
    assert result["plan"] is None
    assert result["plan_current"] is False
    assert result["saved"] == 0
    assert result["unpriced"] == [
        {
            "first_day": _DAY.isoformat(),
            "last_day": _TOMORROW.isoformat(),
            "why": "no_plan",
        }
    ]


async def test_what_was_typed_and_the_rebates_paid_count_as_recovered(
    hass: HomeAssistant,
) -> None:
    # Given panels bought years ago, what they saved before the day typed in,
    # and a rebate first paid before the statistics
    entry = await _home(hass)
    _mark_without_installation(hass, entry)
    await _save(hass, entry, COST_KIND_COST, {**_PANELS, CONF_COST_DAY: "2022-05-02"})
    before = (_DAY - timedelta(days=1)).isoformat()
    await _save(
        hass,
        entry,
        COST_KIND_RECOVERED,
        {CONF_NAME: "Before", CONF_COST_DAY: before, CONF_COST_AMOUNT: 2100.0},
    )
    await _save(
        hass,
        entry,
        COST_KIND_REBATE,
        {
            CONF_NAME: "Property tax reduction",
            CONF_COST_DAY: "2024-09-01",
            CONF_COST_AMOUNT: 180.0,
            CONF_COST_YEARS: 3,
        },
    )

    # When
    result = await async_payback(hass, entry, _TOMORROW)

    # Then three rebate payments made, the typed amount, and the saving since
    assert result["typed"] == pytest.approx(2100.0)
    assert result["typed_day"] == before
    assert result["rebates_paid"] == pytest.approx(540.0)
    assert result["recovered"] == pytest.approx(2640.0 + result["saved"])
    assert result["start"] == "2022-05-02"


async def test_years_of_history_are_read_a_month_at_a_time(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Given panels bought nearly four years before the recorded day
    entry = await _home(hass)
    _mark_without_installation(hass, entry)
    await _save(hass, entry, COST_KIND_COST, {**_PANELS, CONF_COST_DAY: "2023-01-05"})
    asked: list[timedelta] = []

    async def compared(*args: Any) -> dict[str, Any]:  # noqa: ANN401 - passed through
        asked.append(args[3] - args[2])
        return await async_compare_plans(*args)

    monkeypatch.setattr(payback_module, "async_compare_plans", compared)

    # When
    result = await async_payback(hass, entry, _TOMORROW)

    # Then one read a month, none longer than a month, so a home with years of
    # statistics never reads them in one go (HEA-310)
    assert len(asked) == 46
    assert max(asked) <= timedelta(days=31, hours=1)
    assert len(result["unpriced"]) == 45


async def test_the_card_is_answered_over_the_websocket(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    # Given panels entered
    entry = await _home(hass)
    await _save(hass, entry, COST_KIND_COST, _PANELS)

    # When the card asks
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "home_energy_advisor/payback"})
    response = await client.receive_json()

    # Then it is answered for today, in the household's currency
    assert response["success"], response
    assert response["result"]["currency"] == "EUR"
    assert response["result"]["spent"] == pytest.approx(5400.0)


async def test_with_nothing_entered_there_is_nothing_to_pay_back(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    # Given a home with no cost entered
    await _home(hass)

    # When the card asks
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "home_energy_advisor/payback"})
    response = await client.receive_json()

    # Then it says there is no start, which is what tells the card to wait
    assert response["result"]["start"] is None


async def test_the_plan_list_counts_the_installation_costs(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    # Given two entries
    entry = await _home(hass)
    await _save(hass, entry, COST_KIND_COST, _PANELS)
    await _save(
        hass,
        entry,
        COST_KIND_GRANT,
        {CONF_NAME: "Grant", CONF_COST_DAY: "2026-10-20", CONF_COST_AMOUNT: 1500.0},
    )

    # When the dashboard lists what is entered
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "home_energy_advisor/list_plans"})
    response = await client.receive_json()

    # Then it says how many there are, which is what draws the payback card
    assert response["result"]["installation_costs"] == 2


async def test_the_diagnostics_carry_the_costs_as_entered(
    hass: HomeAssistant,
) -> None:
    # Given panels entered
    entry = await _home(hass)
    await _save(hass, entry, COST_KIND_COST, _PANELS)

    # When the diagnostics are downloaded
    downloaded = await async_get_config_entry_diagnostics(hass, entry)

    # Then the entry is there as typed, so a payback figure can be explained
    assert downloaded["installation_costs"] == [
        {CONF_COST_KIND: COST_KIND_COST, **_PANELS}
    ]
