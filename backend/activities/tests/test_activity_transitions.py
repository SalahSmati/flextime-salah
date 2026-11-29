from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.services import create_user
from activities.models import ActivityCategory, ActivitySuggestion
from availability.models import AvailabilitySlot


@pytest.fixture
def api_client():
    return APIClient()


def make_slot(owner, *, status=AvailabilitySlot.Status.OPEN):
    start = timezone.now() + timedelta(days=1)
    return AvailabilitySlot.objects.create(
        owner=owner,
        start_datetime=start,
        end_datetime=start + timedelta(hours=2),
        status=status,
    )


@pytest.mark.django_db
def test_confirm_activity_confirms_slot_and_cancels_siblings(api_client):
    owner = create_user(email="t1@example.com", first_name="T", last_name="One")
    slot = make_slot(owner)
    a1 = ActivitySuggestion.objects.create(slot=slot, category=ActivityCategory.TENNIS, title="A1")
    a2 = ActivitySuggestion.objects.create(slot=slot, category=ActivityCategory.COFFEE, title="A2")
    a3 = ActivitySuggestion.objects.create(slot=slot, category=ActivityCategory.RUNNING, title="A3")
    api_client.force_authenticate(user=owner)

    resp = api_client.post(f"/api/v1/activities/{a2.id}/confirm/")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "confirmed"

    slot.refresh_from_db()
    a1.refresh_from_db()
    a2.refresh_from_db()
    a3.refresh_from_db()
    assert slot.status == AvailabilitySlot.Status.CONFIRMED
    assert a2.status == ActivitySuggestion.Status.CONFIRMED
    assert a1.status == ActivitySuggestion.Status.CANCELLED
    assert a3.status == ActivitySuggestion.Status.CANCELLED


@pytest.mark.django_db
def test_close_confirmed_activity_closes_slot(api_client):
    owner = create_user(email="t2@example.com", first_name="T", last_name="Two")
    slot = make_slot(owner, status=AvailabilitySlot.Status.CONFIRMED)
    a = ActivitySuggestion.objects.create(
        slot=slot, category=ActivityCategory.TENNIS, title="A", status=ActivitySuggestion.Status.CONFIRMED
    )
    api_client.force_authenticate(user=owner)

    resp = api_client.post(f"/api/v1/activities/{a.id}/close/")
    assert resp.status_code == 200
    a.refresh_from_db()
    slot.refresh_from_db()
    assert a.status == ActivitySuggestion.Status.CLOSED
    assert slot.status == AvailabilitySlot.Status.CLOSED


@pytest.mark.django_db
def test_reopen_closed_activity_reopens_slot(api_client):
    owner = create_user(email="t3@example.com", first_name="T", last_name="Three")
    slot = make_slot(owner, status=AvailabilitySlot.Status.CLOSED)
    a = ActivitySuggestion.objects.create(
        slot=slot, category=ActivityCategory.TENNIS, title="A", status=ActivitySuggestion.Status.CLOSED
    )
    api_client.force_authenticate(user=owner)

    resp = api_client.post(f"/api/v1/activities/{a.id}/reopen/")
    assert resp.status_code == 200
    a.refresh_from_db()
    slot.refresh_from_db()
    assert a.status == ActivitySuggestion.Status.CONFIRMED
    assert slot.status == AvailabilitySlot.Status.CONFIRMED


@pytest.mark.django_db
def test_invalid_transitions_return_409(api_client):
    owner = create_user(email="t4@example.com", first_name="T", last_name="Four")
    slot = make_slot(owner)
    open_a = ActivitySuggestion.objects.create(slot=slot, category=ActivityCategory.TENNIS, title="Open")
    api_client.force_authenticate(user=owner)

    # cannot close/reopen an open activity
    assert api_client.post(f"/api/v1/activities/{open_a.id}/close/").status_code == 409
    assert api_client.post(f"/api/v1/activities/{open_a.id}/reopen/").status_code == 409

    # confirm it, then cannot confirm again / cannot reopen confirmed
    assert api_client.post(f"/api/v1/activities/{open_a.id}/confirm/").status_code == 200
    assert api_client.post(f"/api/v1/activities/{open_a.id}/confirm/").status_code == 409
    assert api_client.post(f"/api/v1/activities/{open_a.id}/reopen/").status_code == 409


@pytest.mark.django_db
def test_transition_owner_only(api_client):
    owner = create_user(email="t5@example.com", first_name="T", last_name="Five")
    other = create_user(email="t5b@example.com", first_name="T", last_name="FiveB")
    slot = make_slot(owner)
    a = ActivitySuggestion.objects.create(slot=slot, category=ActivityCategory.TENNIS, title="A")
    api_client.force_authenticate(user=other)

    assert api_client.post(f"/api/v1/activities/{a.id}/confirm/").status_code == 404
    assert api_client.post(f"/api/v1/activities/{a.id}/close/").status_code == 404
    assert api_client.post(f"/api/v1/activities/{a.id}/reopen/").status_code == 404
