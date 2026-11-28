"""Reusable HTTP caching helpers for DRF views.

Policies:
- private_no_cache: user-specific/visibility-dependent GETs.
  Cache-Control: private, no-cache, ETag, Vary: Cookie, Origin, If-None-Match -> 304.
- public_reference: reference data GETs. Cache-Control: public, max-age=86400, ETag.
- no_store: mutations and auth responses. Cache-Control: no-store.
"""

from __future__ import annotations

import hashlib

from rest_framework.response import Response

PRIVATE_NO_CACHE = "private, no-cache"
PUBLIC_REFERENCE = "public, max-age=86400"
NO_STORE = "no-store"


def compute_etag(content: bytes) -> str:
    digest = hashlib.sha256(content).hexdigest()
    return f'"{digest}"'


def _etag_matches(if_none_match: str | None, etag: str) -> bool:
    if not if_none_match:
        return False
    if_none_match = if_none_match.strip()
    if if_none_match == "*":
        return True
    # Handle multiple ETags.
    candidates = [part.strip() for part in if_none_match.split(",")]
    return etag in candidates or f"W/{etag}" in candidates


def apply_cache_headers(
    response: Response,
    *,
    policy: str,
    vary: tuple[str, ...] = (),
) -> Response:
    response["Cache-Control"] = policy
    if vary:
        existing = response.get("Vary")
        values: list[str] = []
        if existing:
            values.extend([v.strip() for v in existing.split(",") if v.strip()])
        for value in vary:
            if value not in values:
                values.append(value)
        response["Vary"] = ", ".join(values)
    return response


class CacheHeadersMixin:
    """Apply standard cache headers and ETag handling to DRF responses.

    Set `cache_policy` to one of: "private_no_cache", "public_reference", "no_store".
    Default is "private_no_cache" for GET/HEAD and "no_store" otherwise.
    """

    cache_policy: str | None = None
    cache_vary: tuple[str, ...] = ("Cookie", "Origin")

    def get_cache_policy(self, request, response: Response) -> str:  # noqa: ANN001, ARG002
        if self.cache_policy:
            return self.cache_policy
        if request.method in ("GET", "HEAD"):
            return "private_no_cache"
        return "no_store"

    def finalize_response(self, request, response, *args, **kwargs):  # noqa: ANN001, ANN002, ANN003
        response = super().finalize_response(request, response, *args, **kwargs)
        policy_key = self.get_cache_policy(request, response)

        if policy_key == "public_reference":
            policy = PUBLIC_REFERENCE
            vary = self.cache_vary
        elif policy_key == "no_store":
            policy = NO_STORE
            vary = ()
        else:
            policy = PRIVATE_NO_CACHE
            vary = self.cache_vary

        # Only attach ETags for successful GET/HEAD responses with rendered content.
        if request.method in ("GET", "HEAD") and policy_key != "no_store" and 200 <= response.status_code < 300:
            if not hasattr(response, "rendered_content"):
                response.render()
            etag = compute_etag(bytes(response.rendered_content))
            response["ETag"] = etag
            apply_cache_headers(response, policy=policy, vary=vary)
            if _etag_matches(request.META.get("HTTP_IF_NONE_MATCH"), etag):
                response.status_code = 304
                response.content = b""
                # rendered_content may remain; DRF will use content for 304.
                response["Content-Length"] = "0"
            return response

        apply_cache_headers(response, policy=policy, vary=vary)
        return response
