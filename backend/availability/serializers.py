from __future__ import annotations

from rest_framework import serializers

from activities.models import ActivitySuggestion
from activities.serializers import InterestedCountMixin, InterestedUserSerializer
from availability.models import AvailabilitySlot
from availability.services import visible_activities_for_viewer


class ActivityNestedSerializer(InterestedCountMixin, serializers.ModelSerializer):
    interested_users = serializers.SerializerMethodField()
    viewer_interested = serializers.SerializerMethodField()

    class Meta:
        model = ActivitySuggestion
        fields = [
            "id",
            "category",
            "title",
            "description",
            "status",
            "created_at",
            "updated_at",
            "interested_count",
            "interested_users",
            "viewer_interested",
        ]
        read_only_fields = fields

    def get_interested_users(self, obj):
        interests = getattr(obj, "interest_previews", None)
        if interests is None:
            interests = list(obj.interests.select_related("user"))
        return InterestedUserSerializer([interest.user for interest in interests], many=True).data

    def get_viewer_interested(self, obj):
        viewer = self.context.get("viewer")
        if viewer is None or not getattr(viewer, "is_authenticated", False):
            return False
        interests = getattr(obj, "interest_previews", None)
        if interests is not None:
            return any(interest.user_id == viewer.id for interest in interests)
        return obj.interests.filter(user=viewer).exists()


class SlotSerializer(serializers.ModelSerializer):
    activities = serializers.SerializerMethodField()
    owner_name = serializers.SerializerMethodField()

    class Meta:
        model = AvailabilitySlot
        fields = [
            "id",
            "owner",
            "owner_name",
            "start_datetime",
            "end_datetime",
            "status",
            "created_at",
            "updated_at",
            "activities",
        ]
        read_only_fields = fields

    def get_owner_name(self, obj):
        owner = obj.owner
        return f"{owner.first_name} {owner.last_name}".strip()

    def get_activities(self, obj):
        viewer = self.context.get("viewer")
        if viewer is None:
            activities = list(obj.activities.all())
        else:
            activities = visible_activities_for_viewer(slot=obj, viewer=viewer)
        return ActivityNestedSerializer(activities, many=True, context=self.context).data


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
