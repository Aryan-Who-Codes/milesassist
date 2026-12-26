import pytest

from trips.services.errors import NotConfiguredError, UpstreamError
from trips.services.truck_stops import TruckStop, truck_stops_near

from .helpers import TOMTOM_PLACES, query

PILOT = {
    "poi": {"name": "Pilot Travel Center"},
    "address": {"municipality": "Cheyenne", "countrySubdivisionCode": "WY"},
    "position": {"lat": 41.135919, "lon": -104.707315},
}


def test_search(web):
    web.get(TOMTOM_PLACES, json={"results": [PILOT, {"poi": {}}, {"poi": None}]})   # an incomplete result is left out
    assert truck_stops_near(41.1312, -104.8179) == [TruckStop("Pilot Travel Center", "Cheyenne, WY", 41.135919, -104.707315)]
    sent = query(web.calls[0].request)
    assert (sent["lat"], sent["lon"], sent["categorySet"], sent["countrySet"]) == ("41.13", "-104.82", "7358", "US")


def test_a_point_close_by_needs_no_new_call(web):
    web.get(TOMTOM_PLACES, json={"results": [PILOT]})
    assert truck_stops_near(41.131, -104.818) == truck_stops_near(41.129, -104.822)
    assert len(web.calls) == 1


def test_errors(web, settings):
    web.get(TOMTOM_PLACES, status=400)
    with pytest.raises(UpstreamError, match="HTTP 400"):
        truck_stops_near(41, -104)
    settings.TOMTOM_API_KEY = ""
    with pytest.raises(NotConfiguredError):
        truck_stops_near(41, -104)
