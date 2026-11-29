from __future__ import annotations

from dataclasses import dataclass

from django.db import transaction
from rest_framework import exceptions

from activities.models import ActivityCategory, ActivitySuggestion
from availability.models import AvailabilitySlot
from common.exceptions import ConflictError


@dataclass
class ActivityCreateData:
    category: str
    title: str
    description: str = ""


@dataclass
class ActivityUpdateData:
    category: str | None = None
    title: str | None = None
    description: str | None = None


def _get_owner_slot(*, owner, slot_id: int) -> AvailabilitySlot:
    try:
        return AvailabilitySlot.objects.get(pk=slot_id, owner=owner)
    except AvailabilitySlot.DoesNotExist as exc:
        raise exceptions.NotFound("Not found.") from exc


def _get_owner_activity(*, owner, activity_id: int) -> ActivitySuggestion:
    try:
        return ActivitySuggestion.objects.select_related("slot").get(
            pk=activity_id, slot__owner=owner
        )
    except ActivitySuggestion.DoesNotExist as exc:
        raise exceptions.NotFound("Not found.") from exc


@transaction.atomic
def create_activity(*, owner, slot_id: int, data: ActivityCreateData) -> ActivitySuggestion:
    slot = _get_owner_slot(owner=owner, slot_id=slot_id)
    if slot.status != AvailabilitySlot.Status.OPEN:
        raise ConflictError("Activities can only be created on open slots.")

    category = data.category
    if category not in ActivityCategory.values:
        raise exceptions.ValidationError({"category": ["Invalid category."]})

    title = (data.title or "").strip()
    if not title:
        raise exceptions.ValidationError({"title": ["This field may not be blank."]})

    activity = ActivitySuggestion.objects.create(
        slot=slot,
        category=category,
        title=title,
        description=data.description or "",
        status=ActivitySuggestion.Status.OPEN,
    )
    return activity


@transaction.atomic
def update_activity(*, owner, activity_id: int, data: ActivityUpdateData) -> ActivitySuggestion:
    activity = _get_owner_activity(owner=owner, activity_id=activity_id)
    if activity.status != ActivitySuggestion.Status.OPEN:
        raise ConflictError("Only open activities can be updated.")

    update_fields: list[str] = []
    if data.category is not None:
        if data.category not in ActivityCategory.values:
            raise exceptions.ValidationError({"category": ["Invalid category."]})
        activity.category = data.category
        update_fields.append("category")
    if data.title is not None:
        title = data.title.strip()
        if not title:
            raise exceptions.ValidationError({"title": ["This field may not be blank."]})
        activity.title = title
        update_fields.append("title")
    if data.description is not None:
        activity.description = data.description
        update_fields.append("description")

    if not update_fields:
        raise exceptions.ValidationError({"detail": ["At least one field must be provided."]})

    update_fields.append("updated_at")
    activity.save(update_fields=update_fields)
    return activity


@transaction.atomic
def cancel_activity(*, owner, activity_id: int) -> ActivitySuggestion:
    activity = _get_owner_activity(owner=owner, activity_id=activity_id)
    if activity.status == ActivitySuggestion.Status.CANCELLED:
        return activity

    slot = activity.slot
    previous_status = activity.status
    activity.status = ActivitySuggestion.Status.CANCELLED
    activity.save(update_fields=["status", "updated_at"])

    # Stage 0 decision: cancelling Confirmed/Closed activity reverts slot to Open.
    if previous_status in {
        ActivitySuggestion.Status.CONFIRMED,
        ActivitySuggestion.Status.CLOSED,
    } and slot.status in {AvailabilitySlot.Status.CONFIRMED, AvailabilitySlot.Status.CLOSED}:
        slot.status = AvailabilitySlot.Status.OPEN
        slot.save(update_fields=["status", "updated_at"])

    return activity
