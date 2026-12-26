import json

import pytest

from trips.services import weather
from trips.services.errors import BadInputError, RateLimitedError, UpstreamError
from trips.services.forecast import NoForecastError
from trips.services.weather import DAILY_LIMIT, HOURLY, LOCATIONS_PER_REQUEST, fetch_forecasts, read_browser_weather

from .helpers import OPEN_METEO, open_meteo_place, query, utc

START = utc(2027, 1, 10)


def answer(request):
    """Every place gets its own latitude as the wind speed, so mixed-up answers show."""
    places = [open_meteo_place(START, wind=float(lat)) for lat in query(request)["latitude"].split(",")]
    return 200, {}, json.dumps(places[0] if len(places) == 1 else places)


def places(count):
    return [(30 + i / 10, -90.0) for i in range(count)]


def test_the_request(web):
    web.add_callback("GET", OPEN_METEO, answer)
    fetch_forecasts([(41.88, -87.63), (32.78, -96.8)], days=3)
    sent = query(web.calls[0].request)
    assert sent == {
        "latitude": "41.88,32.78", "longitude": "-87.64,-96.80", "hourly": ",".join(HOURLY),
        "wind_speed_unit": "mph", "precipitation_unit": "inch",
        "timeformat": "unixtime", "timezone": "GMT", "forecast_days": "3",
    }


def test_values(web):
    web.get(OPEN_METEO, json=open_meteo_place(START, wind=12, gust=20, rain=0.2, showers=0.15, snow=0.4))
    now = fetch_forecasts([(40, -90)], days=3)[0].at(utc(2027, 1, 10, 9).timestamp())
    assert (now.wind_mph, now.gust_mph, now.snow_in_hr) == (12, 20, 0.4)
    assert now.rain_in_hr == 0.35   # steady rain and showers together


def test_big_requests_are_split_and_keep_their_order(web):
    web.add_callback("GET", OPEN_METEO, answer)
    wanted = places(2 * LOCATIONS_PER_REQUEST + 30)
    forecasts = fetch_forecasts(wanted, days=3)
    assert len(web.calls) == 3
    assert [f.wind[0] for f in forecasts] == [pytest.approx(lat) for lat, _ in wanted]


def test_neighbours_and_repeats_share_one_call(web):
    web.add_callback("GET", OPEN_METEO, answer)
    assert len(fetch_forecasts([(40, -90), (40.01, -90.01), (40, -90)], days=3)) == 3
    assert query(web.calls[0].request)["latitude"] == "40.00"
    fetch_forecasts([(40.005, -90)], days=3)
    assert len(web.calls) == 1   # from the cache


def test_the_cache_is_not_used_the_next_day(web, monkeypatch):
    web.add_callback("GET", OPEN_METEO, answer)
    fetch_forecasts([(40, -90)], days=3)
    monkeypatch.setattr(weather, "_today", lambda: "2099-01-01")
    fetch_forecasts([(40, -90)], days=3)
    assert len(web.calls) == 2


def test_a_retry_only_pays_for_the_part_that_failed(web, monkeypatch):
    monkeypatch.setattr(weather, "MAX_PARALLEL_REQUESTS", 1)
    web.add_callback("GET", OPEN_METEO, answer)
    web.get(OPEN_METEO, status=400)
    with pytest.raises(UpstreamError):
        fetch_forecasts(places(LOCATIONS_PER_REQUEST + 5), days=3)
    web.reset()
    web.add_callback("GET", OPEN_METEO, answer)
    fetch_forecasts(places(LOCATIONS_PER_REQUEST + 5), days=3)
    assert [len(query(c.request)["latitude"].split(",")) for c in web.calls] == [5]


def test_the_limit_per_minute_is_waited_out(web):
    web.get(OPEN_METEO, status=429, headers={"Retry-After": "40"})
    web.add_callback("GET", OPEN_METEO, answer)
    assert len(fetch_forecasts([(40, -90)], days=3)) == 1


def test_we_stop_before_the_daily_limit(web, monkeypatch):
    web.add_callback("GET", OPEN_METEO, answer)
    monkeypatch.setattr(weather, "DAILY_LIMIT", 10)
    fetch_forecasts(places(10), days=3)
    with pytest.raises(RateLimitedError, match="resets at midnight UTC"):
        fetch_forecasts([(20, -90)], days=3)
    assert len(web.calls) == 1
    assert DAILY_LIMIT < 10_000


@pytest.mark.parametrize("body", [
    {}, {"hourly": {}}, {"hourly": {"time": []}}, [], "text", [open_meteo_place(START), open_meteo_place(START)],
])
def test_an_incomplete_answer(web, body):
    web.get(OPEN_METEO, json=body)
    with pytest.raises(UpstreamError):
        fetch_forecasts([(40, -90)], days=3)


def test_a_missing_hour_is_a_gap_not_dry_weather(web):
    web.get(OPEN_METEO, json=open_meteo_place(START, rain=lambda hour: None if hour == 9 else 0))
    forecast = fetch_forecasts([(40, -90)], days=3)[0]
    assert forecast.at(utc(2027, 1, 10, 8).timestamp()).rain_in_hr == 0
    with pytest.raises(NoForecastError):
        forecast.at(utc(2027, 1, 10, 9).timestamp())


def sent_place(lat=40.0, lon=-90.0, **weather):
    return {"lat": lat, "lon": lon, **open_meteo_place(START, **weather)}


def test_weather_from_the_browser_is_used_once_and_not_cached(web):
    known = read_browser_weather([sent_place(wind=60)])
    assert fetch_forecasts([(40, -90)], 3, known)[0].wind[0] == 60
    web.add_callback("GET", OPEN_METEO, answer)
    assert fetch_forecasts([(40, -90)], 3)[0].wind[0] == 40   # the next visitor gets the real one


@pytest.mark.parametrize("place", [
    None, {}, {"lat": 40, "lon": -90}, {"lat": 40, "lon": -90, "hourly": {}},
    sent_place(lat="north"), sent_place(lat=float("inf")),
    sent_place(wind="strong"), sent_place(wind=-1), sent_place(rain=float("nan")),
    {**sent_place(), "hourly": {**sent_place()["hourly"], "rain": [0]}},
    {**sent_place(), "hourly": {**sent_place()["hourly"], "time": ["now"] * 72}},
])
def test_broken_weather_from_the_browser(place):
    with pytest.raises(BadInputError):
        read_browser_weather([place])
