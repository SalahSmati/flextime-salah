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


def make_slot(owner, *, status=AvailabilitySlot.Status.OPEN):
    start = timezone.now() + timedelta(days=1)
    return AvailabilitySlot.objects.create(
        owner=owner, start_datetime=start, end_datetime=start + timedelta(hours=1), status=status
    )


@pytest.mark.django_db
def test_visitor_can_add_interest(api_client):
    owner = create_user(email="io@example.com", first_name="Owner", last_name="I")
    visitor = create_user(email="iv@example.com", first_name="Vis", last_name="I")
    CalendarAccess.objects.create(creator=owner, visitor=visitor)
    slot = make_slot(owner)
    activity = ActivitySuggestion.objects.create(slot=slot, category=ActivityCategory.TENNIS, title="T")
    api_client.force_authenticate(user=visitor)

    resp = api_client.post(f"/api/v1/activities/{activity.id}/interest/")
    assert resp.status_code == 201
    assert Interest.objects.filter(user=visitor, activity=activity).count() == 1

    # idempotent
    resp2 = api_client.post(f"/api/v1/activities/{activity.id}/interest/")
    assert resp2.status_code == 200
    assert Interest.objects.filter(user=visitor, activity=activity).count() == 1


@pytest.mark.django_db
def test_owner_cannot_express_interest_in_own_activity(api_client):
    owner = create_user(email="io2@example.com", first_name="Owner", last_name="I2")
    slot = make_slot(owner)
    activity = ActivitySuggestion.objects.create(slot=slot, category=ActivityCategory.TENNIS, title="T")
    api_client.force_authenticate(user=owner)

    resp = api_client.post(f"/api/v1/activities/{activity.id}/interest/")
    assert resp.status_code == 409
    assert resp.json()["detail"] == "You are the owner."
    assert not Interest.objects.filter(user=owner, activity=activity).exists()


@pytest.mark.django_db
def test_cannot_add_interest_without_access_or_closed_newcomer(api_client):
    owner = create_user(email="io3@example.com", first_name="Owner", last_name="I3")
    visitor = create_user(email="iv3@example.com", first_name="Vis", last_name="I3")
    slot = make_slot(owner, status=AvailabilitySlot.Status.CLOSED)
    activity = ActivitySuggestion.objects.create(
        slot=slot, category=ActivityCategory.TENNIS, title="T", status=ActivitySuggestion.Status.CLOSED
    )
    CalendarAccess.objects.create(creator=owner, visitor=visitor)
    api_client.force_authenticate(user=visitor)

    # newcomer cannot see/join closed activity
    resp = api_client.post(f"/api/v1/activities/{activity.id}/interest/")
    assert resp.status_code == 404


@pytest.mark.django_db
def test_remove_interest_and_closed_activity_removal(api_client):
    owner = create_user(email="io4@example.com", first_name="Owner", last_name="I4")
    visitor = create_user(email="iv4@example.com", first_name="Vis", last_name="I4")
    CalendarAccess.objects.create(creator=owner, visitor=visitor)
    slot = make_slot(owner, status=AvailabilitySlot.Status.CLOSED)
    activity = ActivitySuggestion.objects.create(
        slot=slot, category=ActivityCategory.TENNIS, title="T", status=ActivitySuggestion.Status.CLOSED
    )
    Interest.objects.create(user=visitor, activity=activity)
    api_client.force_authenticate(user=visitor)

    resp = api_client.delete(f"/api/v1/activities/{activity.id}/interest/")
    assert resp.status_code == 204
    assert not Interest.objects.filter(user=visitor, activity=activity).exists()


@pytest.mark.django_db
def test_owner_cannot_remove_interest_directly(api_client):
    owner = create_user(email="io6@example.com", first_name="Owner", last_name="I6")
    visitor = create_user(email="iv6@example.com", first_name="Vis", last_name="I6")
    CalendarAccess.objects.create(creator=owner, visitor=visitor)
    slot = make_slot(owner)
    activity = ActivitySuggestion.objects.create(slot=slot, category=ActivityCategory.TENNIS, title="T")
    interest = Interest.objects.create(user=visitor, activity=activity)
    api_client.force_authenticate(user=owner)

    resp = api_client.delete(f"/api/v1/activities/{activity.id}/interest/")
    assert resp.status_code == 409
    assert resp.json()["detail"] == "You are the owner."
    assert Interest.objects.filter(pk=interest.pk).exists()


@pytest.mark.django_db
def test_list_interested_users_owner_only_no_email(api_client):
    owner = create_user(email="io5@example.com", first_name="Owner", last_name="I5")
    visitor = create_user(email="iv5@example.com", first_name="Vis", last_name="I5")
    other = create_user(email="ix5@example.com", first_name="X", last_name="I5")
    CalendarAccess.objects.create(creator=owner, visitor=visitor)
    slot = make_slot(owner)
    activity = ActivitySuggestion.objects.create(slot=slot, category=ActivityCategory.TENNIS, title="T")
    Interest.objects.create(user=visitor, activity=activity)

    api_client.force_authenticate(user=owner)
    resp = api_client.get(f"/api/v1/activities/{activity.id}/interests/")
    assert resp.status_code == 200
    body = resp.json()
    assert len(body) == 1
    assert body[0]["first_name"] == "Vis"
    assert "email" not in body[0]
    assert "last_name" in body[0]

    api_client.force_authenticate(user=other)
    resp2 = api_client.get(f"/api/v1/activities/{activity.id}/interests/")
    assert resp2.status_code == 404
