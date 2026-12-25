"""plan_trip() takes a validated request and returns the JSON the map needs."""
import logging
import math
import time
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime, timedelta

import numpy as np

from .corridor import HEATMAP_HOURS, choose_cells, forecast_points, risk_by_hour
from .errors import ApiError, BadInputError, DailyLimitError, ForecastUnavailableError, WeatherNeededError
from .forecast import Forecast, NoForecastError
from .geometry import M_PER_MILE, distance_m, simplify
from .recommendation import RouteScore, recommend
from .risk import Risk, explain, rate
from .routing import RouteOption, fetch_routes, lb_to_kg
from .sampling import Checkpoint, build_checkpoints
from .summary import RouteRisk, summarize
from .timeutil import departure_to_utc, format_duration, format_moment, timezone_at
from .weather import browser_request, fetch_forecasts

log = logging.getLogger(__name__)

MAX_FORECAST_DAYS = 16
PAST_GRACE = timedelta(minutes=10)
MIN_TRIP_M = 500
DRAWING_TOLERANCE_M = 50
ROUTE_IDS = "ABC"


@dataclass(frozen=True)
class Stop:
    label: str
    lat: float
    lon: float


@dataclass(frozen=True)
class PlanRequest:
    origin: Stop
    destination: Stop
    departure_local: datetime          # clock time at the origin
    load_lb: float
    interval_miles: int
    empty_weight_lb: float | None = None
    weather: dict = field(default_factory=dict)   # {cell: forecast}, when the browser had to fetch it


@dataclass(frozen=True)
class Trip:
    """What every step needs to know about the trip."""
    departure: datetime                # UTC
    timezone: str                      # at the origin
    load_lb: float


def _iso(moment: datetime) -> str:
    return f"{moment:%Y-%m-%dT%H:%M:%SZ}"


def _check_departure(trip: Trip, now: datetime, midnight: datetime) -> None:
    if trip.departure < now - PAST_GRACE:
        raise BadInputError(
            f"That departure is in the past. At the origin it is already {format_moment(now, trip.timezone)}."
        )
    latest = midnight + timedelta(days=MAX_FORECAST_DAYS, hours=-HEATMAP_HOURS - 1)
    if trip.departure > latest:
        raise BadInputError(
            f"That departure is too far ahead for the forecast. The latest we can plan is {format_moment(latest, trip.timezone)}."
        )


def _forecast_days(trip: Trip, longest_s: float, midnight: datetime) -> int:
    """How many days of forecast, counted from today 00:00 UTC, cover the heatmap and every arrival."""
    seconds = max(HEATMAP_HOURS * 3600, longest_s) + 3600
    days = math.ceil((trip.departure + timedelta(seconds=seconds) - midnight) / timedelta(days=1))
    if days > MAX_FORECAST_DAYS:
        raise BadInputError(
            f"This trip takes about {format_duration(longest_s)}, so it would arrive after the forecast ends. "
            "Choose an earlier departure."
        )
    return days


def _fetch_weather(checkpoints_by_route: list, cells: list, cell_degrees: float, days: int, known: dict) -> tuple:
    """Forecasts for every checkpoint, grouped by route, and for every heatmap cell.

    If only the heatmap part fails, the driver still gets the routes and their risks.
    `known` is the weather that came with the trip.
    """
    checkpoints = [c for route in checkpoints_by_route for c in route]
    stops, points = [(c.lat, c.lon) for c in checkpoints], forecast_points(cells, cell_degrees, checkpoints)
    try:
        forecasts = iter(fetch_forecasts(stops, days, known))
        by_route = [[next(forecasts) for _ in route] for route in checkpoints_by_route]
        try:
            # after the checkpoints, so the ones that both need come from the cache
            return by_route, fetch_forecasts(points, days, known)
        except DailyLimitError:
            raise
        except ApiError as exc:
            log.warning("no heatmap for this plan: %s", exc.code)
            return by_route, None
    except DailyLimitError as exc:
        raise WeatherNeededError(exc.message, browser_request(stops + points, days, known)) from None


def _checkpoint_json(checkpoint: Checkpoint, forecast: Forecast, trip: Trip) -> tuple[dict, Risk]:
    arrival = trip.departure + timedelta(seconds=round(checkpoint.seconds))
    try:
        conditions = forecast.at(arrival.timestamp())
    except NoForecastError:
        raise ForecastUnavailableError(
            f"There is no forecast yet for {format_moment(arrival, trip.timezone)}, when you would reach "
            f"mile {checkpoint.mile:.0f}. Try an earlier departure."
        ) from None
    rating = rate(conditions, trip.load_lb)
    return {
        "mile": round(checkpoint.mile, 1),
        "lat": round(checkpoint.lat, 5),
        "lon": round(checkpoint.lon, 5),
        "eta_utc": _iso(arrival),
        **asdict(conditions),
        "risk": rating.risk.key,
        "reason": explain(rating, conditions),
        "from_mile": round(checkpoint.from_mile, 1),
        "to_mile": round(checkpoint.to_mile, 1),
    }, rating.risk


