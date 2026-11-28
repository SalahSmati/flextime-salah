from django.urls import path
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView


class TinyAnonThrottle(AnonRateThrottle):
    rate = "2/minute"


class ThrottledView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes = [TinyAnonThrottle]

    def get(self, request):  # noqa: ANN001, ANN201
        return Response({"ok": True})


urlpatterns = [path("limited/", ThrottledView.as_view(), name="limited")]
