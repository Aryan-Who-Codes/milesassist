import os
import subprocess
import sys

import pytest
from django.conf import settings as django_settings
from rest_framework.test import APIClient

from trips.apps import tomtom_key_is_set
from trips.services import errors
from trips.services.geocoding import Place
from trips.services.truck_stops import TruckStop
from trips.throttles import PlansPerHour, PlansPerMinute, SearchesPerHour, SearchesPerMinute

TRIP = {
    "origin": {"label": "Chicago, IL", "lat": 41.88, "lon": -87.63},
    "destination": {"label": "Dallas, TX", "lat": 32.78, "lon": -96.8},
    "departure": "2027-01-10T08:00",
    "load_lb": 42_000,
}


@pytest.fixture
def client():
    return APIClient(raise_request_exception=False)


@pytest.fixture
def planned(monkeypatch):
    """Replaces the planner and collects the requests it gets."""
    requests = []
    monkeypatch.setattr("trips.views.plan_trip", lambda request: requests.append(request) or {"routes": []})
    return requests


def post(client, **changes):
    return client.post("/api/trips/plan/", {**TRIP, **changes}, format="json")


def test_a_valid_request(client, planned):
    assert post(client, interval_miles=10, empty_weight_lb=35_000).status_code == 200
    request = planned[0]
    assert (request.origin.label, request.destination.lat) == ("Chicago, IL", 32.78)
    assert request.departure_local.isoformat() == "2027-01-10T08:00:00"
    assert (request.load_lb, request.interval_miles, request.empty_weight_lb) == (42_000, 10, 35_000)


def test_defaults(client, planned):
    post(client)
    assert (planned[0].interval_miles, planned[0].empty_weight_lb) == (25, None)


@pytest.mark.parametrize("field, value", [
    ("origin", None),
    ("origin", {"label": "Nowhere", "lat": 91, "lon": 0}),
    ("origin", {"label": "Nowhere", "lat": "nan", "lon": 0}),
    ("origin", {"label": "Nowhere", "lat": True, "lon": 0}),
    ("origin", {"label": "\u200b\u202e", "lat": 40, "lon": -90}),
    ("origin", {"label": "x" * 201, "lat": 40, "lon": -90}),
    ("origin", "Chicago"),
    ("destination", {"label": "No position"}),
    ("departure", "tomorrow"),
    ("departure", "2027-02-30T08:00"),
    ("departure", "2027-01-10T08:00Z"),
    ("departure", "2027-01-10T08:00+05:30"),
    ("departure", "2027-01-10"),
    ("departure", "2027-W02-7"),
    ("departure", "9999-12-31T23:59"),
    ("departure", "x" * 5_000),
    ("departure", None),
    ("load_lb", -1),
    ("load_lb", 200_001),
    ("load_lb", "heavy"),
    ("load_lb", True),
    ("load_lb", None),
    ("load_lb", [42_000]),
    ("empty_weight_lb", -5),
    ("interval_miles", 15),
])
def test_invalid_fields_are_named(client, planned, field, value):
    response = post(client, **{field: value})
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "invalid_request"
    assert list(response.json()["error"]["details"]) == [field]
    assert planned == []


def test_labels_are_cleaned(client, planned):
    post(client, origin={"label": " Chicago,\n\t \u202eIL\x1b ", "lat": 41.88, "lon": -87.63})
    assert planned[0].origin.label == "Chicago, IL"


@pytest.mark.parametrize("body, status", [
    ('{"load_lb": NaN}', 400),
    ('{"load_lb": 1e999}', 400),
    ("[1, 2]", 400),
    ("[" * 9_000, 400),
    ('{"x": "' + "a" * 5_000_000 + '"}', 413),
])
def test_hostile_bodies_are_refused(client, planned, body, status):
    response = client.post("/api/trips/plan/", body, content_type="application/json")
    assert (response.status_code, response.json()["error"]["code"]) == (status, "invalid_request")
    assert planned == []


def test_the_browser_is_told_which_weather_to_send(client, monkeypatch):
    def fail(request):
        raise errors.WeatherNeededError("Used up.", {"query": {}, "places": [(40.0, -90.0)]})
    monkeypatch.setattr("trips.views.plan_trip", fail)
    response = post(client)
    assert response.status_code == 429
    assert response.json()["error"] == {
        "code": "weather_needed", "message": "Used up.", "details": {"query": {}, "places": [[40.0, -90.0]]},
    }


@pytest.mark.parametrize("error, status", [
    (errors.BadInputError, 400),
    (errors.NoRouteError, 422),
    (errors.ForecastUnavailableError, 422),
    (errors.RateLimitedError, 429),
    (errors.NotConfiguredError, 500),
    (errors.UpstreamError, 502),
    (errors.UpstreamAuthError, 502),
    (errors.UpstreamTimeoutError, 504),
])
def test_error_statuses(client, monkeypatch, error, status):
    def fail(request):
        raise error("What went wrong.")
    monkeypatch.setattr("trips.views.plan_trip", fail)
    response = post(client)
    assert response.status_code == status
    assert response.json() == {"error": {"code": error.code, "message": "What went wrong."}}


