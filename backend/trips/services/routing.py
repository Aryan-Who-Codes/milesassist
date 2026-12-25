"""Truck routes from the TomTom Routing API.

If TomTom suggests fewer than 3, we search for more: past a point on each side of the first route,
and the shortest one. If there are still fewer than 3 different routes, `note` says so.
"""
import hashlib
import logging
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import UTC, datetime

import numpy as np
from django.conf import settings
from django.core.cache import caches

from .errors import ApiError, BadInputError, NoRouteError, NotConfiguredError, UpstreamError
from .geometry import beside_the_middle, doubled_back_m, is_same_road
from .http import json_body, request

log = logging.getLogger(__name__)

BASE_URL = "https://api.tomtom.com/routing/1/calculateRoute"
SERVICE = "routing service"
WANTED_ROUTES = 3
SIDE_SHARE = 0.15                 # how far beside the route, as a share of its length
SIDE_MIN_M, SIDE_MAX_M = 2_000, 80_000
MAX_DOUBLED_BACK_M = 5_000        # an extra route that goes into a dead end and out again is not a real choice
LB_TO_KG = 0.45359237
ABROAD = {"CAN": "Canada", "MEX": "Mexico"}   # both ends of a trip are in the US, but the fastest road may not stay there
# Many fleets limit their trucks to 65-70 mph. Without a top speed TomTom lets one average 72 mph for 1,100 miles, and a truck
# that arrives too early also gets the weather of the wrong hour.
TOP_SPEED_KMH = 109   # 68 mph
CACHE_SECONDS = 10 * 60           # so changing only the checkpoint interval doesn't call TomTom again
# The slowest possible plan has to fit in the 180 s the browser waits: 2 tries of 30 s here,
# 20 s for extra routes, then up to 75 s for the weather (a minute for its rate limit, 15 s to answer).
TIMEOUT_S = 30
EXTRA_TIMEOUT_S = 20


@dataclass(frozen=True)
class RouteOption:
    line: np.ndarray            # (lat, lon) rows, the full detail
    progress: np.ndarray        # (metres, seconds) rows, counted from the start
    distance_m: float
    duration_s: float
    extra: bool = False         # true if TomTom didn't suggest it and we searched for it
    abroad: tuple[str, ...] = ()   # the other countries it goes through


@dataclass(frozen=True)
class RoutesResult:
    routes: list[RouteOption]
    note: str | None = None     # set when there are fewer than 3


def lb_to_kg(pounds: float) -> int:
    return round(pounds * LB_TO_KG)


def _abroad(sections: list[dict]) -> tuple[str, ...]:
    codes = {section.get("countryCode") for section in sections}
    return tuple(name for code, name in ABROAD.items() if code in codes)


def _to_route(raw: dict, extra: bool) -> RouteOption:
    try:
        return RouteOption(
            line=np.array([(p["latitude"], p["longitude"]) for leg in raw["legs"] for p in leg["points"]]),
            progress=np.array([(p["distanceInMeters"], p["travelTimeInSeconds"]) for p in raw["progress"]], dtype=float),
            distance_m=raw["summary"]["lengthInMeters"],
            duration_s=raw["summary"]["travelTimeInSeconds"],
            extra=extra,
            abroad=_abroad(raw.get("sections", [])),
        )
    except (KeyError, TypeError):
        raise UpstreamError(f"The {SERVICE} sent a route without the detail we need.") from None


def _rejection(resp) -> ApiError:
    detail = json_body(resp, SERVICE).get("detailedError") or {}
    code, message = detail.get("code", ""), detail.get("message", "").lower()
    if code == "NO_ROUTE_FOUND":
        return NoRouteError("There is no truck route between these two places. Check that both can be reached by road.")
    if code == "MAP_MATCHING_FAILURE":
        place = next((end for end in ("origin", "destination") if end in message), "place")
        return NoRouteError(f"The {place} is not close enough to a road a truck can use. Pick a nearby town or address.")
    return BadInputError(f"The {SERVICE} could not use this request ({code or 'no reason given'}).")


