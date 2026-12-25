"""Place search with the TomTom Geocoding API. It has no as-you-type mode, so cut-off words can miss."""
import hashlib
from dataclasses import dataclass

from django.conf import settings
from django.core.cache import cache

from .errors import BadInputError, NotConfiguredError
from .http import json_body, request
from .text import clean_text
from .timeutil import timezone_at

URL = "https://api.tomtom.com/maps/orbis/places/geocode"
SERVICE = "place search"
MIN_QUERY_LENGTH = 3
MAX_QUERY_LENGTH = 120
MAX_RESULTS = 5
TIMEOUT_S = 8
CACHE_SECONDS = 24 * 3600


@dataclass(frozen=True)
class Place:
    title: str
    lat: float
    lon: float
    timezone: str


def _to_place(result: dict) -> Place | None:
    try:
        lon, lat = result["position"]["coordinates"]   # GeoJSON order
        return Place(result["title"], lat, lon, timezone_at(lat, lon))
    except (KeyError, TypeError, ValueError):
        return None


def search_places(query: str) -> list[Place]:
    text = clean_text(query)[:MAX_QUERY_LENGTH].strip()
    if sum(map(str.isalnum, text)) < MIN_QUERY_LENGTH:   # "???" would only cost a call
        raise BadInputError(f"Type at least {MIN_QUERY_LENGTH} letters or digits to search for a place.")
    if not settings.TOMTOM_API_KEY:
        raise NotConfiguredError("The server has no TomTom API key.")

    cache_key = "places:" + hashlib.sha1(f"{text.lower()}|{settings.GEOCODE_COUNTRIES}".encode()).hexdigest()
    places = cache.get(cache_key)
    if places is not None:
        return places

    resp = request(
        URL, service=SERVICE, timeout=TIMEOUT_S,
        params={"query": text, "maxResults": MAX_RESULTS, "countryCodesIso2": settings.GEOCODE_COUNTRIES},
        headers={
            "TomTom-Api-Key": settings.TOMTOM_API_KEY,
            "TomTom-Api-Version": "2",
            "Attributes": "results.title,results.position",
        },
    )
    if resp.status_code != 200:
        raise BadInputError("We could not search for that text. Try a different spelling.")
    # TomTom sometimes lists the same place twice
    found = (_to_place(result) for result in json_body(resp, SERVICE).get("results", []))
    places = list({(p.title, round(p.lat, 2), round(p.lon, 2)): p for p in found if p}.values())
    cache.set(cache_key, places, CACHE_SECONDS)
    return places
