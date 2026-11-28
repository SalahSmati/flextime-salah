import pytest
from django.test import RequestFactory, override_settings

from common.middleware import ProxyAwareRemoteAddrMiddleware


@pytest.mark.django_db
@override_settings(ROOT_URLCONF="common.tests.throttle_urls")
def test_throttle_returns_429_with_retry_after_and_standard_body(api_client):
    first = api_client.get("/limited/")
    second = api_client.get("/limited/")
    third = api_client.get("/limited/")

    assert first.status_code == 200
    assert second.status_code == 200
    assert third.status_code == 429
    assert "Retry-After" in third
    body = third.json()
    assert body["code"] == "throttled"
    assert "detail" in body


def test_proxy_aware_remote_addr_uses_x_forwarded_for():
    factory = RequestFactory()
    request = factory.get("/limited/", REMOTE_ADDR="10.0.0.1")
    request.META["HTTP_X_FORWARDED_FOR"] = "203.0.113.9, 10.0.0.1"

    middleware = ProxyAwareRemoteAddrMiddleware(lambda r: r)
    with override_settings(NUM_PROXIES=1):
        middleware(request)

    assert request.META["REMOTE_ADDR"] == "203.0.113.9"
