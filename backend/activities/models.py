from __future__ import annotations

from django.conf import settings
from django.db import models
from django.db.models import Q


class ActivityCategory(models.TextChoices):
    TENNIS = "tennis", "Tennis"
    RUNNING = "running", "Running"
    HIKING = "hiking", "Hiking"
    CYCLING = "cycling", "Cycling"
    SWIMMING = "swimming", "Swimming"
    FOOTBALL = "football", "Football"
    BASKETBALL = "basketball", "Basketball"
    YOGA = "yoga", "Yoga"
    FITNESS = "fitness", "Fitness"
    BOARD_GAMES = "board_games", "Board Games"
    VIDEO_GAMES = "video_games", "Video Games"
    CINEMA = "cinema", "Cinema"
    MUSEUM = "museum", "Museum"
    RESTAURANT = "restaurant", "Restaurant"
    COFFEE = "coffee", "Coffee"
    DRINKS = "drinks", "Drinks"
    LANGUAGE_EXCHANGE = "language_exchange", "Language Exchange"
    NETWORKING = "networking", "Networking"
    VOLUNTEERING = "volunteering", "Volunteering"
    OTHER = "other", "Other"


class ActivitySuggestion(models.Model):
    class Status(models.TextChoices):
        OPEN = "open", "Open"
        CONFIRMED = "confirmed", "Confirmed"
        CLOSED = "closed", "Closed"
        CANCELLED = "cancelled", "Cancelled"

    slot = models.ForeignKey(
        "availability.AvailabilitySlot",
        on_delete=models.CASCADE,
        related_name="activities",
    )
    category = models.CharField(max_length=32, choices=ActivityCategory.choices)
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["slot"],
                condition=Q(status__in=["confirmed", "closed"]),
                name="activities_one_confirmed_or_closed_per_slot",
            ),
        ]
        indexes = [
            models.Index(fields=["slot", "status"], name="activity_slot_status_idx"),
        ]
        ordering = ["id"]

    def __str__(self) -> str:
        return f"Activity({self.slot_id}:{self.title})"


class Interest(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="interests",
    )
    activity = models.ForeignKey(
        ActivitySuggestion,
        on_delete=models.CASCADE,
        related_name="interests",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "activity"],
                name="activities_interest_user_activity_unique",
            ),
        ]
        indexes = [
            models.Index(fields=["activity", "created_at"], name="interest_activity_created_idx"),
            models.Index(fields=["user", "activity"], name="interest_user_activity_idx"),
        ]
        ordering = ["created_at", "id"]

    def __str__(self) -> str:
        return f"Interest({self.user_id}->{self.activity_id})"
