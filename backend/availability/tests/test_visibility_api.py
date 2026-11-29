from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.services import create_user
from activities.models import ActivityCategory, ActivitySuggestion, Interest
from availability.models import AvailabilitySlot
from calendars.models import CalendarAccess


@pytest.fixture
def api_client():
    return APIClient()


def make_slot(owner, *, start=None, status=AvailabilitySlot.Status.OPEN, created_at=None):
    start = start or (timezone.now() + timedelta(days=1))
    slot = AvailabilitySlot.objects.create(
        owner=owner,
        start_datetime=start,
        end_datetime=start + timedelta(hours=1),
        status=status,
    )
    if created_at is not None:
        AvailabilitySlot.objects.filter(pk=slot.pk).update(created_at=created_at)
        slot.refresh_from_db()
    return slot


@pytest.mark.django_db
def test_blocked_visitor_cannot_see_new_slots_but_sees_historical(api_client):
    owner = create_user(email="o1@example.com", first_name="O", last_name="One")
    visitor = create_user(email="v1@example.com", first_name="V", last_name="One")
    blocked_at = timezone.now() - timedelta(hours=1)
    CalendarAccess.objects.create(
        creator=owner, visitor=visitor, blocked_by_creator=True, blocked_at=blocked_at
    )

    old_slot = make_slot(owner, created_at=blocked_at - timedelta(days=1))
    new_slot = make_slot(owner, start=timezone.now() + timedelta(days=2), created_at=blocked_at + timedelta(minutes=1))

    api_client.force_authenticate(user=visitor)
    resp = api_client.get(f"/api/v1/calendars/{owner.calendar.id}/slots/")
    assert resp.status_code == 200
    ids = {s["id"] for s in resp.json()}
    assert old_slot.id in ids
    assert new_slot.id not in ids

    # direct detail also hidden
    detail = api_client.get(f"/api/v1/slots/{new_slot.id}/")
    assert detail.status_code == 404
    detail_old = api_client.get(f"/api/v1/slots/{old_slot.id}/")
    assert detail_old.status_code == 200


@pytest.mark.django_db
def test_archived_visitor_gets_404_for_calendar_slots(api_client):
    owner = create_user(email="o2@example.com", first_name="O", last_name="Two")
    visitor = create_user(email="v2@example.com", first_name="V", last_name="Two")
    CalendarAccess.objects.create(creator=owner, visitor=visitor, archived_by_visitor=True)
    make_slot(owner)

    api_client.force_authenticate(user=visitor)
    resp = api_client.get(f"/api/v1/calendars/{owner.calendar.id}/slots/")
    assert resp.status_code == 404


@pytest.mark.django_db
def test_no_access_visitor_gets_404(api_client):
    owner = create_user(email="o3@example.com", first_name="O", last_name="Three")
    visitor = create_user(email="v3@example.com", first_name="V", last_name="Three")
    make_slot(owner)

    api_client.force_authenticate(user=visitor)
    assert api_client.get(f"/api/v1/calendars/{owner.calendar.id}/slots/").status_code == 404
    slot = AvailabilitySlot.objects.filter(owner=owner).first()
    assert api_client.get(f"/api/v1/slots/{slot.id}/").status_code == 404


@pytest.mark.django_db
def test_visitor_sees_visible_activities_only(api_client):
    owner = create_user(email="o4@example.com", first_name="O", last_name="Four")
    visitor = create_user(email="v4@example.com", first_name="V", last_name="Four")
    interested = create_user(email="v4b@example.com", first_name="V", last_name="FourB")
    CalendarAccess.objects.create(creator=owner, visitor=visitor)
    CalendarAccess.objects.create(creator=owner, visitor=interested)

    slot = make_slot(owner, status=AvailabilitySlot.Status.CONFIRMED)
    confirmed = ActivitySuggestion.objects.create(
        slot=slot, category=ActivityCategory.TENNIS, title="T", status=ActivitySuggestion.Status.CONFIRMED
    )
    cancelled = ActivitySuggestion.objects.create(
        slot=slot, category=ActivityCategory.COFFEE, title="C", status=ActivitySuggestion.Status.CANCELLED
    )
    closed_slot = make_slot(owner, start=timezone.now() + timedelta(days=2), status=AvailabilitySlot.Status.CLOSED)
    closed_activity = ActivitySuggestion.objects.create(
        slot=closed_slot, category=ActivityCategory.RUNNING, title="R", status=ActivitySuggestion.Status.CLOSED
    )
    Interest.objects.create(user=interested, activity=closed_activity)

    api_client.force_authenticate(user=visitor)
    resp = api_client.get(f"/api/v1/calendars/{owner.calendar.id}/slots/")
    assert resp.status_code == 200
    data = {s["id"]: s for s in resp.json()}
    # confirmed slot: cancelled hidden, confirmed visible
    act_ids = {a["id"] for a in data[slot.id]["activities"]}
    assert confirmed.id in act_ids
    assert cancelled.id not in act_ids
    # closed activity not visible to visitor who didn't express interest
    assert data[closed_slot.id]["activities"] == []

    # interested user can see closed activity
    api_client.force_authenticate(user=interested)
    resp2 = api_client.get(f"/api/v1/calendars/{owner.calendar.id}/slots/")
    data2 = {s["id"]: s for s in resp2.json()}
    visible_closed = next(a for a in data2[closed_slot.id]["activities"] if a["id"] == closed_activity.id)
    assert visible_closed["interested_count"] == 1


@pytest.mark.django_db
def test_consolidated_calendar_includes_own_and_accessible(api_client):
    me = create_user(email="me@example.com", first_name="Me", last_name="User")
    other = create_user(email="other@example.com", first_name="Other", last_name="User")
    stranger = create_user(email="stranger@example.com", first_name="S", last_name="User")
    CalendarAccess.objects.create(creator=other, visitor=me)

    my_slot = make_slot(me)
    other_slot = make_slot(other, start=timezone.now() + timedelta(days=2))
    stranger_slot = make_slot(stranger, start=timezone.now() + timedelta(days=3))

    api_client.force_authenticate(user=me)
    resp = api_client.get("/api/v1/calendars/consolidated/slots/")
    assert resp.status_code == 200
    data = {s["id"]: s for s in resp.json()}
    ids = set(data)
    assert my_slot.id in ids
    assert other_slot.id in ids
    assert stranger_slot.id not in ids
    assert data[my_slot.id]["owner_name"] == "Me User"
    assert data[other_slot.id]["owner_name"] == "Other User"


@pytest.mark.django_db
def test_owner_can_get_old_slot_detail_but_visitor_cannot(api_client):
    owner = create_user(email="old@example.com", first_name="Old", last_name="Owner")
    visitor = create_user(email="oldv@example.com", first_name="Old", last_name="Visitor")
    CalendarAccess.objects.create(creator=owner, visitor=visitor)
    old_slot = make_slot(owner, start=timezone.now() - timedelta(days=8))

    api_client.force_authenticate(user=owner)
    assert api_client.get(f"/api/v1/slots/{old_slot.id}/").status_code == 200

    api_client.force_authenticate(user=visitor)
    assert api_client.get(f"/api/v1/slots/{old_slot.id}/").status_code == 404
