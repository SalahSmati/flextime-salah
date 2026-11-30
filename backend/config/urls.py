"""
URL configuration for FlexTime backend.
"""

from django.conf import settings
from django.urls import include, path, re_path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from common.views import ApiNotFoundView, HealthView

api_v1_patterns = [
    path("", include("common.urls")),
    path("", include("accounts.auth_urls")),
    path("", include("activities.urls")),
    path("", include("availability.urls")),
    path("", include("calendars.urls")),
    path("", include("core.urls")),
]

if settings.DEBUG:
    api_v1_patterns += [
        path("schema/", SpectacularAPIView.as_view(), name="schema"),
        path(
            "docs/",
            SpectacularSwaggerView.as_view(url_name="api-v1:schema"),
            name="schema-docs",
        ),
    ]

api_v1_patterns += [
    re_path(r"^.*$", ApiNotFoundView.as_view(), name="api-not-found"),
]

urlpatterns = [
    # Root-level aliases for external uptime/proxy probes that expect /health.
    path("health", HealthView.as_view(), name="health-root"),
    path("health/", HealthView.as_view(), name="health-root-slash"),
    path("api/v1/", include((api_v1_patterns, "api-v1"))),
]

handler404 = "config.api.errors.handler404"
handler500 = "config.api.errors.handler500"

