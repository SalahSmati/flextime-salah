from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.services import create_user
from activities.models import ActivityCategory, ActivitySuggestion, Interest
from availability.models import AvailabilitySlot


@pytest.fixture
def api_client():
    return APIClient()


def make_slot(owner, *, status=AvailabilitySlot.Status.OPEN, days=1):
    start = timezone.now() + timedelta(days=days)
    return AvailabilitySlot.objects.create(
        owner=owner,
        start_datetime=start,
        end_datetime=start + timedelta(hours=2),
        status=status,
    )


@pytest.mark.django_db
def test_owner_can_create_activity_on_open_slot(api_client):
    owner = create_user(email="a1@example.com", first_name="A", last_name="One")
    slot = make_slot(owner)
    api_client.force_authenticate(user=owner)

    resp = api_client.post(
        f"/api/v1/slots/{slot.id}/activities/",
        {"category": "tennis", "title": "Tennis", "description": "Casual"},
        format="json",
    )

    assert resp.status_code == 201
    body = resp.json()
    assert body["slot"] == slot.id
    assert body["category"] == "tennis"
    assert body["status"] == "open"
    assert body["title"] == "Tennis"
    assert ActivitySuggestion.objects.filter(slot=slot).count() == 1


@pytest.mark.django_db
def test_create_activity_rejected_on_non_open_slot(api_client):
    owner = create_user(email="a2@example.com", first_name="A", last_name="Two")
    slot = make_slot(owner, status=AvailabilitySlot.Status.CANCELLED)
    api_client.force_authenticate(user=owner)

    resp = api_client.post(
        f"/api/v1/slots/{slot.id}/activities/",
        {"category": "tennis", "title": "Tennis"},
        format="json",
    )
    assert resp.status_code == 409


@pytest.mark.django_db
def test_create_activity_404_for_other_users_slot(api_client):
    owner = create_user(email="a3o@example.com", first_name="A", last_name="Three")
    other = create_user(email="a3x@example.com", first_name="B", last_name="Three")
    slot = make_slot(owner)
    api_client.force_authenticate(user=other)

    resp = api_client.post(
        f"/api/v1/slots/{slot.id}/activities/",
        {"category": "tennis", "title": "Tennis"},
        format="json",
    )
    assert resp.status_code == 404


@pytest.mark.django_db
def test_create_activity_validation(api_client):
    owner = create_user(email="a4@example.com", first_name="A", last_name="Four")
    slot = make_slot(owner)
    api_client.force_authenticate(user=owner)

    bad_cat = api_client.post(
        f"/api/v1/slots/{slot.id}/activities/",
        {"category": "not-real", "title": "X"},
        format="json",
    )
    assert bad_cat.status_code == 400

    blank = api_client.post(
        f"/api/v1/slots/{slot.id}/activities/",
        {"category": "tennis", "title": "   "},
        format="json",
    )
    assert blank.status_code == 400

    mass = api_client.post(
        f"/api/v1/slots/{slot.id}/activities/",
        {"category": "tennis", "title": "T", "status": "confirmed", "id": 99},
        format="json",
    )
    assert mass.status_code == 400


@pytest.mark.django_db
def test_activity_interested_count_reflects_interests(api_client):
    owner = create_user(email="ac@example.com", first_name="Count", last_name="Owner")
    interested = create_user(email="ic@example.com", first_name="Count", last_name="Visitor")
    activity = ActivitySuggestion.objects.create(
        slot=make_slot(owner), category=ActivityCategory.TENNIS, title="T"
    )
    Interest.objects.create(user=interested, activity=activity)
    api_client.force_authenticate(user=owner)

    resp = api_client.get(f"/api/v1/activities/{activity.id}/")
    assert resp.status_code == 200
    assert resp.json()["interested_count"] == 1


@pytest.mark.django_db
def test_owner_can_get_and_patch_open_activity(api_client):
    owner = create_user(email="a5@example.com", first_name="A", last_name="Five")
    slot = make_slot(owner)
    activity = ActivitySuggestion.objects.create(
        slot=slot, category=ActivityCategory.TENNIS, title="Old", description="", status=ActivitySuggestion.Status.OPEN
    )
    api_client.force_authenticate(user=owner)

    get_resp = api_client.get(f"/api/v1/activities/{activity.id}/")
    assert get_resp.status_code == 200
    assert get_resp["Cache-Control"] == "private, no-cache"
    assert "ETag" in get_resp

    not_mod = api_client.get(f"/api/v1/activities/{activity.id}/", HTTP_IF_NONE_MATCH=get_resp["ETag"])
    assert not_mod.status_code == 304

    patch = api_client.patch(
        f"/api/v1/activities/{activity.id}/",
        {"title": "New", "category": "coffee", "description": "Hi"},
        format="json",
    )
    assert patch.status_code == 200
    body = patch.json()
    assert body["title"] == "New"
    assert body["category"] == "coffee"
    assert body["description"] == "Hi"

    bad_patch = api_client.patch(
        f"/api/v1/activities/{activity.id}/",
        {"status": "closed"},
        format="json",
    )
    assert bad_patch.status_code == 400


