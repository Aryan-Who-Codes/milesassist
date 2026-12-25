import pytest
import responses
from django.core.cache import caches


@pytest.fixture(autouse=True)
def isolated(settings, monkeypatch):
    settings.TOMTOM_API_KEY = "test-key-123"
    monkeypatch.setattr("trips.services.http.time.sleep", lambda seconds: None)
    for cache in caches.all():
        cache.clear()


@pytest.fixture
def web():
    """Stands in for the internet. A call that no test registered fails."""
    with responses.RequestsMock(assert_all_requests_are_fired=False) as mock:
        yield mock
