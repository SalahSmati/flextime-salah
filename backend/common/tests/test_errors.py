import pytest
from django.test import override_settings


@pytest.mark.django_db
def test_404_uses_standard_error_body(api_client):
    response = api_client.get("/api/v1/does-not-exist/")
    assert response.status_code == 404
    body = response.json()
    assert body["code"] == "not_found"
    assert isinstance(body["detail"], str)
    assert "fields" not in body


@pytest.mark.django_db
@override_settings(ROOT_URLCONF="common.tests.error_urls")
def test_400_validation_uses_standard_error_body(api_client):
    response = api_client.post("/validate/", {}, format="json")
    assert response.status_code == 400
    body = response.json()
    assert body["code"] == "validation_error"
    assert isinstance(body["detail"], str)
    assert body["fields"]["name"]


@pytest.mark.django_db
@override_settings(ROOT_URLCONF="common.tests.error_urls")
def test_500_is_generic_and_has_no_traceback(api_client):
    response = api_client.get("/boom/")
    assert response.status_code == 500
    body = response.json()
    assert body == {
        "code": "server_error",
        "detail": "An internal server error occurred.",
    }
    assert "boom-secret-token" not in response.content.decode()
    assert "Traceback" not in response.content.decode()
