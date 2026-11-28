"""Proxy-aware client IP resolution for rate limiting."""

from __future__ import annotations

from django.conf import settings


class ProxyAwareRemoteAddrMiddleware:
    """Resolve client IP using trusted X-Forwarded-For entries.

    NUM_PROXIES=0 keeps REMOTE_ADDR unchanged. When NUM_PROXIES>0, the client IP
    is taken from X-Forwarded-For, dropping the rightmost trusted proxy entries.
    This is intended for single-deployment setups where proxy count is known.
    """

    def __init__(self, get_response):  # noqa: ANN001
        self.get_response = get_response

    def __call__(self, request):  # noqa: ANN001, ANN201
        num_proxies = int(getattr(settings, "NUM_PROXIES", 0))
        if num_proxies > 0:
            forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR", "")
            if forwarded_for:
                parts = [part.strip() for part in forwarded_for.split(",") if part.strip()]
                # Rightmost entries are trusted proxies; client is immediately left of them.
                client_index = len(parts) - num_proxies - 1
                if client_index >= 0:
                    request.META["REMOTE_ADDR"] = parts[client_index]
        return self.get_response(request)
