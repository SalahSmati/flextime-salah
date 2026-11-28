import pytest
from django.test import override_settings

from common.tests.caching_urls import PrivateResourceView


@pytest.mark.django_db
@override_settings(ROOT_URLCONF="common.tests.caching_urls")
def test_private_get_returns_etag_and_304(api_client):
    first = api_client.get("/private/")
    assert first.status_code == 200
    assert first["Cache-Control"] == "private, no-cache"
    assert "Cookie" in first["Vary"]
    assert "Origin" in first["Vary"]
    assert "ETag" in first

    second = api_client.get("/private/", HTTP_IF_NONE_MATCH=first["ETag"])
    assert second.status_code == 304
    assert second.content == b""
    assert second["ETag"] == first["ETag"]
    assert second["Cache-Control"] == "private, no-cache"


@pytest.mark.django_db
@override_settings(ROOT_URLCONF="common.tests.caching_urls")
def test_etag_changes_after_representation_changes(api_client):
    original = PrivateResourceView.value
    try:
        PrivateResourceView.value = {"value": 1}
        first = api_client.get("/private/")
        PrivateResourceView.value = {"value": 2}
        changed = api_client.get("/private/")
        assert first["ETag"] != changed["ETag"]
    finally:
        PrivateResourceView.value = original


@pytest.mark.django_db
@override_settings(ROOT_URLCONF="common.tests.caching_urls")
def test_public_reference_cache_policy(api_client):
    response = api_client.get("/public/")
    assert response.status_code == 200
    assert response["Cache-Control"] == "public, max-age=86400"
    assert "ETag" in response


@pytest.mark.django_db
@override_settings(ROOT_URLCONF="common.tests.caching_urls")
def test_mutation_is_no_store(api_client):
    response = api_client.post("/mutation/", {}, format="json")
    assert response.status_code == 201
    assert response["Cache-Control"] == "no-store"
    assert "ETag" not in response
