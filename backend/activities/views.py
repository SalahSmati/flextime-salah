from __future__ import annotations

from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from activities.models import ActivityCategory
from activities.serializers import (
    ActivityCreateSerializer,
    ActivitySerializer,
    ActivityUpdateSerializer,
)
from activities.services import (
    ActivityCreateData,
    ActivityUpdateData,
    _get_owner_activity,
    cancel_activity,
    close_activity,
    confirm_activity,
    create_activity,
    reopen_activity,
    update_activity,
)
from common.caching import CacheHeadersMixin


class CategoryListView(CacheHeadersMixin, APIView):
    permission_classes = [AllowAny]
    cache_policy = "public_reference"

    def get(self, request):
        data = [{"value": value, "label": label} for value, label in ActivityCategory.choices]
        return Response(data)


class SlotActivityCreateView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]
    cache_policy = "no_store"

    def post(self, request, slot_id: int):
        serializer = ActivityCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        activity = create_activity(
            owner=request.user,
            slot_id=slot_id,
            data=ActivityCreateData(
                category=serializer.validated_data["category"],
                title=serializer.validated_data["title"],
                description=serializer.validated_data.get("description", ""),
            ),
        )
        return Response(ActivitySerializer(activity).data, status=status.HTTP_201_CREATED)


class ActivityDetailView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]

    def get_cache_policy(self, request, response):  # noqa: ANN001, ARG002
        return "private_no_cache" if request.method == "GET" else "no_store"

    def get(self, request, pk: int):
        activity = _get_owner_activity(owner=request.user, activity_id=pk)
        return Response(ActivitySerializer(activity).data)

    def patch(self, request, pk: int):
        serializer = ActivityUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        activity = update_activity(
            owner=request.user,
            activity_id=pk,
            data=ActivityUpdateData(
                category=serializer.validated_data.get("category"),
                title=serializer.validated_data.get("title"),
                description=serializer.validated_data.get("description"),
            ),
        )
        return Response(ActivitySerializer(activity).data)


class ActivityCancelView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]
    cache_policy = "no_store"

    def post(self, request, pk: int):
        activity = cancel_activity(owner=request.user, activity_id=pk)
        return Response(ActivitySerializer(activity).data)


class ActivityConfirmView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]
    cache_policy = "no_store"

    def post(self, request, pk: int):
        activity = confirm_activity(owner=request.user, activity_id=pk)
        return Response(ActivitySerializer(activity).data)


class ActivityCloseView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]
    cache_policy = "no_store"

    def post(self, request, pk: int):
        activity = close_activity(owner=request.user, activity_id=pk)
        return Response(ActivitySerializer(activity).data)


class ActivityReopenView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]
    cache_policy = "no_store"

    def post(self, request, pk: int):
        activity = reopen_activity(owner=request.user, activity_id=pk)
        return Response(ActivitySerializer(activity).data)
