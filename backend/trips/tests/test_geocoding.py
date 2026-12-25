import pytest

from trips.services.errors import ApiError, BadInputError, NotConfiguredError
from trips.services.geocoding import Place, search_places

from .helpers import TOMTOM_PLACES, query


def result(title, lat, lon):
    return {"title": title, "position": {"type": "Point", "coordinates": [lon, lat]}}


DALLAS = result("Dallas, TX", 32.77816, -96.7954)


@pytest.fixture(autouse=True)
def own_list(monkeypatch, request):
    """Most tests here are about TomTom, so our own list is empty for them."""
    if "with_our_list" not in request.keywords:
        monkeypatch.setattr("trips.services.geocoding.cities_starting_with", lambda text, limit: [])


@pytest.mark.with_our_list
@pytest.mark.parametrize("typed, first", [
    ("Denv", "Denver, CO"), ("chica", "Chicago, IL"), ("Salt La", "Salt Lake City, UT"), ("san f", "San Francisco, CA"),
    ("saint lou", "St. Louis, MO"), ("Ft Worth", "Fort Worth, TX"), ("portland, m", "Portland, ME"), ("new york", "New York, NY"),
])
def test_half_typed_names(web, typed, first):
    web.get(TOMTOM_PLACES, json={"results": []})
    assert search_places(typed)[0].title == first


@pytest.mark.with_our_list
def test_tomtom_fills_the_rest_without_repeats(web):
    web.get(TOMTOM_PLACES, json={"results": [result("Cheyenne, WY", 41.14, -104.82), result("Cheyenne, OK", 35.61, -99.67)]})
    places = search_places("Cheyenne, ")
    assert [p.title for p in places] == ["Cheyenne, WY", "Cheyenne, OK"]
    assert places[0].timezone == "America/Denver"


@pytest.mark.with_our_list
def test_five_known_towns_need_no_call(web):
    assert [p.title for p in search_places("springf")][0] == "Springfield, MO"
    assert len(web.calls) == 0


@pytest.mark.with_our_list
def test_our_list_is_enough_when_tomtom_fails(web):
    web.get(TOMTOM_PLACES, status=500)
    assert [p.title for p in search_places("Cheyenne")] == ["Cheyenne, WY"]
    with pytest.raises(ApiError):
        search_places("1600 Main Street")


def test_search(web):
    web.get(TOMTOM_PLACES, json={"results": [DALLAS]})
    assert search_places("  Dallas,   TX ") == [Place("Dallas, TX", 32.77816, -96.7954, "America/Chicago")]

    sent = web.calls[0].request
    assert query(sent) == {"query": "Dallas, TX", "maxResults": "5", "countryCodesIso2": "US"}
    assert sent.headers["TomTom-Api-Key"] == "test-key-123" and "test-key-123" not in sent.url


def test_repeats_and_broken_results_are_left_out(web):
    web.get(TOMTOM_PLACES, json={"results": [
        DALLAS, result("Dallas, TX", 32.7781, -96.7951), {"title": "No position"}, result("Dallas, GA", 33.92, -84.84),
    ]})
    assert [p.title for p in search_places("dallas")] == ["Dallas, TX", "Dallas, GA"]


def test_answers_are_cached_also_when_nothing_was_found(web):
    web.get(TOMTOM_PLACES, json={"results": []})
    assert search_places("Nowhere") == search_places("nowhere ") == []
    assert len(web.calls) == 1


@pytest.mark.parametrize("text", ["", "  ", "Da", " D a"[:3], "???", "\u200b\u200b\u200b"])
def test_too_short(web, text):
    with pytest.raises(BadInputError, match="at least 3 letters or digits"):
        search_places(text)
    assert len(web.calls) == 0


def test_text_tomtom_rejects(web):
    web.get(TOMTOM_PLACES, status=400, json={})
    with pytest.raises(BadInputError, match="different spelling"):
        search_places("zzzz")


def test_no_key(settings):
    settings.TOMTOM_API_KEY = ""
    with pytest.raises(NotConfiguredError):
        search_places("Dallas")


def test_control_and_invisible_characters_are_not_sent(web):
    web.get(TOMTOM_PLACES, json={"results": []})
    search_places("Den\x00ver,\n\u202e CO")
    assert query(web.calls[0].request)["query"] == "Denver, CO"
