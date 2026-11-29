import pytest
from django.core import mail
from rest_framework.test import APIClient

from accounts.models import User


@pytest.fixture
def api_client():
    return APIClient()


@pytest.mark.django_db
def test_signup_sends_email_and_creates_user(api_client, settings):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    resp = api_client.post(
        "/api/v1/auth/sign-up",
        {"email": "new@example.com", "first_name": "New", "last_name": "User"},
        format="json",
    )
    assert resp.status_code == 200
    assert User.objects.filter(email="new@example.com").exists()
    assert len(mail.outbox) == 1
    assert "/auth/verify?token=" in mail.outbox[0].body


@pytest.mark.django_db
def test_signin_unknown_email_404(api_client):
    resp = api_client.post("/api/v1/auth/sign-in", {"email": "nope@example.com"}, format="json")
    assert resp.status_code == 404


@pytest.mark.django_db
def test_verify_and_me_and_signout(api_client, settings):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    api_client.post(
        "/api/v1/auth/sign-up",
        {"email": "v@example.com", "first_name": "V", "last_name": "U"},
        format="json",
    )
    body = mail.outbox[0].body
    token = body.split("token=")[1].split()[0].strip()
    resp = api_client.post("/api/v1/auth/verify", {"token": token}, format="json")
    assert resp.status_code == 200

    me = api_client.get("/api/v1/auth/me")
    assert me.status_code == 200
    assert me.json()["name"] == "V U"

    out = api_client.post("/api/v1/auth/sign-out")
    assert out.status_code == 204

    me2 = api_client.get("/api/v1/auth/me")
    assert me2.status_code == 401


@pytest.mark.django_db
def test_verify_invalid_token(api_client):
    resp = api_client.post("/api/v1/auth/verify", {"token": "bad"}, format="json")
    assert resp.status_code == 401
