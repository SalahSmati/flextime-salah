from __future__ import annotations

from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from activities.models import ActivityCategory
from common.caching import CacheHeadersMixin


class CategoryListView(CacheHeadersMixin, APIView):
    """Public reference data: activity categories."""

    authentication_classes: list = []
    permission_classes = [AllowAny]
    cache_policy = "public_reference"

    def get(self, request):  # noqa: ANN001, ANN201
        data = [{"value": value, "label": label} for value, label in ActivityCategory.choices]
        return Response(data)
