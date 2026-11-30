from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.services import create_user
from availability.models import AvailabilitySlot
from calendars.models import CalendarAccess


@pytest.fixture
def api_client():
    return APIClient()


@pytest.mark.django_db
def test_my_calendar_returns_share_info_no_email(api_client):
    user = create_user(email="me@example.com", first_name="John", last_name="Smith")
    api_client.force_authenticate(user=user)

    resp = api_client.get("/api/v1/calendars/me/")
    assert resp.status_code == 200
    body = resp.json()
    assert body["share_token"]
    assert body["share_slug"].endswith(body["share_token"])
    assert "john" in body["share_slug"]
    assert "email" not in body["owner"]
    assert resp["Cache-Control"] == "private, no-cache"
    assert "ETag" in resp


@pytest.mark.django_db
def test_shared_calendar_resolve_creates_access(api_client):
    owner = create_user(email="owner@example.com", first_name="Owner", last_name="One")
    visitor = create_user(email="visitor@example.com", first_name="Visitor", last_name="One")
    token = owner.calendar.share_token
    api_client.force_authenticate(user=visitor)

    resp = api_client.get(f"/api/v1/calendars/shared/{token}/")
    assert resp.status_code == 200
    body = resp.json()
    assert body["owner"]["first_name"] == "Owner"
    assert "email" not in body["owner"]
    assert body["access_id"] is not None
    assert CalendarAccess.objects.filter(creator=owner, visitor=visitor).count() == 1
    assert resp["Cache-Control"] == "no-store"

    # idempotent
    resp2 = api_client.get(f"/api/v1/calendars/shared/{token}/")
    assert resp2.status_code == 200
    assert CalendarAccess.objects.filter(creator=owner, visitor=visitor).count() == 1


@pytest.mark.django_db
def test_shared_calendar_resolves_named_slug(api_client):
    owner = create_user(email="slugowner@example.com", first_name="John", last_name="Smith")
    visitor = create_user(email="slugvisitor@example.com", first_name="Visitor", last_name="Slug")
    api_client.force_authenticate(user=visitor)

    resp = api_client.get(f"/api/v1/calendars/shared/{owner.calendar.share_slug}/")
    assert resp.status_code == 200
    assert resp.json()["owner"]["first_name"] == "John"
    assert CalendarAccess.objects.filter(creator=owner, visitor=visitor).exists()


@pytest.mark.django_db
def test_shared_resolve_owner_does_not_create_access(api_client):
    owner = create_user(email="owner2@example.com", first_name="Owner", last_name="Two")
    api_client.force_authenticate(user=owner)

    resp = api_client.get(f"/api/v1/calendars/shared/{owner.calendar.share_token}/")
    assert resp.status_code == 200
    assert resp.json()["access_id"] is None
    assert not CalendarAccess.objects.filter(creator=owner, visitor=owner).exists()


@pytest.mark.django_db
def test_shared_resolve_invalid_token_404(api_client):
    user = create_user(email="u3@example.com", first_name="U", last_name="Three")
    api_client.force_authenticate(user=user)
    resp = api_client.get("/api/v1/calendars/shared/not-a-real-token/")
    assert resp.status_code == 404


@pytest.mark.django_db
def test_archived_calendar_unarchives_on_shared_resolve(api_client):
    owner = create_user(email="owner4@example.com", first_name="Owner", last_name="Four")
    visitor = create_user(email="visitor4@example.com", first_name="Visitor", last_name="Four")
    access = CalendarAccess.objects.create(creator=owner, visitor=visitor, archived_by_visitor=True)
    api_client.force_authenticate(user=visitor)

    resp = api_client.get(f"/api/v1/calendars/shared/{owner.calendar.share_token}/")
    assert resp.status_code == 200
    access.refresh_from_db()
    assert access.archived_by_visitor is False
    assert access.archived_at is None


