import pytest
import requests

from trips.services.errors import RateLimitedError, UpstreamAuthError, UpstreamError, UpstreamTimeoutError
from trips.services.http import json_body, request

URL = "https://api.example.com/data"


def get(**options):
    return request(URL, service="weather service", params={"key": "secret-key"}, timeout=5, **options)


@pytest.mark.parametrize("failure, error", [
    ({"body": requests.Timeout()}, UpstreamTimeoutError),
    ({"body": requests.ConnectionError()}, UpstreamError),
    ({"status": 503}, UpstreamError),
])
def test_one_retry_then_an_error(web, failure, error):
    web.get(URL, **failure)
    with pytest.raises(error) as caught:
        get()
    assert len(web.calls) == 2
    assert "secret-key" not in caught.value.message and "http" not in caught.value.message


def test_a_retry_can_succeed(web):
    web.get(URL, body=requests.Timeout())
    web.get(URL, json={"ok": True})
    assert get().json() == {"ok": True}


def test_no_retry_when_asked(web):
    web.get(URL, status=500)
    with pytest.raises(UpstreamError):
        get(retries=0)
    assert len(web.calls) == 1


@pytest.mark.parametrize("headers, wait", [({"Retry-After": "42"}, 42.5), ({}, 1)])
def test_a_limit_per_minute_or_second_is_waited_out(web, monkeypatch, headers, wait):
    waits = []
    monkeypatch.setattr("trips.services.http.time.sleep", waits.append)
    web.get(URL, status=429, headers=headers)
    web.get(URL, json={"ok": True})
    assert get(max_wait_s=60).json() == {"ok": True}
    assert waits == [wait]


@pytest.mark.parametrize("answer, message, calls", [
    ({"headers": {"Retry-After": "4"}}, "try again in about 4 seconds", 2),
    ({"headers": {"Retry-After": "42"}}, "try again in about 42 seconds", 1),
    ({}, "try again in about a minute", 2),
    ({"headers": {"Retry-After": "600"}}, "try again in about 10 minutes", 1),
    ({"json": {"reason": "Daily API request limit exceeded."}}, "free allowance for today", 1),
])
def test_a_rate_limit_that_lasts_is_reported(web, answer, message, calls):
    web.get(URL, status=429, **answer)
    with pytest.raises(RateLimitedError, match=message):
        get()
    assert len(web.calls) == calls


@pytest.mark.parametrize("status", [401, 403])
def test_a_rejected_key(web, status):
    web.get(URL, status=status)
    with pytest.raises(UpstreamAuthError, match="rejected this server's API key") as caught:
        get()
    assert "secret-key" not in caught.value.message


def test_other_4xx_answers_are_left_to_the_caller(web):
    web.get(URL, status=400, json={"reason": "bad"})
    assert get().status_code == 400


def test_an_answer_that_is_not_json(web):
    web.get(URL, body="<html>")
    with pytest.raises(UpstreamError, match="could not read"):
        json_body(get(), "weather service")
