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


@pytest.mark.django_db
def test_create_slot_owner_forced_and_status_open(api_client):
    user = create_user(email="owner@example.com", first_name="Owner", last_name="One")
    api_client.force_authenticate(user=user)
    start = (timezone.now() + timedelta(days=1)).isoformat()
    end = (timezone.now() + timedelta(days=1, hours=2)).isoformat()

    response = api_client.post(
        "/api/v1/slots/",
        {"start_datetime": start, "end_datetime": end},
        format="json",
    )

    assert response.status_code == 201
    body = response.json()
    assert body["status"] == "open"
    slot = AvailabilitySlot.objects.get(pk=body["id"])
    assert slot.owner_id == user.id


@pytest.mark.django_db
def test_create_slot_rejects_invalid_times_and_mass_assignment(api_client):
    user = create_user(email="owner2@example.com", first_name="Owner", last_name="Two")
    api_client.force_authenticate(user=user)
    start = timezone.now() + timedelta(days=1)
    end = start - timedelta(hours=1)

    response = api_client.post(
        "/api/v1/slots/",
        {
            "start_datetime": start.isoformat(),
            "end_datetime": end.isoformat(),
            "status": "closed",
            "owner": 999,
        },
        format="json",
    )

    assert response.status_code == 400
    body = response.json()
    assert body["code"] == "validation_error"


@pytest.mark.django_db
def test_list_my_slots_chronological_and_7_day_window(api_client):
    user = create_user(email="owner3@example.com", first_name="Owner", last_name="Three")
    api_client.force_authenticate(user=user)
    now = timezone.now()
    old = AvailabilitySlot.objects.create(
        owner=user,
        start_datetime=now - timedelta(days=8),
        end_datetime=now - timedelta(days=8, hours=-1),
    )
    boundary = AvailabilitySlot.objects.create(
        owner=user,
        start_datetime=now - timedelta(days=7) + timedelta(minutes=1),
        end_datetime=now - timedelta(days=7) + timedelta(hours=1),
    )
    future = AvailabilitySlot.objects.create(
        owner=user,
        start_datetime=now + timedelta(days=1),
        end_datetime=now + timedelta(days=1, hours=1),
    )
    middle = AvailabilitySlot.objects.create(
        owner=user,
        start_datetime=now - timedelta(days=1),
        end_datetime=now - timedelta(days=1, hours=-1),
    )

    response = api_client.get("/api/v1/slots/")
    assert response.status_code == 200
    ids = [item["id"] for item in response.json()]
    assert old.id not in ids
    assert boundary.id in ids
    assert middle.id in ids
    assert future.id in ids
    assert ids == sorted(ids, key=lambda i: next(s.start_datetime for s in [boundary, future, middle] if s.id == i))
    # explicit chronological check
    starts = [item["start_datetime"] for item in response.json()]
    assert starts == sorted(starts)


@pytest.mark.django_db
def test_owner_only_detail_returns_404_for_other_user(api_client):
    owner = create_user(email="owner4@example.com", first_name="Owner", last_name="Four")
    other = create_user(email="other4@example.com", first_name="Other", last_name="Four")
    start = timezone.now() + timedelta(days=1)
    slot = AvailabilitySlot.objects.create(
        owner=owner,
        start_datetime=start,
        end_datetime=start + timedelta(hours=1),
    )

    api_client.force_authenticate(user=other)
    response = api_client.get(f"/api/v1/slots/{slot.id}/")
    assert response.status_code == 404
    assert response.json()["code"] == "not_found"

    patch_response = api_client.patch(
        f"/api/v1/slots/{slot.id}/",
        {"start_datetime": (start + timedelta(hours=1)).isoformat()},
        format="json",
    )
    assert patch_response.status_code == 404

    cancel_response = api_client.post(f"/api/v1/slots/{slot.id}/cancel/")
    assert cancel_response.status_code == 404


