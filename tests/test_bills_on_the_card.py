"""Every saved bill's check, for the card on the Tariffs tab (HEA-336).

Each bill is checked afresh from the current data, as reopening it does, and
answered on demand rather than kept in a sensor, as the plan comparison is. The
card lays them side by side, so each figure carries the period it belongs to,
both values, how far apart they are and the verdict, and a bill that cannot be
checked says why rather than leaving its column empty.
"""

from __future__ import annotations

from datetime import timedelta
from types import MappingProxyType
from typing import TYPE_CHECKING, Any

import pytest
from homeassistant.config_entries import ConfigSubentry
from pytest_homeassistant_custom_component.components.recorder.common import (
    async_wait_recording_done,
)
from tests.known_homes import SPANISH_TIME_OF_USE, entry_of, record

from custom_components.home_energy_advisor.const import (
    CONF_BILL_DAYS,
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
    from pytest_homeassistant_custom_component.typing import WebSocketGenerator

pytestmark = pytest.mark.usefixtures("recorder_mock")

_DAY = SPANISH_TIME_OF_USE.day.date()

# The recorded day as a supplier charging the home's own prices billed it, each
# figure before a 10% tax: 1.5 kWh at 0.245 and 1.0 kWh at 0.098, and a 1.47
# daily charge.
_RECORDED_DAY: dict[str, Any] = {
    CONF_BILL_FIRST_DAY: _DAY.isoformat(),
    CONF_BILL_DAYS: 1,
    CONF_BILL_FIXED: 1.3364,
    CONF_BILL_TAXES: 0.1760,
    CONF_BILL_TOTAL: 1.9360,
    CONF_BILL_LINES: [
        {"name": "0.245", CONF_BILL_LINE_KWH: 1.5, CONF_BILL_LINE_AMOUNT: 0.3341},
        {"name": "0.098", CONF_BILL_LINE_KWH: 1.0, CONF_BILL_LINE_AMOUNT: 0.0891},
    ],
}


async def _home(hass: HomeAssistant) -> MockConfigEntry:
    await record(hass, SPANISH_TIME_OF_USE)
    await async_wait_recording_done(hass)
    entry = entry_of(SPANISH_TIME_OF_USE)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def _save_bill(
    hass: HomeAssistant, entry: MockConfigEntry, data: dict[str, Any]
) -> None:
    first = data[CONF_BILL_FIRST_DAY]
    hass.config_entries.async_add_subentry(
        entry,
        ConfigSubentry(
            data=MappingProxyType(data),
            subentry_type=SUBENTRY_TYPE_BILL,
            title=f"{first} to {first}",
            unique_id=None,
        ),
    )
    await hass.async_block_till_done()


async def _bills(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> dict[str, Any]:
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "home_energy_advisor/check_bills"})
    response = await client.receive_json()
    assert response["success"], response
    result: dict[str, Any] = response["result"]
    return result


async def test_a_bill_is_answered_figure_by_figure(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    # Given a home whose recorded prices are its bill's, and that bill saved
    entry = await _home(hass)
    await _save_bill(hass, entry, _RECORDED_DAY)

    # When the card asks for the bills
    result = await _bills(hass, hass_ws_client)

    # Then the one bill, its dates, and each figure in the order the form shows
    # them: each period's energy and price, then the daily charges and the total
    assert result["currency"] == "EUR"
    (bill,) = result["bills"]
    assert (bill["first_day"], bill["last_day"]) == (_DAY.isoformat(),) * 2
    assert bill["unchecked"] is None
    assert [(f["figure"], f["period"]) for f in bill["figures"]] == [
        ("energy", "0.245"),
        ("price", "0.245"),
        ("energy", "0.098"),
        ("price", "0.098"),
        ("daily", None),
        ("total", None),
    ]
    # and every one agrees, with both values beside how far apart they are
    peak_energy = bill["figures"][0]
    assert peak_energy["bill"] == pytest.approx(1.5)
    assert peak_energy["charged"] == pytest.approx(1.5)
    assert peak_energy["difference"] == pytest.approx(0, abs=1e-9)
    assert {f["verdict"] for f in bill["figures"]} == {"agrees"}
    assert bill["price_changes"] == []
    assert bill["left_out"] == []


async def test_a_figure_out_of_line_says_which_way(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    # Given the same bill, but billing 10% more peak energy than was recorded
    entry = await _home(hass)
    lines = _RECORDED_DAY[CONF_BILL_LINES]
    peak = {**lines[0], CONF_BILL_LINE_KWH: 1.65, CONF_BILL_LINE_AMOUNT: 0.3675}
    await _save_bill(
        hass,
        entry,
        {
            **_RECORDED_DAY,
            CONF_BILL_LINES: [peak, lines[1]],
            CONF_BILL_TAXES: 0.1793,
            CONF_BILL_TOTAL: 1.9723,
        },
    )

    # When the card asks for the bills
    (bill,) = (await _bills(hass, hass_ws_client))["bills"]

    # Then the peak energy reads low by about a tenth, beyond the meter's 3%
    peak_energy = bill["figures"][0]
    assert (peak_energy["figure"], peak_energy["period"]) == ("energy", "0.245")
    assert peak_energy["difference"] == pytest.approx(1.5 / 1.65 - 1)
    assert peak_energy["verdict"] == "hea_low"


async def test_bills_come_newest_first(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    # Given two bills saved oldest last
    entry = await _home(hass)
    earlier = (_DAY - timedelta(days=1)).isoformat()
    await _save_bill(hass, entry, _RECORDED_DAY)
    await _save_bill(hass, entry, {**_RECORDED_DAY, CONF_BILL_FIRST_DAY: earlier})

    # When the card asks for the bills
    result = await _bills(hass, hass_ws_client)

    # Then the newest leads, as the card reads from left to right
    assert [bill["first_day"] for bill in result["bills"]] == [
        _DAY.isoformat(),
        earlier,
    ]


async def test_a_bill_that_cannot_be_checked_says_why(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    # Given a saved bill, and the current plan it is checked against gone
    entry = await _home(hass)
    await _save_bill(hass, entry, _RECORDED_DAY)
    hass.config_entries.async_remove_subentry(entry, "current")
    await hass.async_block_till_done()

    # When the card asks for the bills
    (bill,) = (await _bills(hass, hass_ws_client))["bills"]

    # Then it is still listed, with the reason and no figures
    assert bill["unchecked"] == "no_current_plan"
    assert bill["figures"] == []


async def test_the_plan_list_counts_the_bills_without_checking_them(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    # Given two bills saved
    entry = await _home(hass)
    earlier = (_DAY - timedelta(days=1)).isoformat()
    await _save_bill(hass, entry, _RECORDED_DAY)
    await _save_bill(hass, entry, {**_RECORDED_DAY, CONF_BILL_FIRST_DAY: earlier})

    # When the dashboard lists what is entered
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "home_energy_advisor/list_plans"})
    response = await client.receive_json()

    # Then it says how many bills there are, which is what draws their card
    assert response["success"], response
    assert response["result"]["bills"] == 2


async def test_a_household_with_no_bills_gets_an_empty_list(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    # Given a home with no bill saved
    await _home(hass)

    # When the card asks for the bills
    result = await _bills(hass, hass_ws_client)

    # Then there are none, which is what tells the dashboard to leave the card out
    assert result["bills"] == []
