import pytest

from trips.services.forecast import Conditions, Forecast, NoForecastError
from trips.services.risk import Risk, rate

from .helpers import utc

# one value per hour from 12:00
AFTERNOON = Forecast(
    start=int(utc(2027, 1, 10, 12).timestamp()),
    wind=[10, 10, 20, 30, 10],
    gust=[15, 15, 25, 45, 15],
    rain=[0, 0, 0.1, 0.6, 0],
    snow=[0, 0, 0.2, 1.5, 0],
)


def at(hour, minute=0, forecast=AFTERNOON):
    return forecast.at(utc(2027, 1, 10, hour, minute).timestamp())


def test_arriving_at_1420_uses_the_1500_rain_snow_and_gusts():
    now = at(14, 20)
    assert (now.rain_in_hr, now.snow_in_hr, now.gust_mph) == (0.6, 1.5, 45)


def test_wind_is_between_the_hours():
    assert at(14, 20).wind_mph == 23.3   # a third of the way from 20 to 30


def test_arriving_on_the_hour():
    assert at(14) == Conditions(wind_mph=20, gust_mph=25, rain_in_hr=0.1, snow_in_hr=0.2)


def test_across_midnight():
    night = Forecast(int(utc(2027, 1, 10, 22).timestamp()), wind=[5] * 4, gust=[8] * 4, rain=[0, 0, 0.7, 0], snow=[0] * 4)
    assert at(23, 50, night).rain_in_hr == 0.7   # the value stamped 00:00 the next day


@pytest.mark.parametrize("hour, minute", [(11, 30), (16, 20)])
def test_outside_the_forecast(hour, minute):
    with pytest.raises(NoForecastError):
        at(hour, minute)


@pytest.mark.parametrize("values", ["wind", "gust", "rain", "snow"])
def test_a_gap_is_not_read_as_zero(values):
    data = {"wind": [5, 5], "gust": [8, 8], "rain": [0, 0], "snow": [0, 0]} | {values: [None, None]}
    with pytest.raises(NoForecastError):
        Forecast(0, **data).at(1800)


def test_rated_on_the_number_shown():
    almost = Forecast(0, wind=[24.96], gust=[30], rain=[0.0996], snow=[0])
    now = almost.at(0)
    assert (now.wind_mph, now.rain_in_hr) == (25.0, 0.1)
    assert rate(now, load_lb=0).risk == Risk.MODERATE
