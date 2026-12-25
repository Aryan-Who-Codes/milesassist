"""Time helpers. Everything inside the app is UTC. Local time is only for reading the departure
and for messages."""
import math
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from timezonefinder import TimezoneFinder

_finder = TimezoneFinder()   # works offline and can be shared between threads


def timezone_at(lat: float, lon: float) -> str:
    """For example 'America/Chicago'."""
    return _finder.timezone_at(lat=lat, lng=lon) or "UTC"


def departure_to_utc(local: datetime, tz_name: str) -> datetime:
    """Reads a clock time at the origin.

    When the clocks go forward, a time that doesn't exist moves ahead by the missing hour. When they
    go back, a time that happens twice means the first one. zoneinfo does both by default.
    """
    return local.replace(tzinfo=ZoneInfo(tz_name)).astimezone(UTC)


def format_moment(moment: datetime, tz_name: str) -> str:
    """'Thu Dec 24, 2:12 PM CST'"""
    local = moment.astimezone(ZoneInfo(tz_name))
    return f"{local:%a %b} {local.day}, {local.hour % 12 or 12}:{local:%M %p %Z}"


def whole_minutes(seconds: float) -> int:
    """Rounds a half up, like the page does. Python's round() would go to the even number."""
    return math.floor(seconds / 60 + 0.5)


def format_duration(seconds: float) -> str:
    hours, minutes = divmod(whole_minutes(seconds), 60)
    return f"{hours} h {minutes} min" if hours else f"{minutes} min"


def format_wait(seconds: float) -> str:
    """'40 seconds' or '12 minutes', rounded up so that a retry after it works."""
    return f"{math.ceil(seconds)} seconds" if seconds < 90 else f"{math.ceil(seconds / 60)} minutes"
