from datetime import datetime

import pytest

from trips.services.timeutil import departure_to_utc, format_duration, format_moment, format_wait, timezone_at

from .helpers import utc

CHICAGO = "America/Chicago"


@pytest.mark.parametrize("lat, lon, zone", [
    (41.88, -87.63, CHICAGO),
    (39.74, -104.99, "America/Denver"),
    (33.45, -112.07, "America/Phoenix"),
    (40.71, -74.01, "America/New_York"),
])
def test_timezone_at(lat, lon, zone):
    assert timezone_at(lat, lon) == zone


@pytest.mark.parametrize("local, zone, expected", [
    ((2027, 1, 10, 8), CHICAGO, utc(2027, 1, 10, 14)),
    ((2027, 7, 10, 8), CHICAGO, utc(2027, 7, 10, 13)),                 # summer time
    ((2027, 1, 10, 8), "America/Los_Angeles", utc(2027, 1, 10, 16)),
    ((2027, 3, 14, 2, 30), CHICAGO, utc(2027, 3, 14, 8, 30)),          # skipped that night: becomes 3:30
    ((2027, 11, 7, 1, 30), CHICAGO, utc(2027, 11, 7, 6, 30)),          # happens twice: the first one
])
def test_departure_to_utc(local, zone, expected):
    assert departure_to_utc(datetime(*local), zone) == expected


def test_format_moment():
    assert format_moment(utc(2027, 1, 10, 20, 5), CHICAGO) == "Sun Jan 10, 2:05 PM CST"
    assert format_moment(utc(2027, 7, 4, 5, 0), CHICAGO) == "Sun Jul 4, 12:00 AM CDT"


def test_format_duration():
    assert [format_duration(s) for s in (2100, 3600, 55_800)] == ["35 min", "1 h 0 min", "15 h 30 min"]


def test_format_wait():
    assert [format_wait(s) for s in (39.2, 60, 90, 3000)] == ["40 seconds", "60 seconds", "2 minutes", "50 minutes"]
