"""The Energy Dashboard's preferences of Home Assistant 2027.1 read as before.

Home Assistant 2027.1 moved its Energy Dashboard store to version 2: the
sources are in `sources`, each with a resource and a type, and the devices are
in one `devices` list, each with a resource. Every reader here knows the older
shape, so the preferences are turned back into it once, where they are read.
"""

from __future__ import annotations

from custom_components.home_energy_advisor.energy_dashboard import (
    batteries_in,
    dashboard_meters,
    legacy_prefs,
)

# A household with a grid meter, an array and a battery, as Home Assistant
# 2027.1 stores it.
_STORE_V2 = {
    "sources": [
        {
            "resource": "electricity",
            "type": "meter",
            "stat_energy_from": "sensor.grid_import",
            "stat_energy_to": "sensor.grid_export",
            "number_energy_price": 0.234,
            "rate_config": {"stat_rate": "sensor.grid_power"},
        },
        {
            "resource": "electricity",
            "type": "production",
            "stat_energy_from": "sensor.solar_production",
            "config_entry_solar_forecast": None,
        },
        {
            "resource": "electricity",
            "type": "storage",
            "stat_energy_from": "sensor.battery_discharge",
            "stat_energy_to": "sensor.battery_charge",
        },
        {"resource": "gas", "type": "meter", "stat_energy_from": "sensor.gas_meter"},
    ],
    "devices": [
        {"resource": "electricity", "stat_consumption": "sensor.kitchen_energy"},
        {
            "resource": "electricity",
            "stat_consumption": "sensor.kettle_energy",
            "included_in_stat": "sensor.kitchen_energy",
        },
        {"resource": "water", "stat_consumption": "sensor.garden_tap"},
    ],
    "fixed_costs": [],
}


def test_store_v2_sources_get_their_old_types() -> None:
    # Given the preferences of Home Assistant 2027.1
    # When they are read
    prefs = legacy_prefs(_STORE_V2)

    # Then each source has the type it had before, its power settings included
    assert prefs["energy_sources"] == [
        {
            "type": "grid",
            "stat_energy_from": "sensor.grid_import",
            "stat_energy_to": "sensor.grid_export",
            "number_energy_price": 0.234,
            "power_config": {"stat_rate": "sensor.grid_power"},
        },
        {
            "type": "solar",
            "stat_energy_from": "sensor.solar_production",
            "config_entry_solar_forecast": None,
        },
        {
            "type": "battery",
            "stat_energy_from": "sensor.battery_discharge",
            "stat_energy_to": "sensor.battery_charge",
        },
        {"type": "gas", "stat_energy_from": "sensor.gas_meter"},
    ]


def test_store_v2_devices_are_split_by_resource() -> None:
    prefs = legacy_prefs(_STORE_V2)

    assert prefs["device_consumption"] == [
        {"stat_consumption": "sensor.kitchen_energy"},
        {
            "stat_consumption": "sensor.kettle_energy",
            "included_in_stat": "sensor.kitchen_energy",
        },
    ]
    assert prefs["device_consumption_water"] == [
        {"stat_consumption": "sensor.garden_tap"}
    ]
    assert prefs["device_consumption_gas"] == []


def test_store_v2_house_roles_are_found() -> None:
    prefs = legacy_prefs(_STORE_V2)

    assert dashboard_meters(prefs)["grid_import_entity"] == {"sensor.grid_import"}
    assert dashboard_meters(prefs)["generation_entity"] == {"sensor.solar_production"}
    assert [battery["battery_charge_entity"] for battery in batteries_in(prefs)] == [
        "sensor.battery_charge"
    ]


def test_older_preferences_are_returned_as_they_are() -> None:
    # Given the preferences of before Home Assistant 2027.1, or none at all
    older = {
        "energy_sources": [{"type": "solar", "stat_energy_from": "sensor.solar"}],
        "device_consumption": [],
    }

    # Then nothing is changed
    assert legacy_prefs(older) is older
    assert legacy_prefs(None) is None
    assert legacy_prefs({}) == {}
