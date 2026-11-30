from __future__ import annotations

from django.db import transaction
from django.db.models import Count, Q
from django.http import Http404
from django.utils import timezone
from rest_framework import exceptions

from accounts.models import User
from availability.models import AvailabilitySlot
from calendars.models import Calendar, CalendarAccess

# token_urlsafe(16) always produces 22 URL-safe characters.
SHARE_TOKEN_LENGTH = 22


@transaction.atomic
def get_or_create_calendar_for_user(user: User) -> Calendar:
    calendar, _ = Calendar.objects.get_or_create(owner=user)
    return calendar


def self_calendar_entry(*, user: User) -> dict:
    """Synthesize the user's own calendar without creating a self-access row."""
    calendar = get_or_create_calendar_for_user(user)
    owner = {
        "id": user.id,
        "first_name": user.first_name,
        "last_name": user.last_name,
    }
    slot_count = AvailabilitySlot.objects.filter(
        owner=user, start_datetime__gte=timezone.now()
    ).count()
    return {
        "id": calendar.id,
        "calendar_id": calendar.id,
        "creator": owner,
        "owner": owner,
        "slot_count": slot_count,
        "share_token": calendar.share_token,
        "share_slug": calendar.share_slug,
        "access_id": None,
        "archived_by_visitor": False,
        "first_accessed_at": None,
        "archived_at": None,
        "is_self": True,
    }


def get_calendar_by_share_token(share_token: str) -> Calendar:
    calendars = Calendar.objects.select_related("owner")
    calendar = calendars.filter(share_token=share_token).first()
    if calendar is not None:
        return calendar

    # Public links use "<first>-<last>-<token>"; accept the slug as well as the raw token.
    if len(share_token) > SHARE_TOKEN_LENGTH:
        candidate = calendars.filter(share_token=share_token[-SHARE_TOKEN_LENGTH:]).first()
        if candidate is not None and candidate.share_slug == share_token:
            return candidate
    raise Http404("Calendar not found")


@transaction.atomic
def resolve_shared_calendar(*, share_token: str, viewer) -> tuple[Calendar, CalendarAccess | None]:
    calendar = get_calendar_by_share_token(share_token)
    if not viewer.is_authenticated or calendar.owner_id == viewer.id:
        return calendar, None

    access, _ = CalendarAccess.objects.get_or_create(
        creator=calendar.owner,
        visitor=viewer,
        defaults={"first_accessed_at": timezone.now()},
    )
    # If previously archived, reopening shared URL should unarchive access (Stage 0 decision).
    if access.archived_by_visitor:
        access.archived_by_visitor = False
        access.archived_at = None
        access.save(update_fields=["archived_by_visitor", "archived_at"])
    return calendar, access


def accessible_calendars_queryset(*, visitor: User, archived: bool = False):
    return (
        CalendarAccess.objects.filter(visitor=visitor, archived_by_visitor=archived)
        .select_related("creator", "creator__calendar")
        .annotate(
            slot_count=Count(
                "creator__availability_slots",
                filter=Q(creator__availability_slots__start_datetime__gte=timezone.now()),
                distinct=True,
            )
        )
        .order_by("creator__first_name", "creator__last_name", "id")
    )


@transaction.atomic
def set_calendar_archived(*, access: CalendarAccess, archived: bool) -> CalendarAccess:
    if access.archived_by_visitor == archived:
        # Keep timestamp stable when no change; if archiving and timestamp missing, set it.
        if archived and access.archived_at is None:
            access.archived_at = timezone.now()
            access.save(update_fields=["archived_at"])
        return access
    access.archived_by_visitor = archived
    access.archived_at = timezone.now() if archived else None
    access.save(update_fields=["archived_by_visitor", "archived_at"])
    return access


@transaction.atomic
def set_user_blocked(*, access: CalendarAccess, blocked: bool) -> CalendarAccess:
    if access.blocked_by_creator == blocked:
        if blocked and access.blocked_at is None:
            access.blocked_at = timezone.now()
            access.save(update_fields=["blocked_at"])
        return access
    access.blocked_by_creator = blocked
    access.blocked_at = timezone.now() if blocked else None
    access.save(update_fields=["blocked_by_creator", "blocked_at"])
    return access


def get_access_for_visitor_or_404(*, visitor: User, pk: int) -> CalendarAccess:
    try:
        return CalendarAccess.objects.select_related("creator", "visitor", "creator__calendar").get(
            pk=pk, visitor=visitor
        )
    except CalendarAccess.DoesNotExist as exc:
        raise exceptions.NotFound("Not found.") from exc


def get_access_for_creator_or_404(*, creator: User, pk: int) -> CalendarAccess:
    try:
        return CalendarAccess.objects.select_related("creator", "visitor", "creator__calendar").get(
            pk=pk, creator=creator
        )
    except CalendarAccess.DoesNotExist as exc:
        raise exceptions.NotFound("Not found.") from exc
