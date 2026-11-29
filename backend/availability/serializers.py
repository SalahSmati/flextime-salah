from __future__ import annotations

from rest_framework import serializers

from activities.models import ActivitySuggestion
from availability.models import AvailabilitySlot
from availability.services import visible_activities_for_viewer


class ActivityNestedSerializer(serializers.ModelSerializer):
    interested_count = serializers.SerializerMethodField()

    class Meta:
        model = ActivitySuggestion
        fields = ["id", "category", "title", "description", "status", "created_at", "updated_at", "interested_count"]
        read_only_fields = fields

    def get_interested_count(self, obj):
        annotated = getattr(obj, "interested_count", None)
        if annotated is not None:
            return annotated
        return obj.interests.count()


class SlotSerializer(serializers.ModelSerializer):
    activities = serializers.SerializerMethodField()

    class Meta:
        model = AvailabilitySlot
        fields = [
            "id",
            "owner",
            "start_datetime",
            "end_datetime",
            "status",
            "created_at",
            "updated_at",
            "activities",
        ]
        read_only_fields = fields

    def get_activities(self, obj):
        viewer = self.context.get("viewer")
        if viewer is None:
            activities = list(obj.activities.all())
        else:
            activities = visible_activities_for_viewer(slot=obj, viewer=viewer)
        return ActivityNestedSerializer(activities, many=True).data


class SlotCreateSerializer(serializers.Serializer):
    start_datetime = serializers.DateTimeField()
    end_datetime = serializers.DateTimeField()

    def validate(self, attrs):
        if attrs["end_datetime"] <= attrs["start_datetime"]:
            raise serializers.ValidationError(
                {"end_datetime": "end_datetime must be after start_datetime."}
            )
        if "status" in self.initial_data:
            raise serializers.ValidationError({"status": "Status cannot be set by client."})
        for field in ("owner", "id", "created_at", "updated_at"):
            if field in self.initial_data:
                raise serializers.ValidationError({field: f"{field} cannot be set by client."})
        return attrs


class SlotUpdateSerializer(serializers.Serializer):
    start_datetime = serializers.DateTimeField(required=False)
    end_datetime = serializers.DateTimeField(required=False)

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError({"detail": "At least one field must be provided."})
        if "status" in self.initial_data:
            raise serializers.ValidationError({"status": "Status cannot be set by client."})
        for field in ("owner", "id", "created_at", "updated_at"):
            if field in self.initial_data:
                raise serializers.ValidationError({field: f"{field} cannot be set by client."})

        start = attrs.get("start_datetime")
        end = attrs.get("end_datetime")
        if start is not None and end is not None and end <= start:
            raise serializers.ValidationError(
                {"end_datetime": "end_datetime must be after start_datetime."}
            )
        return attrs
