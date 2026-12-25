import pytest

from trips.services.geometry import M_PER_DEGREE, M_PER_MILE
from trips.services.risk import Risk
from trips.services.sampling import build_checkpoints
from trips.services.summary import summarize

from .helpers import progress, road


def checkpoints(miles, interval):
    return build_checkpoints(road(miles), progress((miles, 50)), interval)


@pytest.mark.parametrize("miles, interval, expected", [
    (100, 50, [0, 50, 100]),
    (100, 25, [0, 25, 50, 75, 100]),
    (100, 10, [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]),
    (105, 25, [0, 25, 50, 75, 100, 105]),
    (100.2, 25, [0, 25, 50, 75, 100.2]),   # 100 is too close to the end
    (8, 25, [0, 8]),                       # shorter than the interval
])
def test_spacing(miles, interval, expected):
    assert [c.mile for c in checkpoints(miles, interval)] == pytest.approx(expected)


def test_arrival_times_follow_the_route_not_an_average_speed():
    slow_then_fast = progress((50, 25), (50, 75))
    seconds = [c.seconds for c in build_checkpoints(road(100), slow_then_fast, 25)]
    assert seconds == pytest.approx([0, 3600, 7200, 8400, 9600])


def test_positions_are_on_the_road():
    for line in (road(100), road(100, points=2)):   # also between two far apart points
        for c in build_checkpoints(line, progress((100, 50)), 25):
            assert c.lat == pytest.approx(40 + c.mile * M_PER_MILE / M_PER_DEGREE, abs=1e-6)
            assert c.lon == pytest.approx(-90)


def test_the_line_may_be_a_little_shorter_than_tomtoms_distance():
    end = build_checkpoints(road(99.9), progress((100, 50)), 50)[-1]
    assert (end.mile, end.lat) == (pytest.approx(100), pytest.approx(road(99.9)[-1, 0]))


def test_a_longer_distance_is_spread_over_the_whole_line():
    middle = build_checkpoints(road(90), progress((100, 50)), 50)[1]
    assert (middle.mile, middle.lat) == (50, pytest.approx(road(90)[:, 0].mean()))


def test_each_checkpoint_covers_the_road_halfway_to_its_neighbours():
    # checkpoints at mile 0, 25, 50 and 60
    assert [(c.from_mile, c.to_mile) for c in checkpoints(60, 25)] == [
        (0, 12.5), (12.5, 37.5), (37.5, pytest.approx(55)), (pytest.approx(55), pytest.approx(60)),
    ]


@pytest.mark.parametrize("miles", [8, 33.3, 100, 1000.7])
@pytest.mark.parametrize("interval", [10, 25, 50])
def test_risk_miles_add_up_to_the_distance(miles, interval):
    points = checkpoints(miles, interval)
    assert points[0].from_mile == 0
    assert all(a.to_mile == b.from_mile for a, b in zip(points, points[1:], strict=False))
    summary = summarize((Risk(i % 5), c.to_mile - c.from_mile) for i, c in enumerate(points))
    assert sum(summary.miles.values()) == pytest.approx(miles)


def test_summary():
    summary = summarize([(Risk.LOW, 50), (Risk.SEVERE, 30), (Risk.LOW, 20)])
    assert summary.miles == {Risk.LOW: 70, Risk.MODERATE: 0, Risk.HIGH: 0, Risk.SEVERE: 30, Risk.NO_TRAVEL: 0}
    assert summary.average == pytest.approx(0.9)   # 30% of the miles at level 3
    assert summary.worst == Risk.SEVERE
