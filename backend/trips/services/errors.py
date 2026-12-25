"""Problems the driver can be told about. The messages never contain URLs or API keys."""


class ApiError(Exception):
    code = "internal_error"

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class BadInputError(ApiError):
    code = "invalid_request"


class NoRouteError(ApiError):
    code = "no_route"


class ForecastUnavailableError(ApiError):
    code = "forecast_unavailable"


class RateLimitedError(ApiError):
    code = "rate_limited"


class DailyLimitError(RateLimitedError):
    """No more until tomorrow, so waiting doesn't help."""


class WeatherNeededError(DailyLimitError):
    """The server gets no more weather today. `request` says what the visitor's browser has to ask for instead."""
    code = "weather_needed"

    def __init__(self, message: str, request: dict):
        super().__init__(message)
        self.request = request


class UpstreamTimeoutError(ApiError):
    code = "upstream_timeout"


class UpstreamError(ApiError):
    code = "upstream_error"


class UpstreamAuthError(UpstreamError):
    code = "upstream_auth"


class NotConfiguredError(ApiError):
    code = "not_configured"
