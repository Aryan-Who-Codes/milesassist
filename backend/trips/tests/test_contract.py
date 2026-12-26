"""The frontend has its own copy of the API's field names and limits. This compares the two."""
import re
from dataclasses import asdict
from pathlib import Path

import pytest

from trips.serializers import MAX_WEIGHT_LB, PlanRequestSerializer
from trips.services import risk
from trips.services.geocoding import MIN_QUERY_LENGTH, Place
from trips.services.planner import plan_trip
from trips.services.sampling import ALLOWED_INTERVALS
from trips.services.truck_stops import TruckStop

from .test_planner import NOW, TRIP, services  # noqa: F401 (services is a fixture)

FRONTEND = Path(__file__).resolve().parents[3] / "frontend" / "src"


def read(name) -> str:
    return (FRONTEND / name).read_text(encoding="utf-8")


@pytest.fixture(scope="module")
def types() -> dict[str, set]:
    """{"Plan": {"generated_at", "routes", ...}, ...}"""
    interfaces = re.findall(r"export interface (\w+) \{\n(.*?)\n\}", read("api/types.ts"), re.S)
    return {name: set(re.findall(r"^  (\w+)\??:", body, re.M)) for name, body in interfaces}


def test_the_answer_has_the_fields_the_frontend_expects(types, services):  # noqa: F811
    plan = plan_trip(TRIP, NOW)
    route = plan["routes"][0]
    parts = {
        "Plan": plan,
        "Stop": plan["origin"],
        "Route": route,
        "Checkpoint": route["checkpoints"][0],
        "Recommendation": plan["recommendation"],
        "Heatmap": plan["heatmap"],
        "HeatmapCell": plan["heatmap"]["cells"][0],
        "Place": asdict(Place("Dallas, TX", 32.8, -96.8, "America/Chicago")),
        "TruckStop": asdict(TruckStop("Pilot", "Cheyenne, WY", 41.1, -104.7)),
    }
    assert {name: set(part) for name, part in parts.items()} == {name: types[name] for name in parts}


def test_the_request_has_the_fields_the_backend_expects(types):
    assert types["PlanRequest"] | {"weather"} == set(PlanRequestSerializer().fields)   # the client adds it when needed


def test_the_risk_rules_are_the_same():
    """The page shows them, so they must not drift apart from the ones that rate."""
    text = read("lib/limits.ts")

    def numbers(name):
        return [float(n.replace("_", "")) for n in re.findall(r"[\d._]+", re.search(rf"const {name} = (.+)", text)[1])]

    def starts(bands, *above):
        return [*(limit for limit, _ in reversed(bands)), *above]

    assert numbers("WIND_MPH") == starts(risk.WIND_MPH)
    assert numbers("RAIN_IN_HR") == starts(risk.RAIN_IN_HR, risk.RAIN_NO_TRAVEL_ABOVE)
    assert numbers("SNOW_IN_HR") == starts(risk.SNOW_IN_HR, risk.SNOW_NO_TRAVEL_ABOVE)
    assert numbers("NO_TRAVEL_LOAD_LB") == [risk.NO_TRAVEL_LOAD_LB]
    assert numbers("SEVERE_LOAD_LB") == [risk.SEVERE_LOAD_LB]


def test_the_limits_are_the_same():
    assert f"MAX_WEIGHT_LB = {MAX_WEIGHT_LB:_} " in read("lib/validate.ts")
    assert f"MIN_SEARCH_CHARS = {MIN_QUERY_LENGTH} " in read("hooks/usePlaceSearch.ts")
    assert f"Interval = {' | '.join(map(str, ALLOWED_INTERVALS))}\n" in read("api/types.ts")
