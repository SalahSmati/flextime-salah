import pytest
from django.core import mail
from django.core.cache import cache
from rest_framework.test import APIClient
from rest_framework.throttling import ScopedRateThrottle

from accounts.models import SignInToken, User
from accounts.services import create_user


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
def test_replaying_session_cookie_used_before_signout_returns_401(api_client, settings):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    api_client.post(
        "/api/v1/auth/sign-up",
        {"email": "replay@example.com", "first_name": "R", "last_name": "U"},
        format="json",
    )
    token = mail.outbox[0].body.split("token=")[1].split()[0].strip()
    resp = api_client.post("/api/v1/auth/verify", {"token": token}, format="json")
    assert resp.status_code == 200
    assert api_client.get("/api/v1/auth/me").status_code == 200

    signed_out_cookie = api_client.cookies["sessionid"].value
    assert api_client.post("/api/v1/auth/sign-out").status_code == 204

    replay_client = APIClient()
    replay_client.cookies["sessionid"] = signed_out_cookie
    assert replay_client.get("/api/v1/auth/me").status_code == 401


@pytest.mark.django_db
def test_verify_invalid_token(api_client):
    resp = api_client.post("/api/v1/auth/verify", {"token": "bad"}, format="json")
    assert resp.status_code == 401


@pytest.mark.django_db
@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"token": ""},
        {"token": "   "},
        {"token": None},
        {"token": 123},
        ["token"],
    ],
)
def test_verify_rejects_missing_or_empty_token(api_client, payload):
    resp = api_client.post("/api/v1/auth/verify", payload, format="json")
    assert resp.status_code == 400
    assert resp.json() == {"code": "validation_error", "detail": "Token required."}
    assert api_client.get("/api/v1/auth/me").status_code == 401


@pytest.mark.django_db
def test_verify_accepts_token_with_surrounding_whitespace(api_client, settings):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    api_client.post(
        "/api/v1/auth/sign-up",
        {"email": "spaces@example.com", "first_name": "S", "last_name": "U"},
        format="json",
    )
    token = mail.outbox[0].body.split("token=")[1].split()[0].strip()

    resp = api_client.post("/api/v1/auth/verify", {"token": f"  {token}  "}, format="json")
    assert resp.status_code == 200
    assert api_client.get("/api/v1/auth/me").status_code == 200


@pytest.mark.django_db
def test_signin_link_ignores_client_origin(api_client, settings):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    settings.FRONTEND_BASE_URL = ""
    settings.FRONTEND_URL = "https://app.example.com"
    user = create_user(email="origin@example.com", first_name="Origin", last_name="User")

    resp = api_client.post(
        "/api/v1/auth/sign-in",
        {"email": user.email},
        format="json",
        HTTP_ORIGIN="https://attacker.example",
    )
    assert resp.status_code == 200
    assert "https://app.example.com/auth/verify?token=" in mail.outbox[0].body
    assert "attacker.example" not in mail.outbox[0].body


@pytest.mark.django_db
def test_signin_email_has_branded_html_alternative(api_client, settings):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    user = create_user(email="html@example.com", first_name="<b>Ada</b>", last_name="User")

    api_client.post("/api/v1/auth/sign-in", {"email": user.email}, format="json")

    message = mail.outbox[0]
    assert message.alternatives[0][1] == "text/html"
    html = message.alternatives[0][0]
    assert "&lt;b&gt;Ada&lt;/b&gt;" in html
    assert "<b>Ada</b>" not in html
    assert "/auth/verify?token=" in html
    assert "30 minutes" in html
    assert "single use" in html


@pytest.mark.django_db
def test_rapid_signin_requests_send_only_one_email(api_client, settings):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    cache.clear()
    user = create_user(email="dedupe@example.com", first_name="D", last_name="U")

    for _ in range(2):
        resp = api_client.post(
            "/api/v1/auth/sign-in", {"email": user.email}, format="json"
        )
        assert resp.status_code == 200
        assert resp.json() == {"ok": True}

    assert len(mail.outbox) == 1
    assert SignInToken.objects.filter(user=user).count() == 1


@pytest.mark.django_db
def test_email_cooldown_is_per_recipient(api_client, settings):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    cache.clear()
    first = create_user(email="first@example.com", first_name="F", last_name="U")
    second = create_user(email="second@example.com", first_name="S", last_name="U")

    assert api_client.post(
        "/api/v1/auth/sign-in", {"email": first.email}, format="json"
    ).status_code == 200
    assert api_client.post(
        "/api/v1/auth/sign-in", {"email": first.email}, format="json"
    ).status_code == 200
    assert api_client.post(
        "/api/v1/auth/sign-in", {"email": second.email}, format="json"
    ).status_code == 200

    assert len(mail.outbox) == 2
    assert SignInToken.objects.filter(user=first).count() == 1
    assert SignInToken.objects.filter(user=second).count() == 1


@pytest.mark.django_db
def test_auth_sign_in_scope_throttles_repeated_requests(api_client, settings, monkeypatch):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    monkeypatch.setattr(
        ScopedRateThrottle,
        "THROTTLE_RATES",
        {**ScopedRateThrottle.THROTTLE_RATES, "auth_sign_in": "2/minute"},
    )
    cache.clear()
    remote_addr = "10.9.8.7"

    first = api_client.post(
        "/api/v1/auth/sign-up",
        {"email": "throttled@example.com", "first_name": "T", "last_name": "U"},
        format="json",
        REMOTE_ADDR=remote_addr,
    )
    second = api_client.post(
        "/api/v1/auth/sign-in",
        {"email": "throttled@example.com"},
        format="json",
        REMOTE_ADDR=remote_addr,
    )
    assert first.status_code == 200
    assert second.status_code == 200

    third = api_client.post(
        "/api/v1/auth/sign-in",
        {"email": "throttled@example.com"},
        format="json",
        REMOTE_ADDR=remote_addr,
    )
    assert third.status_code == 429
    assert third.json()["code"] == "throttled"
    assert "Retry-After" in third


@pytest.mark.django_db
def test_inactive_user_token_is_not_consumed(api_client, settings):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    user = create_user(email="inactive@example.com", first_name="Inactive", last_name="User")
    user.is_active = False
    user.save(update_fields=["is_active"])

    api_client.post(
        "/api/v1/auth/sign-up",
        {"email": user.email, "first_name": "Other", "last_name": "Name"},
        format="json",
    )
    token = mail.outbox[0].body.split("token=")[1].split()[0].strip()
    assert api_client.post("/api/v1/auth/verify", {"token": token}, format="json").status_code == 401
    assert SignInToken.objects.get(token=token).used_at is None

    user.is_active = True
    user.save(update_fields=["is_active"])
    assert api_client.post("/api/v1/auth/verify", {"token": token}, format="json").status_code == 200


@pytest.mark.django_db
def test_session_mutations_work_without_csrf_token():
    user = create_user(email="csrf@example.com", first_name="Csrf", last_name="User")
    client = APIClient(enforce_csrf_checks=True)
    client.force_login(user)

    body = {
        "start_datetime": "2030-01-01T10:00:00Z",
        "end_datetime": "2030-01-01T11:00:00Z",
    }
    # CsrfExemptSessionAuthentication is used for SPA session API calls.
    resp = client.post("/api/v1/slots/", body, format="json")
    assert resp.status_code == 201
