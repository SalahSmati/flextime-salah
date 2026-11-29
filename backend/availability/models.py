from __future__ import annotations

from django.conf import settings
from django.db import models
from django.db.models import F, Q


class AvailabilitySlot(models.Model):
    class Status(models.TextChoices):
        OPEN = "open", "Open"
        CONFIRMED = "confirmed", "Confirmed"
        CLOSED = "closed", "Closed"
        CANCELLED = "cancelled", "Cancelled"

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="availability_slots",
    )
    start_datetime = models.DateTimeField()
    end_datetime = models.DateTimeField()
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=Q(end_datetime__gt=F("start_datetime")),
                name="availability_slot_end_after_start",
            ),
        ]
        indexes = [
            models.Index(fields=["owner", "start_datetime"], name="slot_owner_start_idx"),
            models.Index(fields=["status"], name="slot_status_idx"),
        ]
        ordering = ["start_datetime", "id"]

    def __str__(self) -> str:
        return f"Slot({self.owner_id}:{self.start_datetime}->{self.end_datetime})"
