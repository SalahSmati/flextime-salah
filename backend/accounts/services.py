from __future__ import annotations

from django.db import transaction

from accounts.models import User
from calendars.services import get_or_create_calendar_for_user


@transaction.atomic
def create_user(*, email: str, first_name: str, last_name: str, **extra_fields) -> User:
    """Create a user and its calendar in one transaction."""

    user = User.objects.create_user(
        email=email,
        first_name=first_name,
        last_name=last_name,
        **extra_fields,
    )
    get_or_create_calendar_for_user(user)
    return user
