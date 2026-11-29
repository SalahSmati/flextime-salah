# TEMP: delete in stage 9
"""Temporary development authentication for manual curl testing only.

Enabled only when DEBUG=True and ENABLE_DEV_AUTH=true.
Authenticates requests carrying X-Dev-User-Id.
"""

from __future__ import annotations

from django.conf import settings
from rest_framework import authentication, exceptions

from accounts.models import User


class DevHeaderAuthentication(authentication.BaseAuthentication):
    """Authenticate as a user by X-Dev-User-Id header (dev only)."""

    header = "HTTP_X_DEV_USER_ID"

    @staticmethod
    def is_enabled() -> bool:
        return bool(settings.DEBUG and getattr(settings, "ENABLE_DEV_AUTH", False))

    def authenticate(self, request):  # noqa: ANN001, ANN201
        if not self.is_enabled():
            return None

        raw_user_id = request.META.get(self.header)
        if raw_user_id is None:
            return None
        if raw_user_id == "":
            raise exceptions.AuthenticationFailed("Invalid X-Dev-User-Id header.")

        try:
            user_id = int(raw_user_id)
        except (TypeError, ValueError) as exc:
            raise exceptions.AuthenticationFailed("Invalid X-Dev-User-Id header.") from exc

        try:
            user = User.objects.get(pk=user_id, is_active=True)
        except User.DoesNotExist as exc:
            raise exceptions.AuthenticationFailed("Invalid X-Dev-User-Id user.") from exc

        return (user, None)
