from django.urls import path

from activities.views import (
    ActivityCancelView,
    ActivityCloseView,
    ActivityConfirmView,
    ActivityDetailView,
    ActivityInterestListView,
    ActivityInterestView,
    ActivityReopenView,
    CategoryListView,
    SlotActivityCreateView,
)

urlpatterns = [
    path("categories/", CategoryListView.as_view(), name="category-list"),
    path("slots/<int:slot_id>/activities/", SlotActivityCreateView.as_view(), name="slot-activity-create"),
    path("activities/<int:pk>/", ActivityDetailView.as_view(), name="activity-detail"),
    path("activities/<int:pk>/cancel/", ActivityCancelView.as_view(), name="activity-cancel"),
    path("activities/<int:pk>/confirm/", ActivityConfirmView.as_view(), name="activity-confirm"),
    path("activities/<int:pk>/close/", ActivityCloseView.as_view(), name="activity-close"),
    path("activities/<int:pk>/reopen/", ActivityReopenView.as_view(), name="activity-reopen"),
    path("activities/<int:pk>/interest/", ActivityInterestView.as_view(), name="activity-interest"),
    path("activities/<int:pk>/interests/", ActivityInterestListView.as_view(), name="activity-interest-list"),
]
