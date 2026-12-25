"""The whole plan, with made-up roads and weather and a fixed clock."""
import json
from dataclasses import replace
from datetime import datetime, timedelta

import pytest
from django.core.cache import cache

from trips.services import planner
from trips.services.errors import BadInputError, ForecastUnavailableError, UpstreamTimeoutError, WeatherNeededError
from trips.services.geometry import M_PER_DEGREE, M_PER_MILE
from trips.services.planner import MAX_FORECAST_DAYS, PlanRequest, Stop, plan_trip
from trips.services.weather import read_browser_weather

from .helpers import OPEN_METEO, TOMTOM_ROUTES, open_meteo_place, query, route, tomtom_answer, utc

MIDNIGHT = utc(2027, 1, 10)
NOW = utc(2027, 1, 10, 12, 30)     # 6:30 AM in Illinois

# Three roads north, 100 miles each. A is the fastest: 50 miles an hour, so it arrives after 2 hours.
ROUTES = [route(100, 50), route(100, 40, lon=-90.6), route(100, 25, lon=-91.2)]
TRIP = PlanRequest(
    origin=Stop("Rushville, IL", 40.0, -90.0),
    destination=Stop("Port Byron, IL", 40 + 100 * M_PER_MILE / M_PER_DEGREE, -90.0),
    departure_local=datetime(2027, 1, 10, 8),     # 14:00 UTC
    load_lb=20_000,
    interval_miles=50,
)


@pytest.fixture
def services(web):
    """TomTom and Open-Meteo. Change `weather` to make a storm: it gets (lat, lon) and returns the values."""
    class Services:
        weather = staticmethod(lambda lat, lon: {})

        def answer(self, request):
            sent = query(request)
            lats, lons = (map(float, sent[name].split(",")) for name in ("latitude", "longitude"))
            hours = 24 * int(sent["forecast_days"])
            places = [open_meteo_place(MIDNIGHT, hours, **self.weather(*place)) for place in zip(lats, lons, strict=True)]
            return 200, {}, json.dumps(places)

    services = Services()
    web.get(TOMTOM_ROUTES, json=tomtom_answer(*ROUTES))
    web.add_callback("GET", OPEN_METEO, services.answer)
    return services


def near_route_a(lon):
    return lon > -90.3


def test_a_clear_day(services):
    plan = plan_trip(TRIP, NOW)
    assert plan["generated_at"] == "2027-01-10T12:30:00Z"
    assert plan["departure_utc"] == "2027-01-10T14:00:00Z"
    assert plan["origin"]["timezone"] == "America/Chicago"
    assert plan["routes_note"] is None
    assert plan["recommendation"] == {
        "reason": "Route A is equally safe but faster "
                  "(2 h 0 min, against 2 h 30 min on Route B and 4 h 0 min on Route C).",
        "trade_off": "", "do_not_travel": False,
    }
    best = plan["routes"][0]
    assert (best["id"], best["recommended"], best["fastest"]) == ("A", True, True)
    assert best["distance_miles"] == 100
    assert best["arrival_utc"] == "2027-01-10T16:00:00Z"
    assert best["miles_by_risk"] == {"low": 100, "moderate": 0, "high": 0, "severe": 0, "no_travel": 0}
    assert best["line"][0] == [-90.0, 40.0]     # longitude first
    assert [r["recommended"] for r in plan["routes"]] == [True, False, False]


