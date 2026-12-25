"""Geometry on lines, given as arrays with one (lat, lon) row per point."""
import math

import numpy as np

M_PER_MILE = 1609.344
EARTH_RADIUS_M = 6_371_000
M_PER_DEGREE = EARTH_RADIUS_M * math.pi / 180   # of latitude


def distance_m(a, b):
    """Great-circle distance between two points, or between matching rows of two arrays."""
    lat1, lon1 = np.radians(a[..., 0]), np.radians(a[..., 1])
    lat2, lon2 = np.radians(b[..., 0]), np.radians(b[..., 1])
    h = np.sin((lat2 - lat1) / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin((lon2 - lon1) / 2) ** 2
    return 2 * EARTH_RADIUS_M * np.arcsin(np.sqrt(h))


def cumulative_m(line):
    """Distance from the start of the line to each of its points."""
    return np.concatenate([[0.0], np.cumsum(distance_m(line[:-1], line[1:]))])


def points_along(line, metres):
    """The positions `metres` along the line."""
    so_far = cumulative_m(line)
    return np.column_stack([np.interp(metres, so_far, line[:, 0]), np.interp(metres, so_far, line[:, 1])])


def resample(line, step_m):
    """The same line with a point at least every `step_m`, both ends included."""
    total = cumulative_m(line)[-1]
    return points_along(line, np.linspace(0, total, math.ceil(total / step_m) + 1))


def simplify(line, tolerance_m):
    """Ramer-Douglas-Peucker: keeps only the points that matter for the shape. For drawing, not for maths."""
    # flat x/y in metres is accurate enough here
    xy = line[:, ::-1] * M_PER_DEGREE * [math.cos(math.radians(line[:, 0].mean())), 1]
    keep = np.zeros(len(line), dtype=bool)
    keep[[0, -1]] = True
    stack = [(0, len(line) - 1)]
    while stack:
        first, last = stack.pop()
        if last - first < 2:
            continue
        chord, between = xy[last] - xy[first], xy[first + 1:last] - xy[first]
        nearest = np.clip(between @ chord / (chord @ chord or 1), 0, 1)
        off_x, off_y = (between - nearest[:, None] * chord).T
        off = np.hypot(off_x, off_y)
        if off.max() > tolerance_m:
            middle = first + 1 + int(off.argmax())
            keep[middle] = True
            stack += [(first, middle), (middle, last)]
    return line[keep]


def _share_near(a, b, within_m):
    """How much of line a (0 to 1) runs within `within_m` of line b."""
    samples = points_along(a, np.linspace(0, cumulative_m(a)[-1], 61))
    gaps = distance_m(samples[:, None], resample(b, within_m / 2)[None])
    return (gaps.min(axis=1) <= within_m).mean()


def is_same_road(a, b, within_m=1500, share=0.9) -> bool:
    """True if one route follows the other almost all the way. A side trip doesn't make it a different route."""
    return max(_share_near(a, b, within_m), _share_near(b, a, within_m)) >= share


def beside_the_middle(line, offset_m):
    """Two points, one on each side of the middle of the line."""
    total = cumulative_m(line)[-1]
    before, middle, after = points_along(line, total * np.array([0.45, 0.5, 0.55]))
    per_degree = M_PER_DEGREE * np.array([1, math.cos(math.radians(middle[0]))])   # metres per degree of lat, lon
    north, east = (after - before) * per_degree
    sideways = np.array([-east, north]) / math.hypot(north, east) * offset_m / per_degree
    return [middle + sideways, middle - sideways]
