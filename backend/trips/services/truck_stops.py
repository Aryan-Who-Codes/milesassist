"""Truck stops around a point, for the break a driver has to take. From the TomTom Nearby Search."""
import logging
from dataclasses import dataclass

from django.conf import settings
from django.core.cache import cache

from .errors import NotConfiguredError, UpstreamError
from .http import json_body, request

log = logging.getLogger(__name__)

URL = "https://api.tomtom.com/maps/orbis/places/nearbySearch/.json"
SERVICE = "truck stop search"
TRUCK_STOP = "7358"      # TomTom's category. Its "rest areas" (7395) include benches in a park
RADIUS_M = 40_000        # the last 50 miles before the break, when the point is in the middle of them
MAX_RESULTS = 50
TIMEOUT_S = 8
CACHE_SECONDS = 24 * 3600


@dataclass(frozen=True)
class TruckStop:
    name: str
    town: str
    lat: float
    lon: float


def _to_stop(result: dict) -> TruckStop | None:
    try:
        address, position = result["address"], result["position"]
        town = ", ".join(filter(None, [address.get("municipality"), address.get("countrySubdivisionCode")]))
        return TruckStop(result["poi"]["name"], town, position["lat"], position["lon"])
    except (KeyError, TypeError, AttributeError):
        return None


def truck_stops_near(lat: float, lon: float) -> list[TruckStop]:
    if not settings.TOMTOM_API_KEY:
        raise NotConfiguredError("The server has no TomTom API key.")
    lat, lon = round(lat, 2), round(lon, 2)   # about half a mile, so the same trip an hour later needs no new call
    cache_key = f"truck-stops:{lat}:{lon}"
    stops = cache.get(cache_key)
    if stops is not None:
        return stops

    resp = request(
        URL, service=SERVICE, timeout=TIMEOUT_S,
        params={
            "key": settings.TOMTOM_API_KEY, "apiVersion": 1, "lat": lat, "lon": lon, "radius": RADIUS_M,
            "categorySet": TRUCK_STOP, "countrySet": "US", "limit": MAX_RESULTS,
        },
    )
    if resp.status_code != 200:
        log.warning("%s returned HTTP %d", SERVICE, resp.status_code)
        raise UpstreamError(f"The {SERVICE} is having problems (HTTP {resp.status_code}).")
    stops = [stop for stop in map(_to_stop, json_body(resp, SERVICE).get("results", [])) if stop]
    cache.set(cache_key, stops, CACHE_SECONDS)
    return stops
