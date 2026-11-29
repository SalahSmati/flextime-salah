from __future__ import annotations

import secrets

from django.conf import settings
from django.db import models
from django.db.models import F, Q
from django.utils.text import slugify


def generate_share_token() -> str:
    # token_urlsafe(16) yields 22 chars; sufficiently random and URL-safe.
    return secrets.token_urlsafe(16)


class Calendar(models.Model):
    owner = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="calendar",
    )
    share_token = models.CharField(
        max_length=64,
        unique=True,
        default=generate_share_token,
        editable=False,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]

    def __str__(self) -> str:
        return f"Calendar({self.owner_id})"

    @property
    def share_slug(self) -> str:
        first = slugify(self.owner.first_name) or "user"
        last = slugify(self.owner.last_name) or "calendar"
        return f"{first}-{last}-{self.share_token}"


class CalendarAccess(models.Model):
    creator = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="calendar_accesses_as_creator",
    )
    visitor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="calendar_accesses_as_visitor",
    )
    blocked_by_creator = models.BooleanField(default=False)
    archived_by_visitor = models.BooleanField(default=False)
    first_accessed_at = models.DateTimeField(auto_now_add=True)
    blocked_at = models.DateTimeField(null=True, blank=True)
    archived_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["creator", "visitor"],
                name="calendars_access_creator_visitor_unique",
            ),
            models.CheckConstraint(
                condition=~Q(creator=F("visitor")),
                name="calendars_access_creator_not_visitor",
            ),
        ]
        indexes = [
            models.Index(fields=["creator", "visitor"], name="cal_access_creator_visitor_idx"),
            models.Index(fields=["visitor", "archived_by_visitor"], name="cal_access_visitor_arch_idx"),
        ]
        ordering = ["id"]

    def __str__(self) -> str:
        return f"CalendarAccess({self.creator_id}->{self.visitor_id})"
