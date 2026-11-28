from django.urls import path
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from common.caching import CacheHeadersMixin


class PrivateResourceView(CacheHeadersMixin, APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]
    cache_policy = "private_no_cache"

    value = {"value": 1}

    def get(self, request):  # noqa: ANN001, ANN201
        return Response(self.value)


class PublicReferenceView(CacheHeadersMixin, APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]
    cache_policy = "public_reference"

    def get(self, request):  # noqa: ANN001, ANN201
        return Response({"categories": ["Tennis"]})


class MutationView(CacheHeadersMixin, APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]

    def post(self, request):  # noqa: ANN001, ANN201
        return Response({"ok": True}, status=201)


urlpatterns = [
    path("private/", PrivateResourceView.as_view(), name="private"),
    path("public/", PublicReferenceView.as_view(), name="public"),
    path("mutation/", MutationView.as_view(), name="mutation"),
]
