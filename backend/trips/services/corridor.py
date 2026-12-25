"""Heatmap data: grid cells around the routes, each with its risk for hours 0-48.

A grid, not MapLibre's heatmap layer: that one shows how dense points are, so many mild
points close together would look worse than one severe one.
"""
import math

import numpy as np

from .forecast import Forecast, NoForecastError
from .geometry import M_PER_DEGREE, distance_m, resample
from .risk import rate

HEATMAP_HOURS = 48
# Short trips get small cells, a 1,000 mile trip gets 0.4 degrees (about 28 miles).
CELL_SIZES_DEG = (0.1, 0.2, 0.3, 0.4, 0.6, 0.8, 1.2, 1.6)
MAX_CELLS = 250          # a cell can cost one weather call, and there are only 10,000 a day
BUFFER_M = 24_000        # about 15 miles each side of a route
SAMPLE_STEP_M = 8_000


def cells_near(samples, cell_deg: float):
    """Centres of the grid cells the road runs through or that lie within BUFFER_M of it."""
    reach = BUFFER_M / (cell_deg * M_PER_DEGREE)
    rows = math.ceil(reach)
    cols = math.ceil(reach / math.cos(math.radians(np.abs(samples[:, 0]).max())))   # narrower further north
    around = np.array([(i, j) for i in range(-rows, rows + 1) for j in range(-cols, cols + 1)])

    cells = np.floor(samples / cell_deg)[:, None] + around   # for every sample, the block of cells around it
    near = distance_m((cells + 0.5) * cell_deg, samples[:, None]) <= BUFFER_M
    near |= (around == 0).all(axis=1)                         # the sample's own cell, however big it is
    return (np.unique(cells[near], axis=0) + 0.5) * cell_deg


def choose_cells(lines) -> tuple:
    """The smallest cells that stay under MAX_CELLS. Returns (cell size, [(lat, lon) of each centre])."""
    samples = np.concatenate([resample(line, SAMPLE_STEP_M) for line in lines])
    for cell_deg in CELL_SIZES_DEG:
        centres = cells_near(samples, cell_deg)
        if len(centres) <= MAX_CELLS:
            break
    return cell_deg, np.round(centres, 4).tolist()


def forecast_points(cells, cell_deg: float, checkpoints) -> list:
    """Where to read the weather of each cell: at a checkpoint inside it, or else in the middle.

    The checkpoint forecasts are there already, so this saves about half of the heatmap's calls.
    """
    def cell_of(lat, lon):
        return math.floor(lat / cell_deg), math.floor(lon / cell_deg)

    on_the_road = {cell_of(c.lat, c.lon): (c.lat, c.lon) for c in checkpoints}
    return [on_the_road.get(cell_of(lat, lon), (lat, lon)) for lat, lon in cells]


def risk_by_hour(forecast: Forecast, departure_ts: float, load_lb: float) -> tuple[str, str]:
    """One character per hour from the departure: the risk (0-4) and what causes it (w, r or s).

    '-' means there is no forecast, or nothing to blame because the risk is Low."""
    risks, causes = "", ""
    for hour in range(HEATMAP_HOURS + 1):
        try:
            rating = rate(forecast.at(departure_ts + 3600 * hour), load_lb)
            risks += str(int(rating.risk))
            causes += rating.cause[:1] or "-"
        except NoForecastError:
            risks += "-"
            causes += "-"
    return risks, causes
