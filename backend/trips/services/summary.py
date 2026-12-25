"""Adds a route's checkpoints up into miles per risk level and an average risk."""
from collections.abc import Iterable
from dataclasses import dataclass

from .risk import Risk


@dataclass(frozen=True)
class RouteRisk:
    miles: dict[Risk, float]     # every level is present, maybe with 0
    average: float               # weighted by miles, 0 = Low, 4 = No Travel
    worst: Risk


def summarize(stretches: Iterable[tuple[Risk, float]]) -> RouteRisk:
    """`stretches` has one (risk, miles) pair per checkpoint."""
    miles = dict.fromkeys(Risk, 0.0)
    for risk, stretch in stretches:
        miles[risk] += stretch
    total = sum(miles.values())
    average = sum(risk * m for risk, m in miles.items()) / total if total else 0.0
    return RouteRisk(miles, average, max((r for r, m in miles.items() if m > 0), default=Risk.LOW))
