from __future__ import annotations

from django.middleware.csrf import get_token
from rest_framework.exceptions import NotFound
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from common.caching import CacheHeadersMixin


class HealthView(CacheHeadersMixin, APIView):
    """Simple unauthenticated health check."""

    authentication_classes: list = []
    permission_classes = [AllowAny]
    cache_policy = "no_store"

    def get(self, request):  # noqa: ANN001, ANN201
        return Response({"status": "ok"})


class CsrfView(CacheHeadersMixin, APIView):
    """Set CSRF cookie for SPA clients."""

    authentication_classes: list = []
    permission_classes = [AllowAny]
    cache_policy = "no_store"

    def get(self, request):  # noqa: ANN001, ANN201
        return Response({"csrfToken": get_token(request)})


class ApiNotFoundView(CacheHeadersMixin, APIView):
    """Return consistent JSON 404 for unmatched /api/v1/ paths."""

    authentication_classes: list = []
    permission_classes = [AllowAny]
    cache_policy = "no_store"

    def get(self, request, *args, **kwargs):  # noqa: ANN001, ANN002, ANN003, ANN201
        raise NotFound("Not found.")

    post = put = patch = delete = head = options = get
