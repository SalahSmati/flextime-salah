import pytest
from django.db import IntegrityError, transaction

from accounts.services import create_user
from calendars.models import Calendar, CalendarAccess


@pytest.mark.django_db
def test_calendar_auto_created_for_user():
    user = create_user(email="cal@example.com", first_name="Cal", last_name="Owner")
    assert Calendar.objects.filter(owner=user).count() == 1
    assert user.calendar.owner_id == user.id


@pytest.mark.django_db
def test_calendar_slug_and_token_properties():
    user = create_user(email="slug@example.com", first_name="John", last_name="Smith")
    calendar = user.calendar
    assert len(calendar.share_token) >= 22
    assert calendar.share_slug == f"john-smith-{calendar.share_token}"
    assert "john" in calendar.share_slug
    assert "smith" in calendar.share_slug
    assert calendar.share_slug.endswith(calendar.share_token)


@pytest.mark.django_db
def test_share_token_is_unique_at_db_level():
    u1 = create_user(email="u1@example.com", first_name="A", last_name="B")
    u2 = create_user(email="u2@example.com", first_name="C", last_name="D")
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            Calendar.objects.filter(owner=u2).update(share_token=u1.calendar.share_token)


@pytest.mark.django_db
def test_calendar_access_unique_and_creator_not_visitor():
    creator = create_user(email="creator@example.com", first_name="Creator", last_name="One")
    visitor = create_user(email="visitor@example.com", first_name="Visitor", last_name="Two")
    CalendarAccess.objects.create(creator=creator, visitor=visitor)

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            CalendarAccess.objects.create(creator=creator, visitor=visitor)

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            CalendarAccess.objects.create(creator=creator, visitor=creator)
