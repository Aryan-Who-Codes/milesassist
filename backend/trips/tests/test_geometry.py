import time

import numpy as np
import pytest

from trips.services.geometry import (
    M_PER_DEGREE,
    beside_the_middle,
    cumulative_m,
    distance_m,
    doubled_back_m,
    is_same_road,
    points_along,
    resample,
    simplify,
)

from .helpers import road


def moved_east(line, metres, where=slice(None)):
    out = line.copy()
    out[where, 1] += metres / (M_PER_DEGREE * np.cos(np.radians(line[where, 0])))
    return out


def test_distance():
    assert distance_m(np.array([40, -90]), np.array([41, -90])) == pytest.approx(111_195, abs=5)
    chicago, dallas = np.array([41.8832, -87.6324]), np.array([32.7780, -96.7962])
    assert distance_m(chicago, dallas) / 1609.344 == pytest.approx(802, abs=3)


def test_points_along():
    line = np.array([[40.0, -90.0], [42.0, -90.0]])
    middle = cumulative_m(line)[-1] / 2
    assert points_along(line, [0, middle, 9e9]).tolist() == [[40, -90], [pytest.approx(41), -90], [42, -90]]


def test_resample_keeps_both_ends():
    line = road(10, points=3)
    even = resample(line, 1000)
    assert even[0].tolist() == pytest.approx(line[0]) and even[-1].tolist() == pytest.approx(line[-1])
    gaps = distance_m(even[:-1], even[1:])
    assert gaps.max() <= 1000 and gaps.max() - gaps.min() < 1


def test_simplify_straight_road():
    assert len(simplify(road(50, points=200), 50)) == 2


def test_simplify_keeps_corners_and_dead_ends():
    north = road(10, points=50)
    there_and_back = np.concatenate([north, north[::-1]])   # ends where it started
    assert simplify(there_and_back, 50).tolist() == [north[0].tolist(), north[-1].tolist(), north[0].tolist()]


def test_simplify_stays_close_to_a_winding_road():
    lats = np.linspace(40, 54, 15_000)
    winding = np.column_stack([lats, -90 + 0.05 * np.sin(lats * 9) + 0.002 * np.sin(lats * 400)])
    started = time.perf_counter()
    simple = simplify(winding, 50)
    assert time.perf_counter() - started < 2
    assert 100 < len(simple) < 5000
    dense = resample(simple, 40)
    assert max(distance_m(point, dense).min() for point in winding[::300]) < 50 + 25


def test_same_road():
    line = road(60)
    assert is_same_road(line, road(60, points=300))
    assert is_same_road(line, moved_east(line, 200))
    assert not is_same_road(line, moved_east(line, 5000))


def test_a_bypass_makes_it_a_different_road():
    line = road(120)
    assert not is_same_road(line, moved_east(line, 8000, where=slice(45, 70)))


def test_a_side_trip_does_not_make_it_a_different_road():
    line = road(100)
    loop = np.array([line[50] + step for step in ([0, 0.4], [0.2, 0.4], [0.2, 0.1])])   # away and back to the same place
    longer = np.concatenate([line[:51], loop, line[50:]])
    assert cumulative_m(longer)[-1] > 1.4 * cumulative_m(line)[-1]
    assert is_same_road(line, longer) and is_same_road(longer, line)


def test_beside_the_middle():
    line = road(100)
    middle = points_along(line, [cumulative_m(line)[-1] / 2])[0]
    one, other = beside_the_middle(line, 24_000)
    assert distance_m(one, middle) == pytest.approx(24_000, rel=0.01)
    assert distance_m(other, middle) == pytest.approx(24_000, rel=0.01)
    assert (one[1] - middle[1]) * (other[1] - middle[1]) < 0   # one on each side


def test_a_dead_end_doubles_back():
    main = road(100)
    side = np.column_stack([np.full(20, main[50, 0]), np.linspace(-90, -89.8, 20)])      # about 10 miles east
    into_and_out = np.concatenate([main[:51], side, moved_north(side[::-1], 60), main[50:]])
    assert doubled_back_m(into_and_out) == pytest.approx(10.6 * 1609, rel=0.1)
    assert doubled_back_m(main) == 0


def test_a_crossing_or_a_tight_bend_does_not():
    loop = np.array([[40, -90], [41, -90], [41, -89], [40.5, -89], [40.5, -91]])          # crosses itself
    bend = np.array([[40, -90], [40.01, -90], [40.01, -89.998], [40, -89.998], [39.5, -89]])
    assert doubled_back_m(loop) < 1000
    assert doubled_back_m(bend) < 2500


def test_a_coast_to_coast_road_is_checked_quickly():
    lons = np.linspace(-122, -74, 40_000)
    started = time.perf_counter()
    assert doubled_back_m(np.column_stack([40 + np.sin(lons), lons])) == 0
    assert time.perf_counter() - started < 2


def moved_north(line, metres):
    return line + [metres / M_PER_DEGREE, 0]
