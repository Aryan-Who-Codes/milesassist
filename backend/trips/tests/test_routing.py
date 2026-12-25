import json
from dataclasses import replace
from urllib.parse import unquote

import numpy as np
import pytest
import requests

from trips.services.errors import BadInputError, NoRouteError, NotConfiguredError, UpstreamError
from trips.services.routing import fetch_routes, lb_to_kg

from .helpers import TOMTOM_ROUTES, query, route, tomtom_answer, tomtom_error, utc

START, END = (40.0, -90.0), (41.45, -90.0)
DEPARTURE = utc(2027, 1, 10, 14)

MAIN, WEST, EAST, SHORT = route(100, 60), route(110, 60, lon=-90.5), route(120, 60, lon=-89.5), route(98, 56, lon=-90.2)


def fetch(**options):
    return fetch_routes(START, END, depart_at=DEPARTURE, **options)


def only_one_suggestion(web, west=WEST, east=EAST, shortest=SHORT):
    """TomTom suggests MAIN and nothing else. The other arguments are what our own three searches find."""
    def answer(request):
        stops = unquote(request.url).split("/calculateRoute/")[1].split("/json")[0].split(":")
        found = MAIN
        if query(request)["routeType"] == "shortest":
            found = shortest
        elif len(stops) == 3:
            found = west if float(stops[1].split(",")[1]) < -90 else east
        return 200, {}, json.dumps(tomtom_answer(found))

    web.add_callback("GET", TOMTOM_ROUTES, answer)


def test_three_routes(web):
    web.get(TOMTOM_ROUTES, json=tomtom_answer(MAIN, WEST, EAST))
    result = fetch(vehicle_weight_kg=20_000)
    assert [r.duration_s for r in result.routes] == [MAIN.duration_s, WEST.duration_s, EAST.duration_s]
    assert result.routes[0].line.tolist() == MAIN.line.tolist()
    assert result.note is None and not any(r.extra for r in result.routes)

    assert "/40.000000,-90.000000:41.450000,-90.000000/json" in web.calls[0].request.url
    assert query(web.calls[0].request) == {
        "key": "test-key-123", "travelMode": "truck", "vehicleCommercial": "true", "vehicleMaxSpeed": "109",
        "routeType": "fastest", "maxAlternatives": "2", "sectionType": "country",
        "departAt": "2027-01-10T14:00:00Z", "extendedRouteRepresentation": ["distance", "travelTime"],
        "vehicleWeight": "20000",
    }


def test_a_route_through_another_country_says_so(web):
    # Buffalo to Detroit: the fastest road goes through Canada
    answer = tomtom_answer(MAIN, WEST, EAST)
    answer["routes"][0]["sections"] = [{"sectionType": "COUNTRY", "countryCode": code} for code in ("USA", "CAN", "USA")]
    answer["routes"][1]["sections"] = [{"sectionType": "COUNTRY", "countryCode": "USA"}]
    web.get(TOMTOM_ROUTES, json=answer)
    assert [r.abroad for r in fetch().routes] == [("Canada",), (), ()]


def test_no_weight_is_sent_unless_we_know_it(web):
    web.get(TOMTOM_ROUTES, json=tomtom_answer(MAIN, WEST, EAST))
    fetch()
    assert "vehicleWeight" not in query(web.calls[0].request)


def test_we_search_for_missing_routes_and_take_the_fastest(web):
    only_one_suggestion(web)
    result = fetch()
    assert [r.duration_s for r in result.routes] == [MAIN.duration_s, SHORT.duration_s, WEST.duration_s]
    assert [r.extra for r in result.routes] == [False, True, True]
    assert result.note is None
    assert len(web.calls) == 4


def test_an_extra_route_on_the_same_road_is_dropped(web):
    only_one_suggestion(web, west=MAIN, shortest=MAIN)
    result = fetch()
    assert [r.duration_s for r in result.routes] == [MAIN.duration_s, EAST.duration_s]
    assert result.note == "We could only find 2 different truck routes for this trip."


def test_an_extra_route_into_a_dead_end_and_back_is_dropped(web):
    out = route(60, 60, lon=-90.5)
    dead_end = replace(out, line=np.concatenate([out.line, out.line[::-1]]))
    only_one_suggestion(web, west=dead_end)
    assert [r.duration_s for r in fetch().routes] == [MAIN.duration_s, SHORT.duration_s, EAST.duration_s]


@pytest.mark.parametrize("failure", [{"body": requests.Timeout()}, {"status": 500}, {"status": 429}])
def test_one_route_is_enough_when_the_search_fails(web, failure):
    web.get(TOMTOM_ROUTES, json=tomtom_answer(MAIN))
    web.get(TOMTOM_ROUTES, **failure)
    result = fetch()
    assert len(result.routes) == 1
    assert result.note == "We could only find one truck route for this trip."


@pytest.mark.parametrize("answer, error, message", [
    (tomtom_error("NO_ROUTE_FOUND"), NoRouteError, "no truck route between these two places"),
    (tomtom_error("MAP_MATCHING_FAILURE", "Engine error: Destination (1, 2) too far from nearest existing road"),
     NoRouteError, "The destination is not close enough to a road"),
    (tomtom_error("CANNOT_RESTORE_BASEROUTE"), BadInputError, "CANNOT_RESTORE_BASEROUTE"),
    ({}, BadInputError, "no reason given"),
])
def test_rejections(web, answer, error, message):
    web.get(TOMTOM_ROUTES, status=400, json=answer)
    with pytest.raises(error, match=message):
        fetch()


def test_an_empty_answer_is_no_route(web):
    web.get(TOMTOM_ROUTES, json={"routes": []})
    with pytest.raises(NoRouteError):
        fetch()


def test_a_route_without_progress(web):
    web.get(TOMTOM_ROUTES, json={"routes": [{"summary": {}, "legs": []}]})
    with pytest.raises(UpstreamError, match="without the detail we need"):
        fetch()


def test_the_same_trip_is_cached_for_a_quarter_of_an_hour(web):
    web.get(TOMTOM_ROUTES, json=tomtom_answer(MAIN, WEST, EAST))
    fetch()
    fetch_routes(START, END, depart_at=utc(2027, 1, 10, 14, 14))
    assert len(web.calls) == 1
    fetch_routes(START, END, depart_at=utc(2027, 1, 10, 14, 15))
    fetch(vehicle_weight_kg=20_000)
    assert len(web.calls) == 3


def test_no_key(web, settings):
    settings.TOMTOM_API_KEY = ""
    with pytest.raises(NotConfiguredError):
        fetch()
    assert len(web.calls) == 0


def test_lb_to_kg():
    assert lb_to_kg(80_000) == 36_287


def test_the_truck_has_a_top_speed(web):
    only_one_suggestion(web)
    fetch()
    assert {query(call.request)["vehicleMaxSpeed"] for call in web.calls} == {"109"}   # km/h, also for our own searches
