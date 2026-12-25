"""Weather risk rules from the assessment PDF.

The PDF table has gaps and overlaps (34.6 mph, 0.25 in/hr listed twice), so these are
continuous ranges: a value on a boundary goes to the higher level.
"""
from dataclasses import dataclass
from enum import IntEnum

from .forecast import Conditions


class Risk(IntEnum):
    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4

    @property
    def key(self) -> str:
        return self.name.lower()

    @property
    def label(self) -> str:
        return self.name.replace("_", " ").title()


# (lower bound, level), highest first
WIND_MPH = ((55, Risk.NO_TRAVEL), (45, Risk.SEVERE), (35, Risk.HIGH), (25, Risk.MODERATE))
RAIN_IN_HR = ((0.50, Risk.SEVERE), (0.25, Risk.HIGH), (0.10, Risk.MODERATE))
SNOW_IN_HR = ((2.0, Risk.SEVERE), (1.0, Risk.HIGH), (0.5, Risk.MODERATE))

# The PDF writes these two as ">1.00" and ">3.0", so exactly 1.00 or 3.0 is still Severe.
RAIN_NO_TRAVEL_ABOVE = 1.00
SNOW_NO_TRAVEL_ABOVE = 3.0

# Load rules: "over" means strictly more than
NO_TRAVEL_LOAD_LB = 30_000   # with Severe wind (45-54 mph)
SEVERE_LOAD_LB = 40_000      # with High wind (35-44 mph)


def _level(value: float, bands) -> Risk:
    for lower, risk in bands:
        if value >= lower:
            return risk
    return Risk.LOW


def rain_risk(in_hr: float) -> Risk:
    return Risk.NO_TRAVEL if in_hr > RAIN_NO_TRAVEL_ABOVE else _level(in_hr, RAIN_IN_HR)


def snow_risk(in_hr: float) -> Risk:
    return Risk.NO_TRAVEL if in_hr > SNOW_NO_TRAVEL_ABOVE else _level(in_hr, SNOW_IN_HR)


def wind_risk(mph: float, load_lb: float = 0) -> Risk:
    risk = _level(mph, WIND_MPH)
    if risk == Risk.SEVERE and load_lb > NO_TRAVEL_LOAD_LB:
        return Risk.NO_TRAVEL
    if risk == Risk.HIGH and load_lb > SEVERE_LOAD_LB:
        return Risk.SEVERE
    return risk


@dataclass(frozen=True)
class Rating:
    risk: Risk
    cause: str   # "wind", "rain" or "snow", empty when everything is Low


def rate(now: Conditions, load_lb: float) -> Rating:
    """The worst of wind (with the load rules), rain and snow."""
    risk, cause = wind_risk(now.wind_mph, load_lb), "wind"
    for other, name in ((rain_risk(now.rain_in_hr), "rain"), (snow_risk(now.snow_in_hr), "snow")):
        if other > risk:
            risk, cause = other, name
    return Rating(risk, cause if risk > Risk.LOW else "")


def explain(rating: Rating, now: Conditions) -> str:
    """Why a checkpoint got its rating, in words."""
    label = rating.risk.label
    if rating.cause == "rain":
        return f"Rain {now.rain_in_hr:g} in/hr is {label}"
    if rating.cause == "snow":
        return f"Snow {now.snow_in_hr:g} in/hr is {label}"
    if rating.cause == "wind":
        without_load = wind_risk(now.wind_mph)
        if rating.risk > without_load:
            limit = NO_TRAVEL_LOAD_LB if without_load == Risk.SEVERE else SEVERE_LOAD_LB
            return (f"Wind {now.wind_mph:g} mph is {without_load.label}, "
                    f"raised to {label} because the load is over {limit:,} lb")
        return f"Wind {now.wind_mph:g} mph is {label}" + (" for any load" if rating.risk == Risk.NO_TRAVEL else "")
    return "Wind, rain and snow are all below Moderate"
