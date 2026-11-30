import pytest


@pytest.mark.django_db
def test_health_endpoint_returns_ok_and_no_store(api_client):
    response = api_client.get("/api/v1/health/")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    assert response["Cache-Control"] == "no-store"


@pytest.mark.django_db
@pytest.mark.parametrize("url", ["/health", "/health/"])
def test_root_health_aliases_return_ok(api_client, url):
    response = api_client.get(url)

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    assert response["Cache-Control"] == "no-store"


@pytest.mark.django_db
def test_csrf_endpoint_sets_cookie_and_no_store(api_client):
    response = api_client.get("/api/v1/csrf/")

    assert response.status_code == 200
    assert "csrfToken" in response.json()
    assert response["Cache-Control"] == "no-store"
    assert "csrftoken" in response.cookies