def test_weather_is_read_at_the_time_the_truck_gets_there(services):
    # Heavy rain on route A, only in the hour that ends at 15:00 UTC. The truck is at mile 50 then.
    services.weather = lambda lat, lon: {"rain": lambda hour: 0.6 if hour == 15 and near_route_a(lon) else 0}
    plan = plan_trip(TRIP, NOW)
    route_a = next(r for r in plan["routes"] if r["id"] == "A")
    assert [(c["mile"], c["eta_utc"], c["risk"]) for c in route_a["checkpoints"]] == [
        (0, "2027-01-10T14:00:00Z", "low"),
        (50, "2027-01-10T15:00:00Z", "severe"),
        (100, "2027-01-10T16:00:00Z", "low"),
    ]
    assert route_a["checkpoints"][1]["reason"] == "Rain 0.6 in/hr is Severe"
    assert route_a["miles_by_risk"]["severe"] == 50
    assert (route_a["average_risk"], route_a["worst_risk"]) == (1.5, "severe")

    assert plan["routes"][0]["id"] == "B"
    assert [r["id"] for r in plan["routes"] if r["fastest"]] == ["A"]
    assert plan["recommendation"]["reason"] == (
        "Route B has fewer Severe miles (0) than Route A (50 more). "
        "Route C is Low too, but slower (4 h 0 min)."
    )
    assert plan["recommendation"]["trade_off"] == "It takes 30 min longer than the fastest route (Route A)."

    # The same storm doesn't matter to a truck that leaves three hours later.
    later = plan_trip(replace(TRIP, departure_local=datetime(2027, 1, 10, 11)), NOW)
    assert (later["routes"][0]["id"], later["routes"][0]["worst_risk"]) == ("A", "low")


def test_the_heatmap(services):
    services.weather = lambda lat, lon: {"rain": lambda hour: 0.6 if hour == 15 and near_route_a(lon) else 0}
    heatmap = plan_trip(TRIP, NOW)["heatmap"]
    assert heatmap["hours"] == 48
    assert {len(cell[text]) for cell in heatmap["cells"] for text in ("risk", "cause")} == {49}
    for cell in heatmap["cells"]:
        # 15:00 UTC is one hour after the departure
        expected = ("030", "-r-") if near_route_a(cell["lon"]) else ("000", "---")
        assert (cell["risk"][:3], cell["cause"][:3]) == expected


def test_no_place_is_paid_for_twice(services, web):
    plan = plan_trip(replace(TRIP, interval_miles=10), NOW)
    sent = [query(c.request)["latitude"].split(",") for c in web.calls if "open-meteo" in c.request.url]
    checkpoints, cells = sum(len(r["checkpoints"]) for r in plan["routes"]), len(plan["heatmap"]["cells"])
    assert checkpoints == 33
    assert sum(map(len, sent)) < cells + checkpoints / 3     # most checkpoints also serve a cell


@pytest.mark.parametrize("load_lb, wind, risk, do_not_travel", [
    (40_000, 40, "high", False),
    (40_001, 40, "severe", False),
    (30_000, 50, "severe", False),
    (30_001, 50, "no_travel", True),
    (0, 55, "no_travel", True),
])
def test_the_load_changes_the_risk(services, load_lb, wind, risk, do_not_travel):
    services.weather = lambda lat, lon: {"wind": wind}
    plan = plan_trip(replace(TRIP, load_lb=load_lb), NOW)
    assert {c["risk"] for r in plan["routes"] for c in r["checkpoints"]} == {risk}
    assert plan["recommendation"]["do_not_travel"] is do_not_travel


@pytest.mark.parametrize("interval, count", [(10, 11), (25, 5), (50, 3)])
def test_the_checkpoint_interval(services, interval, count):
    plan = plan_trip(replace(TRIP, interval_miles=interval), NOW)
    assert {len(r["checkpoints"]) for r in plan["routes"]} == {count}


def test_the_truck_weight_is_load_plus_empty_weight(services, web):
    plan_trip(TRIP, NOW)
    plan_trip(replace(TRIP, empty_weight_lb=35_000), NOW)
    sent = [query(c.request) for c in web.calls if "tomtom" in c.request.url]
    assert "vehicleWeight" not in sent[0]
    assert sent[1]["vehicleWeight"] == "24948"   # 55,000 lb


def test_fewer_than_three_routes(web, services):
    web.replace("GET", TOMTOM_ROUTES, json=tomtom_answer(ROUTES[0]))
    plan = plan_trip(TRIP, NOW)
    assert len(plan["routes"]) == 1
    assert plan["routes_note"] == "We could only find one truck route for this trip."
    assert plan["recommendation"]["reason"] == "It is the only route we found."


