from __future__ import annotations

from dataclasses import dataclass

from django.db import transaction
from rest_framework import exceptions

from activities.models import ActivityCategory, ActivitySuggestion, Interest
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


@transaction.atomic
def confirm_activity(*, owner, activity_id: int) -> ActivitySuggestion:
    activity = _get_owner_activity(owner=owner, activity_id=activity_id)
    slot = AvailabilitySlot.objects.select_for_update().get(pk=activity.slot_id)

    if activity.status != ActivitySuggestion.Status.OPEN:
        raise ConflictError("Only open activities can be confirmed.")
    if slot.status != AvailabilitySlot.Status.OPEN:
        raise ConflictError("Only activities in open slots can be confirmed.")

    # Cancel all other activities in slot first to satisfy unique confirmed/closed constraint.
    ActivitySuggestion.objects.filter(slot=slot).exclude(pk=activity.pk).exclude(
        status=ActivitySuggestion.Status.CANCELLED
    ).update(status=ActivitySuggestion.Status.CANCELLED)

    activity.status = ActivitySuggestion.Status.CONFIRMED
    activity.save(update_fields=["status", "updated_at"])

    slot.status = AvailabilitySlot.Status.CONFIRMED
    slot.save(update_fields=["status", "updated_at"])
    activity.slot = slot
    return activity


@transaction.atomic
def close_activity(*, owner, activity_id: int) -> ActivitySuggestion:
    activity = _get_owner_activity(owner=owner, activity_id=activity_id)
    slot = AvailabilitySlot.objects.select_for_update().get(pk=activity.slot_id)

    if activity.status != ActivitySuggestion.Status.CONFIRMED:
        raise ConflictError("Only confirmed activities can be closed.")
    if slot.status != AvailabilitySlot.Status.CONFIRMED:
        raise ConflictError("Only confirmed slots can be closed through their confirmed activity.")

    activity.status = ActivitySuggestion.Status.CLOSED
    activity.save(update_fields=["status", "updated_at"])

    slot.status = AvailabilitySlot.Status.CLOSED
    slot.save(update_fields=["status", "updated_at"])
    activity.slot = slot
    return activity


@transaction.atomic
def reopen_activity(*, owner, activity_id: int) -> ActivitySuggestion:
    """Stage 0 decision: explicit reopen action for Closed->Confirmed."""
    activity = _get_owner_activity(owner=owner, activity_id=activity_id)
    slot = AvailabilitySlot.objects.select_for_update().get(pk=activity.slot_id)

    if activity.status != ActivitySuggestion.Status.CLOSED:
        raise ConflictError("Only closed activities can be reopened.")
    if slot.status != AvailabilitySlot.Status.CLOSED:
        raise ConflictError("Only closed slots can be reopened through their closed activity.")

    activity.status = ActivitySuggestion.Status.CONFIRMED
    activity.save(update_fields=["status", "updated_at"])

    slot.status = AvailabilitySlot.Status.CONFIRMED
    slot.save(update_fields=["status", "updated_at"])
    activity.slot = slot
    return activity


@transaction.atomic
def add_interest(*, user, activity_id: int) -> tuple[Interest, bool]:
    from availability.services import get_visible_slot_for_viewer, visible_activities_for_viewer

    try:
        activity = ActivitySuggestion.objects.select_related("slot", "slot__owner").get(pk=activity_id)
    except ActivitySuggestion.DoesNotExist as exc:
        raise exceptions.NotFound("Not found.") from exc

    if activity.slot.owner_id == user.id:
        raise ConflictError("You are the owner.")

    # Must be able to see slot/activity through normal visibility rules.
    slot = get_visible_slot_for_viewer(pk=activity.slot_id, viewer=user)
    visible_ids = {a.id for a in visible_activities_for_viewer(slot=slot, viewer=user)}
    if activity.id not in visible_ids:
        raise exceptions.NotFound("Not found.")

    interest, created = Interest.objects.get_or_create(user=user, activity=activity)
    return interest, created


@transaction.atomic
def remove_interest(*, user, activity_id: int) -> None:
    try:
        activity = ActivitySuggestion.objects.select_related("slot").get(pk=activity_id)
    except ActivitySuggestion.DoesNotExist as exc:
        raise exceptions.NotFound("Not found.") from exc

    # Owners never join their own activities; keep direct calls consistent with add_interest.
    if activity.slot.owner_id == user.id:
        raise ConflictError("You are the owner.")

    # Allow removal if interest exists, even for closed activity (spec: can still remove interest).
    deleted, _ = Interest.objects.filter(user=user, activity=activity).delete()
    if deleted:
        return
    # If no interest exists, 404 to avoid leaking existence.
    raise exceptions.NotFound("Not found.")


def list_interested_users(*, owner, activity_id: int):
    try:
        activity = ActivitySuggestion.objects.select_related("slot").get(pk=activity_id, slot__owner=owner)
    except ActivitySuggestion.DoesNotExist as exc:
        raise exceptions.NotFound("Not found.") from exc
    return (
        Interest.objects.filter(activity=activity)
        .select_related("user")
        .order_by("created_at", "id")
    )
