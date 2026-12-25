"""Every error leaves the API as {"error": {"code", "message", "details"?}}."""
import logging

from django.core.exceptions import RequestDataTooBig
from rest_framework.response import Response
from rest_framework.views import exception_handler

from .services.errors import ApiError, WeatherNeededError
from .services.timeutil import format_wait

log = logging.getLogger(__name__)

STATUS = {
    "invalid_request": 400,
    "no_route": 422,
    "forecast_unavailable": 422,
    "rate_limited": 429,
    "weather_needed": 429,
    "upstream_error": 502,
    "upstream_auth": 502,
    "upstream_timeout": 504,
}   # any other code is a 500

DRF_CODES = {404: "not_found", 405: "method_not_allowed", 415: "unsupported_media_type"}


def _error(status: int, code: str, message: str, **extra) -> Response:
    return Response({"error": {"code": code, "message": message, **extra}}, status=status)


def handle_exception(exc, context):
    if isinstance(exc, WeatherNeededError):
        return _error(STATUS[exc.code], exc.code, exc.message, details=exc.request)

    if isinstance(exc, ApiError):
        return _error(STATUS.get(exc.code, 500), exc.code, exc.message)

    if isinstance(exc, RequestDataTooBig):
        return _error(413, "invalid_request", "That request is too large.")

    response = exception_handler(exc, context)   # errors from Django REST framework itself
    if response is None:
        log.exception("unhandled error")
        return _error(500, "internal_error", "Something went wrong on our side. Please try again.")

    status = response.status_code
    if status == 400:
        return _error(400, "invalid_request", "Some fields are missing or not valid.", details=response.data)
    if status == 429:
        return _error(429, "rate_limited", f"That was a lot of requests. Please try again in {format_wait(exc.wait or 60)}.")
    return _error(status, DRF_CODES.get(status, "error"), str(exc))
