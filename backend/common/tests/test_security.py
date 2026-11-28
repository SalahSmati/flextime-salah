import pytest


@pytest.mark.django_db
def test_security_headers_present(api_client):
    response = api_client.get("/api/v1/health/")
    assert response["X-Content-Type-Options"] == "nosniff"
    assert response["X-Frame-Options"] == "DENY"
    assert response["Referrer-Policy"] == "same-origin"


@pytest.mark.django_db
def test_cors_allows_configured_origin(api_client):
    response = api_client.get(
        "/api/v1/health/",
        HTTP_ORIGIN="http://localhost:5173",
    )
    assert response["Access-Control-Allow-Origin"] == "http://localhost:5173"
    assert response["Access-Control-Allow-Credentials"] == "true"


@pytest.mark.django_db
def test_cors_rejects_unconfigured_origin(api_client):
    response = api_client.get(
        "/api/v1/health/",
        HTTP_ORIGIN="https://evil.example",
    )
    assert "Access-Control-Allow-Origin" not in response
