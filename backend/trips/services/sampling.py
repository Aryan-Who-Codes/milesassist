"""Cuts a route into checkpoints."""
from dataclasses import dataclass

import numpy as np

from .geometry import M_PER_MILE, cumulative_m, points_along

ALLOWED_INTERVALS = (10, 25, 50)   # miles
DEFAULT_INTERVAL = 25
# A checkpoint this close to the end is skipped, because the end is a checkpoint too.
MERGE_WITH_END_MILES = 0.5


@dataclass(frozen=True)
class Checkpoint:
    mile: float
    lat: float
    lon: float
    seconds: float       # driving time from the start, without breaks
    from_mile: float     # the stretch of road this checkpoint stands for
    to_mile: float


def build_checkpoints(line, progress, interval_miles) -> list[Checkpoint]:
    """`line` is the road as (lat, lon) rows, `progress` is TomTom's (metres, seconds) from the start."""
    total_m = progress[-1, 0]
    total = total_m / M_PER_MILE
    between = np.arange(interval_miles, total - MERGE_WITH_END_MILES, interval_miles)
    miles = np.concatenate([[0], between, [total]])
    metres = miles * M_PER_MILE

    seconds = np.interp(metres, progress[:, 0], progress[:, 1])
    # The drawn line and TomTom's own distance differ slightly, so scale one onto the other.
    positions = points_along(line, metres * cumulative_m(line)[-1] / total_m)
    # Each checkpoint covers the road halfway to its neighbours.
    edges = np.concatenate([[0], (miles[:-1] + miles[1:]) / 2, [total]])

    rows = np.column_stack([miles, positions, seconds, edges[:-1], edges[1:]]).tolist()
    return [Checkpoint(*row) for row in rows]
