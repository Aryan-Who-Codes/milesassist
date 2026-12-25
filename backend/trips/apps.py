from django.apps import AppConfig
from django.conf import settings
from django.core.checks import Error, register


class TripsConfig(AppConfig):
    name = "trips"


@register()
def tomtom_key_is_set(app_configs, **kwargs):
    if settings.TOMTOM_API_KEY:
        return []
    return [Error("TOMTOM_API_KEY is not set, so the app can't search for places or routes.", id="trips.E001")]
