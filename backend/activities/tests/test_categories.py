import pytest


@pytest.mark.django_db
def test_categories_endpoint_public_reference_data(api_client):
    response = api_client.get("/api/v1/categories/")
    assert response.status_code == 200
    data = response.json()
    assert len(data) == 20
    assert {"value": "tennis", "label": "Tennis"} in data
    assert {"value": "other", "label": "Other"} in data
    assert response["Cache-Control"] == "public, max-age=86400"
    assert "ETag" in response

    second = api_client.get("/api/v1/categories/", HTTP_IF_NONE_MATCH=response["ETag"])
    assert second.status_code == 304