@pytest.mark.django_db
def test_patch_updates_times_only_and_rejects_status_or_closed(api_client):
    user = create_user(email="owner5@example.com", first_name="Owner", last_name="Five")
    api_client.force_authenticate(user=user)
    start = timezone.now() + timedelta(days=1)
    slot = AvailabilitySlot.objects.create(
        owner=user,
        start_datetime=start,
        end_datetime=start + timedelta(hours=1),
    )

    new_start = start + timedelta(hours=2)
    new_end = start + timedelta(hours=3)
    response = api_client.patch(
        f"/api/v1/slots/{slot.id}/",
        {"start_datetime": new_start.isoformat(), "end_datetime": new_end.isoformat()},
        format="json",
    )
    assert response.status_code == 200
    slot.refresh_from_db()
    assert slot.start_datetime == new_start

    status_response = api_client.patch(
        f"/api/v1/slots/{slot.id}/",
        {"status": "closed"},
        format="json",
    )
    assert status_response.status_code == 400

    slot.status = AvailabilitySlot.Status.CLOSED
    slot.save(update_fields=["status"])
    closed_response = api_client.patch(
        f"/api/v1/slots/{slot.id}/",
        {"start_datetime": (new_start + timedelta(hours=1)).isoformat()},
        format="json",
    )
    assert closed_response.status_code == 409

    slot.status = AvailabilitySlot.Status.CANCELLED
    slot.save(update_fields=["status"])
    cancelled_response = api_client.patch(
        f"/api/v1/slots/{slot.id}/",
        {"start_datetime": (new_start + timedelta(hours=1)).isoformat()},
        format="json",
    )
    assert cancelled_response.status_code == 409


@pytest.mark.django_db
def test_cancel_slot_cascades_to_activities(api_client):
    user = create_user(email="owner6@example.com", first_name="Owner", last_name="Six")
    api_client.force_authenticate(user=user)
    start = timezone.now() + timedelta(days=1)
    slot = AvailabilitySlot.objects.create(
        owner=user,
        start_datetime=start,
        end_datetime=start + timedelta(hours=1),
    )
    a1 = ActivitySuggestion.objects.create(
        slot=slot, category=ActivityCategory.TENNIS, title="Tennis", status=ActivitySuggestion.Status.OPEN
    )
    a2 = ActivitySuggestion.objects.create(
        slot=slot, category=ActivityCategory.COFFEE, title="Coffee", status=ActivitySuggestion.Status.OPEN
    )

    response = api_client.post(f"/api/v1/slots/{slot.id}/cancel/")
    assert response.status_code == 200
    slot.refresh_from_db()
    a1.refresh_from_db()
    a2.refresh_from_db()
    assert slot.status == AvailabilitySlot.Status.CANCELLED
    assert a1.status == ActivitySuggestion.Status.CANCELLED
    assert a2.status == ActivitySuggestion.Status.CANCELLED


@pytest.mark.django_db
def test_no_direct_close_slot_route_and_caching_headers(api_client):
    user = create_user(email="owner7@example.com", first_name="Owner", last_name="Seven")
    api_client.force_authenticate(user=user)
    start = timezone.now() + timedelta(days=1)
    slot = AvailabilitySlot.objects.create(
        owner=user,
        start_datetime=start,
        end_datetime=start + timedelta(hours=1),
    )

    close_response = api_client.post(f"/api/v1/slots/{slot.id}/close/")
    assert close_response.status_code == 404

    get_response = api_client.get("/api/v1/slots/")
    assert get_response.status_code == 200
    assert get_response["Cache-Control"] == "private, no-cache"
    assert "ETag" in get_response
    assert "Cookie" in get_response["Vary"]

    not_modified = api_client.get("/api/v1/slots/", HTTP_IF_NONE_MATCH=get_response["ETag"])
    assert not_modified.status_code == 304

    create_response = api_client.post(
        "/api/v1/slots/",
        {
            "start_datetime": (start + timedelta(days=1)).isoformat(),
            "end_datetime": (start + timedelta(days=1, hours=1)).isoformat(),
        },
        format="json",
    )
    assert create_response.status_code == 201
    assert create_response["Cache-Control"] == "no-store"
