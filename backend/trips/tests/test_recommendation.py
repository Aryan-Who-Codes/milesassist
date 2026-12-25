import random

import pytest

from trips.services.recommendation import RouteScore, recommend
from trips.services.risk import Risk
from trips.services.summary import summarize


def score(name, hours=10.0, low=0, moderate=0, high=0, severe=0, no_travel=0):
    miles = zip(Risk, (low, moderate, high, severe, no_travel), strict=True)
    return RouteScore(f"Route {name}", summarize(miles), hours * 3600)


@pytest.mark.parametrize("safer, faster, why", [
    (score("A", 20, severe=100), score("B", 5, low=99, no_travel=1),
     "has fewer No Travel miles (0) than Route B (1 more)"),
    (score("A", 20, high=100), score("B", 5, low=90, severe=10),
     "has fewer Severe miles (0) than Route B (10 more)"),
    (score("A", 20, moderate=100), score("B", 5, low=90, high=10),
     "has fewer High miles (0) than Route B (10 more)"),
    (score("A", 20, low=100), score("B", 5, low=50, moderate=50),
     "is Low all the way, unlike Route B (50 Moderate miles)"),
])
def test_each_step_beats_the_ones_after_it(safer, faster, why):
    for routes in ([safer, faster], [faster, safer]):
        result = recommend(routes)
        assert routes[result.order[0]] is safer
        assert routes[result.fastest] is faster
        assert result.reason == f"Route A {why}."
        assert result.trade_off == "It takes 15 h 0 min longer than the fastest route (Route B)."


def test_time_decides_when_the_weather_is_exactly_the_same():
    result = recommend([score("A", 12, low=90, moderate=10), score("B", 10, low=90, moderate=10)])
    assert result.order == [1, 0]
    assert result.reason == "Route B is equally safe but faster (10 h 0 min, against 12 h 0 min on Route A)."
    assert result.trade_off == ""


def test_a_small_difference_in_risk_beats_a_much_faster_route():
    # Denver to Salt Lake City on December 25: 25 Moderate miles on the fastest route
    a, b = score("A", 7.6, low=510, moderate=25), score("B", 8, low=526)
    result = recommend([a, b])
    assert result.order == [1, 0]
    assert result.reason == "Route B is Low all the way, unlike Route A (25 Moderate miles)."
    assert result.trade_off == "It takes 24 min longer than the fastest route (Route A)."


def test_a_difference_too_small_for_two_decimals_still_counts_and_is_shown():
    result = recommend([score("A", 12, low=1000, moderate=1), score("B", 5, low=1000, moderate=2)])
    assert result.order == [0, 1]
    assert result.reason == "Route A has a lower average risk (0.001) than Route B (0.001 more)."


def test_a_longer_route_that_wins_with_the_same_risky_miles_says_so():
    # Buffalo to Detroit on December 25: the same windy start on every road
    result = recommend([score("A", 4.9, low=251, moderate=12.5), score("B", 5.9, low=352, moderate=12.5)])
    assert result.order == [1, 0]   # the rule of the assessment
    assert result.reason == (
        "Route B has a lower average risk (0.03) than Route A (0.02 more). "
        "The risky miles are the same, the average is only lower because Route B is longer."
    )


def test_noise_from_adding_decimals_is_a_tie():
    # 0.1 + 0.2 is 0.30000000000000004 for a computer
    assert recommend([score("A", 12, low=9, high=0.3), score("B", 10, low=9, high=0.1 + 0.2)]).order == [1, 0]


def test_the_reason_covers_every_other_route():
    result = recommend([score("A", 10, low=70, severe=30), score("B", 11, low=100), score("C", 13, low=100)])
    assert result.order == [1, 2, 0]
    assert result.reason == (
        "Route B has fewer Severe miles (0) than Route A (30 more). Route C is Low too, but slower (13 h 0 min)."
    )


def test_a_low_route_beats_a_moderate_one_and_a_slower_low_one():
    result = recommend([score("A", 7, low=90, moderate=10), score("B", 8, low=100), score("C", 9, low=100)])
    assert result.reason == (
        "Route B is Low all the way, unlike Route A (10 Moderate miles). "
        "Route C is Low too, but slower (9 h 0 min)."
    )


def test_two_routes_can_lose_on_the_same_thing():
    result = recommend([score("A", low=100), score("B", low=80, high=20), score("C", low=95, high=5)])
    assert result.order == [0, 2, 1]
    assert result.reason == "Route A has fewer High miles (0) than Route C (5 more) and Route B (20 more)."


def test_the_average_is_shown_when_no_route_is_low_all_the_way():
    result = recommend([score("A", low=90, moderate=10), score("B", low=80, moderate=20)])
    assert result.reason == "Route A has a lower average risk (0.10) than Route B (0.10 more)."


def test_less_than_one_moderate_mile_is_not_called_zero():
    result = recommend([score("A", low=100), score("B", low=100, moderate=0.2)])
    assert result.reason == "Route A is Low all the way, unlike Route B (1 Moderate mile)."


def test_a_fraction_of_a_mile_counts_and_is_shown():
    result = recommend([score("A", 12, low=90, severe=10.2), score("B", 10, low=90, severe=10.4)])
    assert result.order == [0, 1]
    assert result.reason == "Route A has fewer Severe miles (10.2) than Route B (0.2 more)."


def test_a_short_bad_stretch_still_counts():
    assert recommend([score("A", 10, low=100, no_travel=0.2), score("B", 20, severe=100)]).order == [1, 0]


def test_when_every_route_is_no_travel():
    result = recommend([score("A", low=50, no_travel=50), score("B", low=80, no_travel=20)])
    assert result.do_not_travel
    assert result.order == [1, 0]
    assert result.reason == (
        "Every route has No Travel weather. Route B has fewer No Travel miles (20) than Route A (30 more)."
    )


def test_no_travel_routes_are_never_called_safe():
    result = recommend([score("A", 12, low=50, no_travel=50), score("B", 10, low=50, no_travel=50)])
    assert result.reason == (
        "Every route has No Travel weather. "
        "Route B has the same weather risk but is faster (10 h 0 min, against 12 h 0 min on Route A)."
    )


def test_do_not_travel_is_off_when_one_route_is_open():
    assert not recommend([score("A", no_travel=100), score("B", 30, severe=100)]).do_not_travel


def test_one_route():
    result = recommend([score("A", low=100)])
    assert (result.order, result.fastest, result.trade_off) == ([0], 0, "")
    assert result.reason == "It is the only route we found."


def test_identical_routes():
    result = recommend([score("A", low=100), score("B", low=100)])
    assert (result.order, result.reason) == ([0, 1], "The routes are equal on weather and time.")


def test_the_input_order_does_not_change_the_winner():
    dice = random.Random(7)
    for _ in range(300):
        routes = [
            score(name, dice.uniform(8, 12), low=100, moderate=dice.uniform(0, 60), high=dice.choice([0, 0, 5]))
            for name in "ABC"
        ]
        winner = routes[recommend(routes).order[0]]
        dice.shuffle(routes)
        assert routes[recommend(routes).order[0]] is winner


def test_the_extra_time_matches_the_drive_times_on_the_cards():
    # 7 h 58 min 20 s and 7 h 33 min 40 s are 24 min 40 s apart, but read as 7 h 58 min and 7 h 34 min
    slower, faster = score("A", hours=28_700 / 3600, low=100), score("B", hours=27_220 / 3600, high=100)
    assert recommend([slower, faster]).trade_off == "It takes 24 min longer than the fastest route (Route B)."