def _route_json(route: RouteOption, risk: RouteRisk, checkpoints: list, trip: Trip) -> dict:
    drawn = simplify(route.line, DRAWING_TOLERANCE_M)
    return {
        "extra": route.extra,
        "abroad": list(route.abroad),
        "distance_miles": round(route.distance_m / M_PER_MILE, 1),
        "duration_seconds": route.duration_s,
        "duration_label": format_duration(route.duration_s),
        "arrival_utc": _iso(trip.departure + timedelta(seconds=route.duration_s)),
        "miles_by_risk": {level.key: round(miles, 2) for level, miles in risk.miles.items()},
        "average_risk": round(risk.average, 2),
        "worst_risk": risk.worst.key,
        "line": np.round(drawn[:, ::-1], 5).tolist(),   # [lon, lat], the order maps use
        "checkpoints": checkpoints,
    }


def _heatmap_json(cell_degrees: float, cells: list, forecasts: list, trip: Trip) -> dict:
    out = []
    for (lat, lon), forecast in zip(cells, forecasts, strict=True):
        risk, cause = risk_by_hour(forecast, trip.departure.timestamp(), trip.load_lb)
        out.append({"lat": lat, "lon": lon, "risk": risk, "cause": cause})
    return {"cell_degrees": cell_degrees, "hours": HEATMAP_HOURS, "cells": out}


def plan_trip(request: PlanRequest, now: datetime | None = None) -> dict:
    started = time.monotonic()
    now = now or datetime.now(UTC)
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
    origin, destination = ((stop.lat, stop.lon) for stop in (request.origin, request.destination))
    if distance_m(np.array(origin), np.array(destination)) < MIN_TRIP_M:
        raise BadInputError("Origin and destination are the same place. Pick two different places.")

    zone = timezone_at(*origin)
    trip = Trip(departure_to_utc(request.departure_local, zone), zone, request.load_lb)
    _check_departure(trip, now, midnight)

    # Only send a truck weight if the driver gave the empty weight. We don't guess it.
    weight_kg = None
    if request.empty_weight_lb is not None:
        weight_kg = lb_to_kg(request.load_lb + request.empty_weight_lb)
    found = fetch_routes(origin, destination, depart_at=trip.departure, vehicle_weight_kg=weight_kg)

    checkpoints_by_route = [build_checkpoints(r.line, r.progress, request.interval_miles) for r in found.routes]
    cell_degrees, cells = choose_cells([r.line for r in found.routes])
    days = _forecast_days(trip, max(r.duration_s for r in found.routes), midnight)
    forecasts_by_route, cell_forecasts = _fetch_weather(checkpoints_by_route, cells, cell_degrees, days, request.weather)

    routes, scores = [], []
    for route_id, route, checkpoints, forecasts in zip(
        ROUTE_IDS, found.routes, checkpoints_by_route, forecasts_by_route, strict=False,   # there can be fewer than 3
    ):
        rated = [_checkpoint_json(c, forecast, trip) for c, forecast in zip(checkpoints, forecasts, strict=True)]
        risk = summarize((level, c.to_mile - c.from_mile) for (_, level), c in zip(rated, checkpoints, strict=True))
        label = f"Route {route_id}"
        scores.append(RouteScore(label, risk, route.duration_s))
        routes.append({"id": route_id, "label": label, **_route_json(route, risk, [data for data, _ in rated], trip)})

    best = recommend(scores)
    log.info("planned %d routes, %d checkpoints, %d cells in %.1f s",
             len(routes), sum(map(len, checkpoints_by_route)), len(cells), time.monotonic() - started)
    return {
        "generated_at": _iso(now),
        "departure_utc": _iso(trip.departure),
        "origin": {**asdict(request.origin), "timezone": zone},
        "destination": {**asdict(request.destination), "timezone": timezone_at(*destination)},
        "routes": [{**routes[i], "recommended": i == best.order[0], "fastest": i == best.fastest} for i in best.order],
        "routes_note": found.note,
        "recommendation": {"reason": best.reason, "trade_off": best.trade_off, "do_not_travel": best.do_not_travel},
        "heatmap": _heatmap_json(cell_degrees, cells, cell_forecasts, trip) if cell_forecasts else None,
    }
