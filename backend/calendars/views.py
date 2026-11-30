from __future__ import annotations

from django.db.models import Q
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from availability.serializers import SlotSerializer
from availability.services import prefetch_activities_with_counts, visible_calendar_slots_queryset
from calendars.models import Calendar, CalendarAccess
from calendars.serializers import (
    AccessibleCalendarSerializer,
    ArchiveCalendarSerializer,
    BlockUserSerializer,
    MyCalendarSerializer,
    OwnerCalendarAccessSerializer,
    SharedCalendarSerializer,
)
from calendars.services import (
    accessible_calendars_queryset,
    get_access_for_creator_or_404,
    get_access_for_visitor_or_404,
    get_or_create_calendar_for_user,
    resolve_shared_calendar,
    self_calendar_entry,
    set_calendar_archived,
    set_user_blocked,
)
from common.caching import CacheHeadersMixin


class MyCalendarView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]

    def get_cache_policy(self, request, response):  # noqa: ANN001, ARG002
        return "private_no_cache" if request.method == "GET" else "no_store"

    def get(self, request):
        calendar = get_or_create_calendar_for_user(request.user)
        return Response(MyCalendarSerializer(calendar).data)


class SharedCalendarResolveView(CacheHeadersMixin, APIView):
    permission_classes = [AllowAny]
    cache_policy = "no_store"

    def get(self, request, share_token: str):
        calendar, access = resolve_shared_calendar(share_token=share_token, viewer=request.user)
        data = {
            "id": calendar.id,
            "owner": {
                "id": calendar.owner_id,
                "first_name": calendar.owner.first_name,
                "last_name": calendar.owner.last_name,
            },
            "share_slug": calendar.share_slug,
            "share_token": calendar.share_token,
            "access_id": access.id if access else None,
        }
        return Response(SharedCalendarSerializer(data).data)


class AccessibleCalendarsView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]

    def get_cache_policy(self, request, response):  # noqa: ANN001, ARG002
        return "private_no_cache" if request.method == "GET" else "no_store"

    def get(self, request):
        qs = accessible_calendars_queryset(visitor=request.user)
        # Self-access rows are forbidden by the CalendarAccess constraint, so the
        # user's own calendar is synthesized separately and marked for the UI.
        shared = AccessibleCalendarSerializer(qs, many=True).data
        return Response([self_calendar_entry(user=request.user), *shared])


class ArchivedCalendarsView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]

    def get_cache_policy(self, request, response):  # noqa: ANN001, ARG002
        return "private_no_cache" if request.method == "GET" else "no_store"

    def get(self, request):
        qs = accessible_calendars_queryset(visitor=request.user, archived=True)
        return Response(AccessibleCalendarSerializer(qs, many=True).data)


class ArchiveCalendarView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]
    cache_policy = "no_store"

    def patch(self, request, pk: int):
        access = get_access_for_visitor_or_404(visitor=request.user, pk=pk)
        serializer = ArchiveCalendarSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        access = set_calendar_archived(access=access, archived=serializer.validated_data["archived"])
        return Response(AccessibleCalendarSerializer(access).data)


class BlockUserView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]
    cache_policy = "no_store"

    def patch(self, request, pk: int):
        access = get_access_for_creator_or_404(creator=request.user, pk=pk)
        serializer = BlockUserSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        access = set_user_blocked(access=access, blocked=serializer.validated_data["blocked"])
        return Response(OwnerCalendarAccessSerializer(access).data)


class MyCalendarAccessesView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]

    def get_cache_policy(self, request, response):  # noqa: ANN001, ARG002
        return "private_no_cache" if request.method == "GET" else "no_store"

    def get(self, request):
        qs = (
            CalendarAccess.objects.filter(creator=request.user)
            .select_related("visitor")
            .order_by("first_accessed_at", "id")
        )
        return Response(OwnerCalendarAccessSerializer(qs, many=True).data)


class CalendarSlotsView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]

    def get_cache_policy(self, request, response):  # noqa: ANN001, ARG002
        return "private_no_cache" if request.method == "GET" else "no_store"

    def get(self, request, calendar_id: int):
        try:
            calendar = Calendar.objects.select_related("owner").get(pk=calendar_id)
        except Calendar.DoesNotExist:
            return Response({"code": "not_found", "detail": "Not found."}, status=404)

        owner = calendar.owner
        if owner.id != request.user.id:
            access = CalendarAccess.objects.filter(creator=owner, visitor=request.user).first()
            if access is None:
                return Response({"code": "not_found", "detail": "Not found."}, status=404)
            # archived -> hidden from list; 404 to avoid leaking existence beyond access
            if access.archived_by_visitor:
                return Response({"code": "not_found", "detail": "Not found."}, status=404)

        slots = visible_calendar_slots_queryset(owner=owner, viewer=request.user)
        serializer = SlotSerializer(slots, many=True, context={"viewer": request.user})
        return Response(serializer.data)


class ConsolidatedCalendarSlotsView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]

    def get_cache_policy(self, request, response):  # noqa: ANN001, ARG002
        return "private_no_cache" if request.method == "GET" else "no_store"

    def get(self, request):
        from availability.models import AvailabilitySlot
        from availability.services import _cutoff

        cutoff = _cutoff()
        # Own slots
        own_q = Q(owner=request.user)
        # Accessible (non-archived) calendars
        accesses = CalendarAccess.objects.filter(visitor=request.user, archived_by_visitor=False).select_related("creator")
        visible_q = Q(pk__in=[])  # none
        access_qs = []
        for access in accesses:
            q = Q(owner_id=access.creator_id)
            if access.blocked_by_creator and access.blocked_at:
                q &= Q(created_at__lte=access.blocked_at)
            access_qs.append(q)
        if access_qs:
            combined_access = access_qs[0]
            for q in access_qs[1:]:
                combined_access |= q
            visible_q = combined_access

        slots = (
            AvailabilitySlot.objects.filter(start_datetime__gte=cutoff)
            .filter(own_q | visible_q)
            .select_related("owner")
            .prefetch_related(prefetch_activities_with_counts())
            .order_by("start_datetime", "id")
            .distinct()
        )
        serializer = SlotSerializer(slots, many=True, context={"viewer": request.user})
        return Response(serializer.data)