def test_a_bug_gives_json_without_details(client, monkeypatch):
    monkeypatch.setattr("trips.views.plan_trip", lambda request: 1 / 0)
    response = post(client)
    assert response.status_code == 500
    assert response.json()["error"]["code"] == "internal_error"
    assert "division" not in response.content.decode()


@pytest.mark.parametrize("body, content_type, status, code", [
    ("{", "application/json", 400, "invalid_request"),
    ("a=1", "text/plain", 415, "unsupported_media_type"),
])
def test_unreadable_requests(client, body, content_type, status, code):
    response = client.post("/api/trips/plan/", body, content_type=content_type)
    assert (response.status_code, response.json()["error"]["code"]) == (status, code)


def test_plan_needs_post(client):
    response = client.get("/api/trips/plan/")
    assert (response.status_code, response.json()["error"]["code"]) == (405, "method_not_allowed")


@pytest.mark.parametrize("limit, wait", [(PlansPerMinute, "60 seconds"), (PlansPerHour, "60 minutes")])
def test_plans_are_limited_per_visitor(client, planned, monkeypatch, limit, wait):
    monkeypatch.setattr(limit, "timer", lambda self: 1_000_000)
    monkeypatch.setattr(limit, "rate", f"3/{limit.rate.split('/')[1]}")
    assert [post(client).status_code for _ in range(3)] == [200] * 3
    blocked = post(client)
    assert blocked.status_code == 429
    assert blocked.json()["error"] == {
        "code": "rate_limited", "message": f"That was a lot of requests. Please try again in {wait}.",
    }
    # a made-up address doesn't get around it
    assert client.post("/api/trips/plan/", TRIP, format="json", HTTP_X_FORWARDED_FOR="1.2.3.4").status_code == 429


def test_place_search(client, monkeypatch):
    monkeypatch.setattr("trips.views.search_places", lambda text: [Place(text, 1.0, 2.0, "UTC")])
    response = client.get("/api/places/", {"q": "Dallas"})
    assert response.json() == {"results": [{"title": "Dallas", "lat": 1.0, "lon": 2.0, "timezone": "UTC"}]}


@pytest.mark.parametrize("limit", [SearchesPerMinute, SearchesPerHour])
def test_searches_are_limited_per_visitor(client, monkeypatch, limit):
    monkeypatch.setattr("trips.views.search_places", lambda text: [])
    monkeypatch.setattr(limit, "rate", f"3/{limit.rate.split('/')[1]}")
    assert [client.get("/api/places/", {"q": "Dallas"}).status_code for _ in range(4)] == [200, 200, 200, 429]


def test_truck_stops(client, monkeypatch):
    monkeypatch.setattr("trips.views.truck_stops_near", lambda lat, lon: [TruckStop("Pilot", "Cheyenne, WY", lat, lon)])
    response = client.get("/api/truck-stops/", {"lat": "41.1", "lon": "-104.7"})
    assert response.json() == {"results": [{"name": "Pilot", "town": "Cheyenne, WY", "lat": 41.1, "lon": -104.7}]}
    for wrong in ({}, {"lat": "95", "lon": "0"}, {"lat": "nan", "lon": "0"}):
        assert client.get("/api/truck-stops/", wrong).status_code == 400


def test_health(client):
    assert client.get("/api/health/").json() == {"status": "ok"}


def test_only_our_frontend_may_call_the_api(client, settings):
    settings.CORS_ALLOWED_ORIGINS = ["https://app.example.com"]
    ours = client.get("/api/health/", HTTP_ORIGIN="https://app.example.com")
    other = client.get("/api/health/", HTTP_ORIGIN="https://evil.example.com")
    assert ours["Access-Control-Allow-Origin"] == "https://app.example.com"
    assert "Access-Control-Allow-Origin" not in other


def test_the_server_check_reports_a_missing_key(settings):
    assert tomtom_key_is_set(None) == []
    settings.TOMTOM_API_KEY = ""
    assert [error.id for error in tomtom_key_is_set(None)] == ["trips.E001"]


def test_production_does_not_start_without_a_secret_key():
    env = {**os.environ, "DJANGO_DEBUG": "0", "DJANGO_SECRET_KEY": ""}
    started = subprocess.run(
        [sys.executable, "-c", "import config.settings"],
        env=env, cwd=django_settings.BASE_DIR, capture_output=True, text=True,
    )
    assert started.returncode != 0
    assert "Set DJANGO_SECRET_KEY" in started.stderr
