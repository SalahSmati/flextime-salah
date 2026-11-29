from django.urls import path

from availability.views import SlotCancelView, SlotDetailView, SlotListCreateView

urlpatterns = [
    path("slots/", SlotListCreateView.as_view(), name="slot-list-create"),
    path("slots/<int:pk>/", SlotDetailView.as_view(), name="slot-detail"),
    path("slots/<int:pk>/cancel/", SlotCancelView.as_view(), name="slot-cancel"),
]