@pytest.mark.django_db
def test_accessible_calendars_excludes_archived_and_hides_blocked(api_client):
    owner1 = create_user(email="o5a@example.com", first_name="Alice", last_name="A")
    owner2 = create_user(email="o5b@example.com", first_name="Bob", last_name="B")
    visitor = create_user(email="v5@example.com", first_name="Visitor", last_name="Five")
    CalendarAccess.objects.create(creator=owner1, visitor=visitor, archived_by_visitor=False)
    CalendarAccess.objects.create(creator=owner2, visitor=visitor, archived_by_visitor=True)
    api_client.force_authenticate(user=visitor)

    resp = api_client.get("/api/v1/calendars/accessible/")
    assert resp.status_code == 200
    body = resp.json()
    shared = [item for item in body if not item.get("is_self")]
    assert len(shared) == 1
    assert shared[0]["creator"]["first_name"] == "Alice"
    assert "blocked_by_creator" not in shared[0]
    assert "blocked_at" not in shared[0]
    assert "email" not in shared[0]["creator"]


@pytest.mark.django_db
def test_archived_calendars_endpoint_lists_only_archived(api_client):
    active_owner = create_user(email="o5d@example.com", first_name="Alice", last_name="Active")
    archived_owner = create_user(email="o5e@example.com", first_name="Bob", last_name="Archived")
    visitor = create_user(email="v5d@example.com", first_name="Archived", last_name="Visitor")
    CalendarAccess.objects.create(creator=active_owner, visitor=visitor)
    archived = CalendarAccess.objects.create(
        creator=archived_owner, visitor=visitor, archived_by_visitor=True
    )
    start = timezone.now() + timedelta(days=1)
    AvailabilitySlot.objects.create(
        owner=archived_owner,
        start_datetime=start,
        end_datetime=start + timedelta(hours=1),
    )
    api_client.force_authenticate(user=visitor)

    resp = api_client.get("/api/v1/calendars/archived/")
    assert resp.status_code == 200
    body = resp.json()
    assert len(body) == 1
    entry = body[0]
    assert entry["id"] == archived.id
    assert entry["creator"]["first_name"] == "Bob"
    assert entry["archived_by_visitor"] is True
    assert entry["slot_count"] == 1
    assert "blocked_by_creator" not in entry
    assert "email" not in entry["creator"]


@pytest.mark.django_db
def test_accessible_calendars_count_upcoming_slots(api_client):
    owner = create_user(email="o5c@example.com", first_name="Count", last_name="Owner")
    visitor = create_user(email="v5c@example.com", first_name="Count", last_name="Visitor")
    CalendarAccess.objects.create(creator=owner, visitor=visitor)
    upcoming = timezone.now() + timedelta(days=1)
    past = timezone.now() - timedelta(days=1)
    for start in (upcoming, past):
        AvailabilitySlot.objects.create(
            owner=owner,
            start_datetime=start,
            end_datetime=start + timedelta(hours=1),
        )
    api_client.force_authenticate(user=visitor)

    resp = api_client.get("/api/v1/calendars/accessible/")
    assert resp.status_code == 200
    shared = next(item for item in resp.json() if not item.get("is_self"))
    assert shared["slot_count"] == 1


@pytest.mark.django_db
def test_accessible_calendars_includes_self_calendar_marker(api_client):
    user = create_user(email="self@example.com", first_name="Self", last_name="Owner")
    upcoming = timezone.now() + timedelta(days=1)
    past = timezone.now() - timedelta(days=1)
    for start in (upcoming, past):
        AvailabilitySlot.objects.create(
            owner=user,
            start_datetime=start,
            end_datetime=start + timedelta(hours=1),
        )
    api_client.force_authenticate(user=user)

    resp = api_client.get("/api/v1/calendars/accessible/")
    assert resp.status_code == 200
    self_entry = next(item for item in resp.json() if item.get("is_self") is True)
    assert self_entry["creator"]["id"] == user.id
    assert self_entry["owner"]["id"] == user.id
    assert self_entry["creator"]["first_name"] == "Self"
    assert "email" not in self_entry["creator"]
    assert self_entry["slot_count"] == 1
    assert not CalendarAccess.objects.filter(creator=user, visitor=user).exists()


