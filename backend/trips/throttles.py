"""Request limits per visitor, counted by IP address. A plan costs hundreds of weather calls, so it gets the lowest one."""
from rest_framework.throttling import AnonRateThrottle


class PlansPerMinute(AnonRateThrottle):
    scope, rate = "plans-minute", "10/min"


class PlansPerHour(AnonRateThrottle):
    scope, rate = "plans-hour", "60/hour"


class SearchesPerMinute(AnonRateThrottle):
    scope, rate = "searches-minute", "60/min"


class SearchesPerHour(AnonRateThrottle):
    scope, rate = "searches-hour", "300/hour"
