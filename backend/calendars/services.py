from __future__ import annotations

from django.db import transaction

from accounts.models import User
from calendars.models import Calendar


@transaction.atomic
def get_or_create_calendar_for_user(user: User) -> Calendar:
    calendar, _ = Calendar.objects.get_or_create(owner=user)
    return calendar
