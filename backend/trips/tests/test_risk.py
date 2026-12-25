import pytest

from trips.services.forecast import Conditions
from trips.services.risk import Risk, explain, rain_risk, rate, snow_risk, wind_risk

LOW, MODERATE, HIGH, SEVERE, NO_TRAVEL = Risk


def weather(wind=0.0, rain=0.0, snow=0.0):
    return Conditions(wind_mph=wind, gust_mph=wind, rain_in_hr=rain, snow_in_hr=snow)


@pytest.mark.parametrize("mph, expected", [
    (0, LOW), (24.9, LOW),
    (25, MODERATE), (34.6, MODERATE),
    (35, HIGH), (44.9, HIGH),
    (45, SEVERE), (54.9, SEVERE),
    (55, NO_TRAVEL), (80, NO_TRAVEL),
])
def test_wind(mph, expected):
    assert wind_risk(mph) == expected


@pytest.mark.parametrize("in_hr, expected", [
    (0, LOW), (0.099, LOW),
    (0.10, MODERATE), (0.249, MODERATE),
    (0.25, HIGH), (0.499, HIGH),
    (0.50, SEVERE), (1.00, SEVERE),
    (1.001, NO_TRAVEL),
])
def test_rain(in_hr, expected):
    assert rain_risk(in_hr) == expected


@pytest.mark.parametrize("in_hr, expected", [
    (0, LOW), (0.499, LOW),
    (0.5, MODERATE), (0.999, MODERATE),
    (1.0, HIGH), (1.999, HIGH),
    (2.0, SEVERE), (3.0, SEVERE),
    (3.001, NO_TRAVEL),
])
def test_snow(in_hr, expected):
    assert snow_risk(in_hr) == expected


@pytest.mark.parametrize("mph, load_lb, expected", [
    (55, 0, NO_TRAVEL), (55, 80_000, NO_TRAVEL),
    (45, 30_000, SEVERE), (45, 30_001, NO_TRAVEL), (54.9, 30_001, NO_TRAVEL),
    (35, 40_000, HIGH), (35, 40_001, SEVERE), (44.9, 40_001, SEVERE),
    (34.9, 80_000, MODERATE),   # no load rule below 35 mph
])
def test_load_rules(mph, load_lb, expected):
    assert wind_risk(mph, load_lb) == expected


@pytest.mark.parametrize("now, load_lb, risk, cause", [
    (weather(), 0, LOW, ""),
    (weather(wind=10, rain=0.3, snow=0.6), 0, HIGH, "rain"),
    (weather(wind=30, rain=0.05, snow=2.5), 0, SEVERE, "snow"),
    (weather(wind=40, rain=0.3), 45_000, SEVERE, "wind"),   # raised by the load
    (weather(wind=40, rain=1.5), 45_000, NO_TRAVEL, "rain"),
    (weather(wind=30, rain=0.2), 0, MODERATE, "wind"),      # a tie goes to wind
])
def test_the_worst_of_the_three_counts(now, load_lb, risk, cause):
    rating = rate(now, load_lb)
    assert (rating.risk, rating.cause) == (risk, cause)


@pytest.mark.parametrize("now, load_lb, text", [
    (weather(), 0, "Wind, rain and snow are all below Moderate"),
    (weather(wind=40), 0, "Wind 40 mph is High"),
    (weather(wind=40), 45_000, "Wind 40 mph is High, raised to Severe because the load is over 40,000 lb"),
    (weather(wind=47), 35_000, "Wind 47 mph is Severe, raised to No Travel because the load is over 30,000 lb"),
    (weather(wind=60), 0, "Wind 60 mph is No Travel for any load"),
    (weather(rain=0.354), 0, "Rain 0.354 in/hr is High"),
    (weather(snow=1.1), 0, "Snow 1.1 in/hr is High"),
])
def test_explanations(now, load_lb, text):
    assert explain(rate(now, load_lb), now) == text


def test_names():
    assert [r.key for r in Risk] == ["low", "moderate", "high", "severe", "no_travel"]
    assert [r.label for r in Risk] == ["Low", "Moderate", "High", "Severe", "No Travel"]
