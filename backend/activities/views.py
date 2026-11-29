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
    InterestedUserSerializer,
    InterestSerializer,
)
from activities.services import (
    ActivityCreateData,
    ActivityUpdateData,
    _get_owner_activity,
    add_interest,
    cancel_activity,
    close_activity,
    confirm_activity,
    create_activity,
    list_interested_users,
    remove_interest,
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


class ActivityInterestView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]
    cache_policy = "no_store"

    def post(self, request, pk: int):
        interest, created = add_interest(user=request.user, activity_id=pk)
        data = {
            "id": interest.id,
            "user": {
                "id": interest.user_id,
                "first_name": request.user.first_name,
                "last_name": request.user.last_name,
            },
            "activity": interest.activity_id,
            "created_at": interest.created_at,
        }
        return Response(
            InterestSerializer(data).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def delete(self, request, pk: int):
        remove_interest(user=request.user, activity_id=pk)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ActivityInterestListView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]

    def get_cache_policy(self, request, response):  # noqa: ANN001, ARG002
        return "private_no_cache" if request.method == "GET" else "no_store"

    def get(self, request, pk: int):
        interests = list_interested_users(owner=request.user, activity_id=pk)
        data = [
            {"id": i.user_id, "first_name": i.user.first_name, "last_name": i.user.last_name}
            for i in interests
        ]
        return Response(InterestedUserSerializer(data, many=True).data)
