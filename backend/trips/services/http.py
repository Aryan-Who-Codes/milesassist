"""All calls to outside services go through here: a timeout, one retry, clear errors.

Error messages never include the URL, because the TomTom routing key is in it.
"""
import logging
import time

import requests
from requests.adapters import HTTPAdapter

from .errors import DailyLimitError, RateLimitedError, UpstreamAuthError, UpstreamError, UpstreamTimeoutError
from .timeutil import format_wait

log = logging.getLogger(__name__)

# Shared so connections are reused; the pool is big enough for the parallel weather requests.
_session = requests.Session()
_session.mount("https://", HTTPAdapter(pool_connections=4, pool_maxsize=16))

RETRY_PAUSE_S = 0.5


def daily_limit_message(service: str) -> str:
    return f"The {service} has used up its free allowance for today. It resets at midnight UTC."


def _rate_limit_message(service: str, wait_s: float | None) -> str:
    wait = "a minute" if wait_s is None else format_wait(wait_s)
    return f"The {service} is limiting requests right now. Please try again in about {wait}."


def _retry_after_s(resp) -> float | None:
    try:
        return float(resp.headers.get("Retry-After"))
    except (TypeError, ValueError):
        return None


def request(url, *, service, params=None, headers=None, timeout, retries=1, max_wait_s=5) -> requests.Response:
    """GET a URL. Returns any 2xx or 4xx answer, because the caller knows what a 4xx means.

    If the service limits our requests and says to wait at most `max_wait_s`, we wait and try again.
    """
    error, pause = None, RETRY_PAUSE_S
    for attempt in range(retries + 1):
        if attempt:
            time.sleep(pause)
        pause = RETRY_PAUSE_S
        try:
            resp = _session.get(url, params=params, headers=headers, timeout=timeout)
        except requests.Timeout:
            log.warning("%s timed out (attempt %d)", service, attempt + 1)
            error = UpstreamTimeoutError(f"The {service} took too long to respond. Please try again.")
            continue
        except requests.RequestException as exc:
            log.warning("%s unreachable: %s", service, type(exc).__name__)
            error = UpstreamError(f"Could not reach the {service}. Please try again in a moment.")
            continue

        if resp.status_code == 429:
            log.warning("%s rate limited us", service)
            if "daily" in resp.text.lower():   # Open-Meteo: "Daily API request limit exceeded"
                raise DailyLimitError(daily_limit_message(service))
            wait_s = _retry_after_s(resp)
            error = RateLimitedError(_rate_limit_message(service, wait_s))
            if wait_s is not None and wait_s > max_wait_s:
                raise error
            pause = 1 if wait_s is None else wait_s + 0.5
        elif resp.status_code in (401, 403):
            raise UpstreamAuthError(
                f"The {service} rejected this server's API key. This is a setup problem, not your input."
            )
        elif resp.status_code >= 500:
            log.warning("%s returned HTTP %d (attempt %d)", service, resp.status_code, attempt + 1)
            error = UpstreamError(f"The {service} is having problems (HTTP {resp.status_code}). Please try again.")
        else:
            return resp
    raise error


def json_body(resp: requests.Response, service: str):
    try:
        return resp.json()
    except ValueError:
        raise UpstreamError(f"The {service} sent a response we could not read.") from None
