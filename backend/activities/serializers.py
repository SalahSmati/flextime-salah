from __future__ import annotations

from rest_framework import serializers

from activities.models import ActivityCategory, ActivitySuggestion


class InterestedCountMixin(serializers.Serializer):
    """Expose the number of interested users, using an annotation when present."""

    interested_count = serializers.SerializerMethodField()

    def get_interested_count(self, obj):
        annotated = getattr(obj, "interested_count", None)
        if annotated is not None:
            return annotated
        return obj.interests.count()


class ActivitySerializer(InterestedCountMixin, serializers.ModelSerializer):
    class Meta:
        model = ActivitySuggestion
        fields = [
            "id",
            "slot",
            "category",
            "title",
            "description",
            "status",
            "created_at",
            "updated_at",
            "interested_count",
        ]
        read_only_fields = fields


class ActivityCreateSerializer(serializers.Serializer):
    category = serializers.ChoiceField(choices=ActivityCategory.values)
    title = serializers.CharField(max_length=200)
    description = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs):
        for field in ("status", "slot", "id", "created_at", "updated_at", "owner"):
            if field in self.initial_data:
                raise serializers.ValidationError({field: f"{field} cannot be set by client."})
        attrs["title"] = attrs["title"].strip()
        if not attrs["title"]:
            raise serializers.ValidationError({"title": "This field may not be blank."})
        return attrs


class ActivityUpdateSerializer(serializers.Serializer):
    category = serializers.ChoiceField(choices=ActivityCategory.values, required=False)
    title = serializers.CharField(max_length=200, required=False)
    description = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError({"detail": "At least one field must be provided."})
        for field in ("status", "slot", "id", "created_at", "updated_at", "owner"):
            if field in self.initial_data:
                raise serializers.ValidationError({field: f"{field} cannot be set by client."})
        if "title" in attrs:
            attrs["title"] = attrs["title"].strip()
            if not attrs["title"]:
                raise serializers.ValidationError({"title": "This field may not be blank."})
        return attrs


class InterestedUserSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    first_name = serializers.CharField()
    last_name = serializers.CharField()


class InterestSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    user = InterestedUserSerializer()
    activity = serializers.IntegerField()
    created_at = serializers.DateTimeField()
