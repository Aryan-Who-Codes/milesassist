import numpy as np
import pytest

from trips.services.corridor import (
    BUFFER_M,
    CELL_SIZES_DEG,
    HEATMAP_HOURS,
    MAX_CELLS,
    choose_cells,
    forecast_points,
    risk_by_hour,
)
from trips.services.geometry import distance_m
from trips.services.sampling import Checkpoint

from .helpers import forecast, road, utc

DEPARTURE = utc(2027, 1, 10, 12)


@pytest.mark.parametrize("miles", [5, 100, 400, 1000, 2000])
@pytest.mark.parametrize("roads", [1, 6])     # more road makes bigger cells
def test_there_is_a_cell_under_every_part_of_the_road(miles, roads):
    line = road(miles, lat=25)
    size, centres = choose_cells([line, *(road(miles, lat=25, lon=-100 - 4 * i) for i in range(roads - 1))])
    assert len(centres) <= MAX_CELLS
    for point in line[::10]:
        assert np.abs(np.array(centres) - point).max(axis=1).min() <= size / 2 + 1e-3


def test_cells_reach_about_15_miles_to_each_side():
    line = road(100)
    size, centres = choose_cells([line])
    assert size == CELL_SIZES_DEG[0]
    from_road = [distance_m(np.array(centre), line).min() for centre in centres]
    assert 0.7 * BUFFER_M < max(from_road) <= BUFFER_M * 1.05


def test_longer_trips_get_bigger_cells():
    sizes = [choose_cells([road(miles, lat=25)])[0] for miles in (100, 600, 2000)]
    assert sizes == sorted(set(sizes))


def test_routes_that_overlap_share_cells():
    line = road(100)
    assert choose_cells([line, line]) == choose_cells([line])


def test_a_cell_uses_the_checkpoint_inside_it():
    checkpoint = Checkpoint(mile=0, lat=40.02, lon=-90.01, seconds=0, from_mile=0, to_mile=5)
    cells = [(40.05, -90.05), (40.05, -90.15), (40.15, -90.05)]   # 0.1 degree cells, the first one holds the checkpoint
    assert forecast_points(cells, 0.1, [checkpoint]) == [(40.02, -90.01), (40.05, -90.15), (40.15, -90.05)]


def test_one_character_per_hour_from_the_departure():
    # forecasts start at midnight, the truck leaves at 12:00, and it snows in the hour that ends at 17:00
    snow_at_5pm = forecast(utc(2027, 1, 10), snow=lambda hour: 2.5 if hour == 17 else 0)
    risks, causes = risk_by_hour(snow_at_5pm, DEPARTURE.timestamp(), load_lb=0)
    assert risks == "00000" + "3" + "0" * (HEATMAP_HOURS - 5)
    assert causes == "-----" + "s" + "-" * (HEATMAP_HOURS - 5)


def test_the_heatmap_uses_the_load_rules():
    windy = forecast(DEPARTURE, wind=40, gust=50)
    assert risk_by_hour(windy, DEPARTURE.timestamp(), load_lb=40_000)[0] == "2" * 49
    assert risk_by_hour(windy, DEPARTURE.timestamp(), load_lb=40_001)[0] == "3" * 49


def test_hours_without_a_forecast_are_dashes():
    ends_early = forecast(DEPARTURE, hours=25, wind=30)
    risks, causes = risk_by_hour(ends_early, DEPARTURE.timestamp(), load_lb=0)
    assert risks == "1" * 25 + "-" * 24
    assert causes == "w" * 25 + "-" * 24
