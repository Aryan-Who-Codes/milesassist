"""The weather at a given moment, read from hourly values.

Rain, snow and gusts cover the hour that ends at each stamp. Wind speed is the value at the stamp.
So a truck that arrives at 14:20 gets the 15:00 rain, snow and gusts, and a wind speed between the
14:00 and the 15:00 value.
"""
import math
from dataclasses import dataclass


class NoForecastError(Exception):
    """The forecast does not reach this moment, or has a gap there."""


@dataclass(frozen=True)
class Conditions:
    wind_mph: float
    gust_mph: float
    rain_in_hr: float
    snow_in_hr: float


@dataclass(frozen=True)
class Forecast:
    start: int     # unix time of the first value, then one value per hour
    wind: list     # mph
    gust: list
    rain: list     # in/hr
    snow: list

    def at(self, moment: float) -> Conditions:
        hours = (moment - self.start) / 3600
        before, after = math.floor(hours), math.ceil(hours)
        if before < 0 or after >= len(self.wind):
            raise NoForecastError
        wind_before, wind_after = self.wind[before], self.wind[after]
        gust, rain, snow = self.gust[after], self.rain[after], self.snow[after]
        if None in (wind_before, wind_after, gust, rain, snow):
            raise NoForecastError
        wind = wind_before + (wind_after - wind_before) * (hours - before)
        # Rounded here, so the risk is rated on the same numbers the driver sees.
        return Conditions(round(wind, 1), round(gust, 1), round(rain, 3), round(snow, 3))