def _ask(stops, depart_at, weight_kg, *, alternatives=0, route_type="fastest", extra=False, **options) -> list[RouteOption]:
    params = {
        "key": settings.TOMTOM_API_KEY,
        "travelMode": "truck",
        "vehicleCommercial": "true",
        "vehicleMaxSpeed": TOP_SPEED_KMH,
        "routeType": route_type,
        "maxAlternatives": alternatives,
        "departAt": f"{depart_at.astimezone(UTC):%Y-%m-%dT%H:%M:%SZ}",
        "extendedRouteRepresentation": ["distance", "travelTime"],   # gives `progress`
        "sectionType": "country",
    }
    if weight_kg:
        params["vehicleWeight"] = weight_kg
    path = ":".join(f"{lat:.6f},{lon:.6f}" for lat, lon in stops)
    resp = request(f"{BASE_URL}/{path}/json", service=SERVICE, params=params, **options)
    if resp.status_code != 200:
        raise _rejection(resp)
    return [_to_route(raw, extra) for raw in json_body(resp, SERVICE).get("routes", [])]


def _extra_routes(origin, destination, first: RouteOption, depart_at, weight_kg) -> list[RouteOption]:
    """Routes past a point on either side of the first one, and the shortest one. The fastest comes first."""
    offset = min(max(SIDE_SHARE * first.distance_m, SIDE_MIN_M), SIDE_MAX_M)
    searches = [([origin, side, destination], "fastest") for side in beside_the_middle(first.line, offset)]
    searches.append(([origin, destination], "shortest"))

    def ask(search):
        stops, route_type = search
        try:
            return _ask(stops, depart_at, weight_kg, route_type=route_type, extra=True, timeout=EXTRA_TIMEOUT_S, retries=0)
        except ApiError as exc:   # the routes we have are enough to go on with
            log.info("no extra route: %s", exc.code)
            return []

    with ThreadPoolExecutor(len(searches)) as pool:
        found = [route for routes in pool.map(ask, searches) for route in routes]
    found = [route for route in found if doubled_back_m(route.line) < MAX_DOUBLED_BACK_M]
    return sorted(found, key=lambda route: route.duration_s)


def _find_routes(origin, destination, depart_at, weight_kg) -> RoutesResult:
    routes = _ask([origin, destination], depart_at, weight_kg, alternatives=WANTED_ROUTES - 1, timeout=TIMEOUT_S)
    if not routes:
        raise NoRouteError("There is no truck route between these two places. Check that both can be reached by road.")
    if len(routes) < WANTED_ROUTES:
        for extra in _extra_routes(origin, destination, routes[0], depart_at, weight_kg):
            if not any(is_same_road(extra.line, route.line) for route in routes):
                routes.append(extra)
    routes = routes[:WANTED_ROUTES]
    if len(routes) == WANTED_ROUTES:
        return RoutesResult(routes)
    found = "one truck route" if len(routes) == 1 else f"{len(routes)} different truck routes"
    return RoutesResult(routes, f"We could only find {found} for this trip.")


def fetch_routes(origin, destination, *, depart_at: datetime, vehicle_weight_kg=None) -> RoutesResult:
    if not settings.TOMTOM_API_KEY:
        raise NotConfiguredError("The server has no TomTom API key.")
    # Routes barely change within a quarter of an hour
    quarter = int(depart_at.timestamp() // 900)
    key = "|".join(f"{x:.5f}" for x in (*origin, *destination)) + f"|{quarter}|{vehicle_weight_kg}"
    cache, cache_key = caches["routes"], hashlib.sha1(key.encode()).hexdigest()
    result = cache.get(cache_key)
    if result is None:
        result = _find_routes(origin, destination, depart_at, vehicle_weight_kg)
        cache.set(cache_key, result, CACHE_SECONDS)
    return result
