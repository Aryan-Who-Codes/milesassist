"""Hourly forecasts from Open-Meteo.

Open-Meteo counts every location as one call (600 a minute, 10,000 a day on the free tier),
so nearby points share one 0.02 degree cell and answers are cached for an hour.

It counts by IP address, and on a free host the server shares its address with other people's apps, so
the day can be used up by strangers. Then the visitor's browser, which has an allowance of its own, asks
for the same forecasts and sends them with the trip. The rating always happens here.
"""
import math
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime

from django.core.cache import cache

from .errors import BadInputError, DailyLimitError, UpstreamError
from .forecast import Forecast
from .http import daily_limit_message, json_body, request

URL = "https://api.open-meteo.com/v1/forecast"
SERVICE = "weather service"
HOURLY = ("wind_speed_10m", "wind_gusts_10m", "rain", "showers", "snowfall")
CELL_DEGREES = 0.02            # about a mile. Wider cells moved a 44.6 mph checkpoint over the 45 mph limit
LOCATIONS_PER_REQUEST = 100
MAX_PARALLEL_REQUESTS = 4
TIMEOUT_S = 15
MAX_WAIT_S = 60                # two long trips can use up the limit per minute, then we wait for the next one
CACHE_SECONDS = 60 * 60
DAILY_LIMIT = 9_500            # stop a little before Open-Meteo does


def _cell(lat: float, lon: float) -> tuple[float, float]:
    return round(round(lat / CELL_DEGREES) * CELL_DEGREES, 2), round(round(lon / CELL_DEGREES) * CELL_DEGREES, 2)


def _today() -> str:
    return datetime.now(UTC).date().isoformat()


def _cache_key(cell: tuple, days: int) -> str:
    # Forecasts start today at 00:00 UTC, so yesterday's answer must not be reused after midnight.
    return f"forecast:{cell[0]}:{cell[1]}:{_today()}:{days}"


def _count_towards_daily_limit(locations: int) -> None:
    key = f"weather-calls:{_today()}"
    cache.add(key, 0, 24 * 3600)
    if cache.incr(key, locations) > DAILY_LIMIT:
        raise DailyLimitError(daily_limit_message(SERVICE))


def _to_forecast(hourly: dict) -> Forecast:
    # `rain` is only the steady kind; `showers` come on top
    rain = [None if None in (r, s) else r + s for r, s in zip(hourly["rain"], hourly["showers"], strict=True)]
    return Forecast(
        start=hourly["time"][0],
        wind=hourly["wind_speed_10m"],
        gust=hourly["wind_gusts_10m"],
        rain=rain,
        snow=hourly["snowfall"],
    )


def _query(days: int) -> dict:
    return {
        "hourly": ",".join(HOURLY),
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
        "timeformat": "unixtime",
        "timezone": "GMT",        # so every location has the same hours
        "forecast_days": days,
    }


def _fetch(cells: list, days: int) -> list[Forecast]:
    _count_towards_daily_limit(len(cells))
    resp = request(URL, service=SERVICE, timeout=TIMEOUT_S, max_wait_s=MAX_WAIT_S, params={
        "latitude": ",".join(f"{lat:.2f}" for lat, _ in cells),
        "longitude": ",".join(f"{lon:.2f}" for _, lon in cells),
        **_query(days),
    })
    if resp.status_code != 200:
        raise UpstreamError(f"The {SERVICE} could not handle the request (HTTP {resp.status_code}).")
    body = json_body(resp, SERVICE)
    places = [body] if isinstance(body, dict) else body   # a single location is not wrapped in a list
    try:
        forecasts = [_to_forecast(place["hourly"]) for place in places]
    except (KeyError, TypeError, IndexError, ValueError):
        raise UpstreamError(f"The {SERVICE} returned incomplete data.") from None
    if len(forecasts) != len(cells):
        raise UpstreamError(f"The {SERVICE} returned data for the wrong number of places.")

    # Cached per request: if another one fails, a retry doesn't pay for this one again.
    for cell, forecast in zip(cells, forecasts, strict=True):
        cache.set(_cache_key(cell, days), forecast, CACHE_SECONDS)
    return forecasts


def browser_request(locations: list, days: int, known: dict) -> dict:
    """What a browser has to ask Open-Meteo for, so that `read_browser_weather` gets every place that is missing."""
    cells = dict.fromkeys(_cell(lat, lon) for lat, lon in locations)
    return {
        "query": _query(days),
        "places": [cell for cell in cells if cell not in known and cache.get(_cache_key(cell, days)) is None],
    }


def _readable(value) -> bool:
    return value is None or (type(value) in (int, float) and math.isfinite(value) and 0 <= value < 1000)


def read_browser_weather(places: list) -> dict:
    """{cell: forecast} from what a browser sent. It is used for that one trip and never cached, so nobody
    can change the weather of somebody else."""
    known = {}
    try:
        for place in places:
            hourly = place["hourly"]
            values = [hourly[name] for name in HOURLY]
            start, hours = hourly["time"][0], len(hourly["time"])
            if type(start) is not int or any(len(column) != hours for column in values):
                raise ValueError
            if not all(_readable(value) for column in values for value in column):
                raise ValueError
            known[_cell(place["lat"], place["lon"])] = _to_forecast(hourly)
    except (KeyError, TypeError, IndexError, ValueError, OverflowError):
        raise BadInputError("The weather sent with this trip is not complete.") from None
    return known


def fetch_forecasts(locations: list, days: int, known: dict | None = None) -> list[Forecast]:
    """One forecast per (lat, lon), in the same order. `days` counts from today 00:00 UTC.
    `known` has the ones that came with the trip."""
    known = known or {}
    cells = [_cell(lat, lon) for lat, lon in locations]
    found = {cell: known.get(cell) or cache.get(_cache_key(cell, days)) for cell in dict.fromkeys(cells)}
    missing = [cell for cell, forecast in found.items() if forecast is None]
    batches = [missing[i:i + LOCATIONS_PER_REQUEST] for i in range(0, len(missing), LOCATIONS_PER_REQUEST)]
    if batches:
        with ThreadPoolExecutor(MAX_PARALLEL_REQUESTS) as pool:
            for batch, forecasts in zip(batches, pool.map(lambda b: _fetch(b, days), batches), strict=True):
                found.update(zip(batch, forecasts, strict=True))
    return [found[cell] for cell in cells]
