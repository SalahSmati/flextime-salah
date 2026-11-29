from django.urls import path

from activities.views import (
    ActivityCancelView,
    ActivityDetailView,
    CategoryListView,
    SlotActivityCreateView,
)

urlpatterns = [
    path("categories/", CategoryListView.as_view(), name="category-list"),
    path("slots/<int:slot_id>/activities/", SlotActivityCreateView.as_view(), name="slot-activity-create"),
    path("activities/<int:pk>/", ActivityDetailView.as_view(), name="activity-detail"),
    path("activities/<int:pk>/cancel/", ActivityCancelView.as_view(), name="activity-cancel"),
]
