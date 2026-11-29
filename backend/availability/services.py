from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

from django.db import transaction
from django.db.models import Count, Prefetch
from django.utils import timezone
from rest_framework import exceptions

from activities.models import ActivitySuggestion, Interest
from availability.models import AvailabilitySlot
from calendars.models import CalendarAccess
from common.exceptions import ConflictError


@dataclass
class SlotCreateData:
    start_datetime: datetime
    end_datetime: datetime


@dataclass
class SlotUpdateData:
    start_datetime: datetime | None = None
    end_datetime: datetime | None = None


def _validate_window(start_datetime: datetime, end_datetime: datetime) -> None:
    if end_datetime <= start_datetime:
        raise exceptions.ValidationError({"end_datetime": ["end_datetime must be after start_datetime."]})


@transaction.atomic
def create_slot(*, owner, data: SlotCreateData) -> AvailabilitySlot:
    _validate_window(data.start_datetime, data.end_datetime)
    slot = AvailabilitySlot.objects.create(
        owner=owner,
        start_datetime=data.start_datetime,
        end_datetime=data.end_datetime,
        status=AvailabilitySlot.Status.OPEN,
    )
    return slot


@transaction.atomic
def update_slot_times(*, slot: AvailabilitySlot, data: SlotUpdateData) -> AvailabilitySlot:
    if slot.status in {AvailabilitySlot.Status.CANCELLED, AvailabilitySlot.Status.CLOSED}:
        raise ConflictError("Cancelled or closed slots cannot be updated.")

    start_datetime = data.start_datetime if data.start_datetime is not None else slot.start_datetime
    end_datetime = data.end_datetime if data.end_datetime is not None else slot.end_datetime
    _validate_window(start_datetime, end_datetime)

    slot.start_datetime = start_datetime
    slot.end_datetime = end_datetime
    slot.save(update_fields=["start_datetime", "end_datetime", "updated_at"])
    return slot


@transaction.atomic
def cancel_slot(*, slot: AvailabilitySlot) -> AvailabilitySlot:
    if slot.status == AvailabilitySlot.Status.CANCELLED:
        return slot
    if slot.status == AvailabilitySlot.Status.CLOSED:
        raise ConflictError("Closed slots cannot be cancelled directly.")

    slot.status = AvailabilitySlot.Status.CANCELLED
    slot.save(update_fields=["status", "updated_at"])
    ActivitySuggestion.objects.filter(slot=slot).exclude(
        status=ActivitySuggestion.Status.CANCELLED
    ).update(status=ActivitySuggestion.Status.CANCELLED)
    return slot


def _cutoff():
    return timezone.now() - timezone.timedelta(days=7)


def prefetch_activities_with_counts():
    """Prefetch activities with their interest counts to avoid per-activity COUNTs."""
    return Prefetch(
        "activities",
        queryset=ActivitySuggestion.objects.annotate(
            interested_count=Count("interests")
        ).prefetch_related(
            Prefetch(
                "interests",
                queryset=Interest.objects.select_related("user"),
                to_attr="interest_previews",
            )
        ),
    )


def my_slots_queryset(*, owner):
    return (
        AvailabilitySlot.objects.filter(owner=owner, start_datetime__gte=_cutoff())
        .prefetch_related(prefetch_activities_with_counts())
        .order_by("start_datetime", "id")
    )


def _active_access(*, creator_id: int, visitor_id: int) -> CalendarAccess | None:
    try:
        return CalendarAccess.objects.get(creator_id=creator_id, visitor_id=visitor_id)
    except CalendarAccess.DoesNotExist:
        return None


def _slot_visible_to_visitor(slot: AvailabilitySlot, access: CalendarAccess) -> bool:
    # Archived access: not visible in calendar lists/detail through access relationship.
    if access.archived_by_visitor:
        return False
    # Blocked: no newly created slots after blocked_at. Historical preserved.
    if access.blocked_by_creator and access.blocked_at and slot.created_at > access.blocked_at:
        return False
    return True


def visible_activities_for_viewer(*, slot: AvailabilitySlot, viewer):
    """Return activities visible to viewer for a slot. Owner sees all."""
    activities = list(slot.activities.all())
    if slot.owner_id == viewer.id:
        return activities

    visible = []
    for activity in activities:
        if activity.status == ActivitySuggestion.Status.CANCELLED:
            # Cancelled activities hidden from visitors (confirmation losers / cancelled).
            continue
        if activity.status == ActivitySuggestion.Status.CLOSED:
            # Closed confirmed activity: only users who previously expressed interest can see it.
            if Interest.objects.filter(activity=activity, user=viewer).exists():
                visible.append(activity)
            continue
        # OPEN/CONFIRMED visible
        visible.append(activity)
    return visible


def visible_calendar_slots_queryset(*, owner, viewer):
    """Slots on owner's calendar visible to viewer. Viewer can be owner or visitor with access."""
    if owner.id == viewer.id:
        return my_slots_queryset(owner=owner)

    access = _active_access(creator_id=owner.id, visitor_id=viewer.id)
    if access is None or access.archived_by_visitor:
        return AvailabilitySlot.objects.none()

    qs = (
        AvailabilitySlot.objects.filter(owner=owner, start_datetime__gte=_cutoff())
        .prefetch_related(prefetch_activities_with_counts())
        .order_by("start_datetime", "id")
    )
    # Block filter in DB where possible: if blocked, only slots created <= blocked_at.
    if access.blocked_by_creator and access.blocked_at:
        qs = qs.filter(created_at__lte=access.blocked_at)
    return qs


def get_visible_slot_for_viewer(*, pk: int, viewer) -> AvailabilitySlot:
    slot = (
        AvailabilitySlot.objects.prefetch_related(prefetch_activities_with_counts())
        .filter(pk=pk)
        .first()
    )
    if slot is None:
        raise exceptions.NotFound("Not found.")

    if slot.owner_id == viewer.id:
        return slot

    # The 7-day window applies to visitor-facing calendar views. Owners can
    # still open the detail of older slots by id; list views filter separately.
    if slot.start_datetime < _cutoff():
        raise exceptions.NotFound("Not found.")

    access = _active_access(creator_id=slot.owner_id, visitor_id=viewer.id)
    if access is None:
        raise exceptions.NotFound("Not found.")
    if not _slot_visible_to_visitor(slot, access):
        raise exceptions.NotFound("Not found.")
    return slot
