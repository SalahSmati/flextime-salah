from django.urls import path

from calendars.views import (
    AccessibleCalendarsView,
    ArchiveCalendarView,
    ArchivedCalendarsView,
    BlockUserView,
    CalendarSlotsView,
    ConsolidatedCalendarSlotsView,
    MyCalendarAccessesView,
    MyCalendarView,
    SharedCalendarResolveView,
)

urlpatterns = [
    path("calendars/me/", MyCalendarView.as_view(), name="calendar-me"),
    path("calendars/me/accesses/", MyCalendarAccessesView.as_view(), name="calendar-me-accesses"),
    path("calendars/shared/<str:share_token>/", SharedCalendarResolveView.as_view(), name="calendar-shared"),
    path("calendars/shared/<str:share_token>", SharedCalendarResolveView.as_view(), name="calendar-shared-noslash"),
    path("calendars/accessible/", AccessibleCalendarsView.as_view(), name="calendars-accessible"),
    path("calendars/archived/", ArchivedCalendarsView.as_view(), name="calendars-archived"),
    path("calendars/consolidated/slots/", ConsolidatedCalendarSlotsView.as_view(), name="calendars-consolidated-slots"),
    path("calendars/<int:calendar_id>/slots/", CalendarSlotsView.as_view(), name="calendar-slots"),
    path("calendar-access/<int:pk>/archive/", ArchiveCalendarView.as_view(), name="calendar-access-archive"),
    path("calendar-access/<int:pk>/block/", BlockUserView.as_view(), name="calendar-access-block"),
]
