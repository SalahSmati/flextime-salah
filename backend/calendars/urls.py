from django.urls import path

from calendars.views import (
    AccessibleCalendarsView,
    ArchiveCalendarView,
    BlockUserView,
    MyCalendarAccessesView,
    MyCalendarView,
    SharedCalendarResolveView,
)

urlpatterns = [
    path("calendars/me/", MyCalendarView.as_view(), name="calendar-me"),
    path("calendars/me/accesses/", MyCalendarAccessesView.as_view(), name="calendar-me-accesses"),
    path("calendars/shared/<str:share_token>/", SharedCalendarResolveView.as_view(), name="calendar-shared"),
    path("calendars/accessible/", AccessibleCalendarsView.as_view(), name="calendars-accessible"),
    path("calendar-access/<int:pk>/archive/", ArchiveCalendarView.as_view(), name="calendar-access-archive"),
    path("calendar-access/<int:pk>/block/", BlockUserView.as_view(), name="calendar-access-block"),
]