@pytest.mark.django_db
def test_visitor_can_archive_and_unarchive(api_client):
    owner = create_user(email="o6@example.com", first_name="Owner", last_name="Six")
    visitor = create_user(email="v6@example.com", first_name="Visitor", last_name="Six")
    access = CalendarAccess.objects.create(creator=owner, visitor=visitor)
    api_client.force_authenticate(user=visitor)

    resp = api_client.patch(f"/api/v1/calendar-access/{access.id}/archive/", {"archived": True}, format="json")
    assert resp.status_code == 200
    access.refresh_from_db()
    assert access.archived_by_visitor is True
    assert access.archived_at is not None
    assert "blocked_by_creator" not in resp.json()

    resp2 = api_client.patch(f"/api/v1/calendar-access/{access.id}/archive/", {"archived": False}, format="json")
    assert resp2.status_code == 200
    access.refresh_from_db()
    assert access.archived_by_visitor is False
    assert access.archived_at is None


@pytest.mark.django_db
def test_owner_can_block_and_unblock_visitor(api_client):
    owner = create_user(email="o7@example.com", first_name="Owner", last_name="Seven")
    visitor = create_user(email="v7@example.com", first_name="Visitor", last_name="Seven")
    access = CalendarAccess.objects.create(creator=owner, visitor=visitor)
    api_client.force_authenticate(user=owner)

    resp = api_client.patch(f"/api/v1/calendar-access/{access.id}/block/", {"blocked": True}, format="json")
    assert resp.status_code == 200
    body = resp.json()
    assert body["blocked_by_creator"] is True
    assert body["blocked_at"] is not None
    assert "email" not in body["visitor"]

    resp2 = api_client.patch(f"/api/v1/calendar-access/{access.id}/block/", {"blocked": False}, format="json")
    assert resp2.status_code == 200
    access.refresh_from_db()
    assert access.blocked_by_creator is False
    assert access.blocked_at is None


@pytest.mark.django_db
def test_archive_block_wrong_user_404(api_client):
    owner = create_user(email="o8@example.com", first_name="Owner", last_name="Eight")
    visitor = create_user(email="v8@example.com", first_name="Visitor", last_name="Eight")
    other = create_user(email="x8@example.com", first_name="Other", last_name="Eight")
    access = CalendarAccess.objects.create(creator=owner, visitor=visitor)

    api_client.force_authenticate(user=other)
    assert api_client.patch(f"/api/v1/calendar-access/{access.id}/archive/", {"archived": True}, format="json").status_code == 404
    assert api_client.patch(f"/api/v1/calendar-access/{access.id}/block/", {"blocked": True}, format="json").status_code == 404

    # visitor cannot block, owner cannot archive via these endpoints
    api_client.force_authenticate(user=visitor)
    assert api_client.patch(f"/api/v1/calendar-access/{access.id}/block/", {"blocked": True}, format="json").status_code == 404
    api_client.force_authenticate(user=owner)
    assert api_client.patch(f"/api/v1/calendar-access/{access.id}/archive/", {"archived": True}, format="json").status_code == 404


@pytest.mark.django_db
def test_owner_can_list_accesses(api_client):
    owner = create_user(email="o9@example.com", first_name="Owner", last_name="Nine")
    v1 = create_user(email="v9a@example.com", first_name="V", last_name="One")
    v2 = create_user(email="v9b@example.com", first_name="V", last_name="Two")
    CalendarAccess.objects.create(creator=owner, visitor=v1)
    CalendarAccess.objects.create(creator=owner, visitor=v2, blocked_by_creator=True)
    api_client.force_authenticate(user=owner)

    resp = api_client.get("/api/v1/calendars/me/accesses/")
    assert resp.status_code == 200
    body = resp.json()
    assert len(body) == 2
    assert all("email" not in item["visitor"] for item in body)
    assert any(item["blocked_by_creator"] is True for item in body)
