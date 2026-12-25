import pytest

from trips.services.errors import BadInputError, NotConfiguredError
from trips.services.geocoding import Place, search_places

from .helpers import TOMTOM_PLACES, query


def result(title, lat, lon):
    return {"title": title, "position": {"type": "Point", "coordinates": [lon, lat]}}


DALLAS = result("Dallas, TX", 32.77816, -96.7954)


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
