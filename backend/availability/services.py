from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

from django.db import transaction
from django.utils import timezone
from rest_framework import exceptions

from activities.models import ActivitySuggestion
from availability.models import AvailabilitySlot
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


def my_slots_queryset(*, owner):
    cutoff = timezone.now() - timezone.timedelta(days=7)
    return (
        AvailabilitySlot.objects.filter(owner=owner, start_datetime__gte=cutoff)
        .prefetch_related("activities")
        .order_by("start_datetime", "id")
    )