@pytest.mark.django_db
def test_patch_non_open_activity_rejected(api_client):
    owner = create_user(email="a6@example.com", first_name="A", last_name="Six")
    slot = make_slot(owner, status=AvailabilitySlot.Status.CONFIRMED)
    activity = ActivitySuggestion.objects.create(
        slot=slot, category=ActivityCategory.TENNIS, title="T", status=ActivitySuggestion.Status.CONFIRMED
    )
    api_client.force_authenticate(user=owner)

    resp = api_client.patch(f"/api/v1/activities/{activity.id}/", {"title": "No"}, format="json")
    assert resp.status_code == 409


@pytest.mark.django_db
def test_cancel_open_activity(api_client):
    owner = create_user(email="a7@example.com", first_name="A", last_name="Seven")
    slot = make_slot(owner)
    activity = ActivitySuggestion.objects.create(
        slot=slot, category=ActivityCategory.TENNIS, title="T", status=ActivitySuggestion.Status.OPEN
    )
    api_client.force_authenticate(user=owner)

    resp = api_client.post(f"/api/v1/activities/{activity.id}/cancel/")
    assert resp.status_code == 200
    assert resp.json()["status"] == "cancelled"
    assert resp["Cache-Control"] == "no-store"
    activity.refresh_from_db()
    assert activity.status == ActivitySuggestion.Status.CANCELLED


@pytest.mark.django_db
def test_cancel_confirmed_activity_reverts_slot_to_open(api_client):
    owner = create_user(email="a8@example.com", first_name="A", last_name="Eight")
    slot = make_slot(owner, status=AvailabilitySlot.Status.CONFIRMED)
    activity = ActivitySuggestion.objects.create(
        slot=slot, category=ActivityCategory.TENNIS, title="T", status=ActivitySuggestion.Status.CONFIRMED
    )
    api_client.force_authenticate(user=owner)

    resp = api_client.post(f"/api/v1/activities/{activity.id}/cancel/")
    assert resp.status_code == 200
    activity.refresh_from_db()
    slot.refresh_from_db()
    assert activity.status == ActivitySuggestion.Status.CANCELLED
    assert slot.status == AvailabilitySlot.Status.OPEN


@pytest.mark.django_db
def test_cancel_closed_activity_reverts_slot_to_open(api_client):
    owner = create_user(email="a9@example.com", first_name="A", last_name="Nine")
    slot = make_slot(owner, status=AvailabilitySlot.Status.CLOSED)
    activity = ActivitySuggestion.objects.create(
        slot=slot, category=ActivityCategory.TENNIS, title="T", status=ActivitySuggestion.Status.CLOSED
    )
    api_client.force_authenticate(user=owner)

    resp = api_client.post(f"/api/v1/activities/{activity.id}/cancel/")
    assert resp.status_code == 200
    activity.refresh_from_db()
    slot.refresh_from_db()
    assert activity.status == ActivitySuggestion.Status.CANCELLED
    assert slot.status == AvailabilitySlot.Status.OPEN


@pytest.mark.django_db
def test_activity_owner_only_404(api_client):
    owner = create_user(email="a10o@example.com", first_name="A", last_name="Ten")
    other = create_user(email="a10x@example.com", first_name="B", last_name="Ten")
    slot = make_slot(owner)
    activity = ActivitySuggestion.objects.create(
        slot=slot, category=ActivityCategory.TENNIS, title="T", status=ActivitySuggestion.Status.OPEN
    )
    api_client.force_authenticate(user=other)

    assert api_client.get(f"/api/v1/activities/{activity.id}/").status_code == 404
    assert api_client.patch(f"/api/v1/activities/{activity.id}/", {"title": "X"}, format="json").status_code == 404
    assert api_client.post(f"/api/v1/activities/{activity.id}/cancel/").status_code == 404
