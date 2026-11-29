from __future__ import annotations

from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from availability.models import AvailabilitySlot
from availability.serializers import SlotCreateSerializer, SlotSerializer, SlotUpdateSerializer
from availability.services import (
    SlotCreateData,
    SlotUpdateData,
    cancel_slot,
    create_slot,
    get_visible_slot_for_viewer,
    my_slots_queryset,
    prefetch_activities_with_counts,
    update_slot_times,
)
from common.caching import CacheHeadersMixin


class SlotListCreateView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]

    def get_cache_policy(self, request, response):  # noqa: ANN001, ARG002
        return "private_no_cache" if request.method == "GET" else "no_store"

    def get(self, request):  # noqa: ANN001, ANN201
        slots = my_slots_queryset(owner=request.user)
        serializer = SlotSerializer(slots, many=True, context={"viewer": request.user})
        return Response(serializer.data)

    def post(self, request):  # noqa: ANN001, ANN201
        serializer = SlotCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        slot = create_slot(
            owner=request.user,
            data=SlotCreateData(
                start_datetime=serializer.validated_data["start_datetime"],
                end_datetime=serializer.validated_data["end_datetime"],
            ),
        )
        slot = AvailabilitySlot.objects.prefetch_related(prefetch_activities_with_counts()).get(pk=slot.pk)
        return Response(SlotSerializer(slot, context={"viewer": request.user}).data, status=status.HTTP_201_CREATED)


class SlotDetailView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]

    def get_cache_policy(self, request, response):  # noqa: ANN001, ARG002
        return "private_no_cache" if request.method == "GET" else "no_store"

    def get_owner_object(self, request, pk):  # noqa: ANN001, ANN201
        return get_object_or_404(
            AvailabilitySlot.objects.prefetch_related(prefetch_activities_with_counts()),
            pk=pk,
            owner=request.user,
        )

    def get(self, request, pk):  # noqa: ANN001, ANN201
        slot = get_visible_slot_for_viewer(pk=pk, viewer=request.user)
        return Response(SlotSerializer(slot, context={"viewer": request.user}).data)

    def patch(self, request, pk):  # noqa: ANN001, ANN201
        slot = self.get_owner_object(request, pk)
        serializer = SlotUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        slot = update_slot_times(
            slot=slot,
            data=SlotUpdateData(
                start_datetime=serializer.validated_data.get("start_datetime"),
                end_datetime=serializer.validated_data.get("end_datetime"),
            ),
        )
        slot = AvailabilitySlot.objects.prefetch_related(prefetch_activities_with_counts()).get(pk=slot.pk)
        return Response(SlotSerializer(slot, context={"viewer": request.user}).data)


class SlotCancelView(CacheHeadersMixin, APIView):
    permission_classes = [IsAuthenticated]
    cache_policy = "no_store"

    def post(self, request, pk):  # noqa: ANN001, ANN201
        slot = get_object_or_404(AvailabilitySlot.objects.prefetch_related(prefetch_activities_with_counts()), pk=pk, owner=request.user)
        slot = cancel_slot(slot=slot)
        slot = AvailabilitySlot.objects.prefetch_related(prefetch_activities_with_counts()).get(pk=slot.pk)
        return Response(SlotSerializer(slot, context={"viewer": request.user}).data)