def only_heatmap_requests_fail(locations, days, known, fetch=planner.fetch_forecasts):
    if len(locations) > 20:
        raise UpstreamTimeoutError("too slow")
    return fetch(locations, days, known)


def test_a_plan_without_the_heatmap(services, monkeypatch):
    monkeypatch.setattr(planner, "fetch_forecasts", only_heatmap_requests_fail)
    plan = plan_trip(TRIP, NOW)
    assert plan["heatmap"] is None
    assert len(plan["routes"]) == 3


def test_no_plan_without_checkpoint_weather(services, web):
    web.replace("GET", OPEN_METEO, status=500)
    with pytest.raises(planner.ApiError, match="weather service is having problems"):
        plan_trip(TRIP, NOW)


def test_the_browser_brings_the_weather_when_the_day_is_used_up(services, web):
    """The plan has to be the same, whoever asked Open-Meteo."""
    services.weather = lambda lat, lon: {"wind": 47 if near_route_a(lon) else 5}
    usual = plan_trip(TRIP, NOW)
    cache.clear()
    web.replace("GET", OPEN_METEO, status=429, json={"reason": "Daily API request limit exceeded."})
    with pytest.raises(WeatherNeededError) as needed:
        plan_trip(TRIP, NOW)
    ask = needed.value.request
    hours = 24 * ask["query"]["forecast_days"]
    sent = [
        {"lat": lat, "lon": lon, **open_meteo_place(MIDNIGHT, hours, **services.weather(lat, lon))}
        for lat, lon in ask["places"]
    ]
    assert plan_trip(replace(TRIP, weather=read_browser_weather(sent)), NOW) == usual


def test_the_same_place_twice(web):
    with pytest.raises(BadInputError, match="same place"):
        plan_trip(replace(TRIP, destination=TRIP.origin), NOW)


def test_a_departure_in_the_past(services):
    plan_trip(replace(TRIP, departure_local=datetime(2027, 1, 10, 6, 21)), NOW)   # a few minutes are fine
    with pytest.raises(BadInputError, match="At the origin it is already Sun Jan 10, 6:30 AM CST"):
        plan_trip(replace(TRIP, departure_local=datetime(2027, 1, 10, 6, 19)), NOW)


def test_the_last_possible_departure(services):
    latest = datetime(2027, 1, 23, 17)     # 23:00 UTC, 49 hours before the forecast ends
    plan = plan_trip(replace(TRIP, departure_local=latest), NOW)
    assert not any("-" in cell["risk"] for cell in plan["heatmap"]["cells"])
    with pytest.raises(BadInputError, match="The latest we can plan is Sat Jan 23, 5:00 PM CST"):
        plan_trip(replace(TRIP, departure_local=latest + timedelta(minutes=1)), NOW)


def test_a_trip_that_outlasts_the_forecast(web):
    web.get(TOMTOM_ROUTES, json=tomtom_answer(route(100, 1.5), route(100, 1.4, lon=-90.6), route(100, 1.3, lon=-91.2)))
    with pytest.raises(BadInputError, match="would arrive after the forecast ends"):
        plan_trip(replace(TRIP, departure_local=datetime(2027, 1, 23, 12)), NOW)


def test_a_gap_in_the_forecast(services):
    services.weather = lambda lat, lon: {"wind": lambda hour: None if hour == 15 else 5}
    with pytest.raises(ForecastUnavailableError, match=r"Sun Jan 10, 9:00 AM CST, when you would reach mile 50"):
        plan_trip(TRIP, NOW)


def test_forecast_days_cover_the_heatmap(services, web):
    plan_trip(TRIP, NOW)
    # 14:00 UTC + 48 h + 1 h is in the third day after today
    assert {query(c.request)["forecast_days"] for c in web.calls if "open-meteo" in c.request.url} == {"3"}
    assert MAX_FORECAST_DAYS == 16
