"""Builders for made-up roads, forecasts and service answers."""
import re
from datetime import UTC, datetime
from urllib.parse import parse_qs, urlparse

import numpy as np

from trips.services.forecast import Forecast
from trips.services.geometry import M_PER_DEGREE, M_PER_MILE
from trips.services.routing import RouteOption

TOMTOM_ROUTES = re.compile(r"https://api\.tomtom\.com/routing/.*")
TOMTOM_PLACES = re.compile(r"https://api\.tomtom\.com/maps/orbis/places/.*")
OPEN_METEO = re.compile(r"https://api\.open-meteo\.com/.*")


def utc(*args) -> datetime:
    return datetime(*args, tzinfo=UTC)


def road(miles, lat=40.0, lon=-90.0, points=None):
    """A straight road to the north."""
    lats = np.linspace(lat, lat + miles * M_PER_MILE / M_PER_DEGREE, points or int(miles) + 2)
    return np.column_stack([lats, np.full(len(lats), lon)])


def progress(*legs):
    """TomTom's (metres, seconds) rows, for legs given as (miles, mph)."""
    rows = [(0.0, 0.0)]
    for miles, mph in legs:
        metres, seconds = rows[-1]
        rows.append((metres + miles * M_PER_MILE, seconds + miles / mph * 3600))
    return np.array(rows)


def route(miles, mph=50, lon=-90.0) -> RouteOption:
    steps = progress((miles, mph))
    return RouteOption(road(miles, lon=lon), steps, float(steps[-1, 0]), round(steps[-1, 1]))


def tomtom_answer(*routes: RouteOption) -> dict:
    return {"routes": [{
        "summary": {"lengthInMeters": round(r.distance_m), "travelTimeInSeconds": r.duration_s},
        "legs": [{"points": [{"latitude": lat, "longitude": lon} for lat, lon in r.line.tolist()]}],
        "progress": [{"distanceInMeters": m, "travelTimeInSeconds": s} for m, s in r.progress.tolist()],
    } for r in routes]}


def tomtom_error(code, message="") -> dict:
    return {"detailedError": {"code": code, "message": message}}


def _series(value, hours) -> list:
    """The same value every hour, or a function of the hour."""
    return [value(hour) if callable(value) else value for hour in range(hours)]


def forecast(start: datetime, hours=96, wind=5.0, gust=8.0, rain=0.0, snow=0.0) -> Forecast:
    return Forecast(int(start.timestamp()), *(_series(v, hours) for v in (wind, gust, rain, snow)))


def open_meteo_place(start: datetime, hours=72, wind=5.0, gust=8.0, rain=0.0, showers=0.0, snow=0.0) -> dict:
    first = int(start.timestamp())
    return {"hourly": {
        "time": [first + 3600 * hour for hour in range(hours)],
        "wind_speed_10m": _series(wind, hours),
        "wind_gusts_10m": _series(gust, hours),
        "rain": _series(rain, hours),
        "showers": _series(showers, hours),
        "snowfall": _series(snow, hours),
    }}


def query(request) -> dict:
    """The query string of a recorded request, with single values unpacked."""
    return {k: v[0] if len(v) == 1 else v for k, v in parse_qs(urlparse(request.url).query).items()}
