from __future__ import annotations

from rest_framework import serializers

from calendars.models import Calendar, CalendarAccess


class CalendarOwnerSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    first_name = serializers.CharField()
    last_name = serializers.CharField()


class MyCalendarSerializer(serializers.ModelSerializer):
    owner = CalendarOwnerSerializer(read_only=True)
    share_slug = serializers.CharField(read_only=True)

    class Meta:
        model = Calendar
        fields = ["id", "owner", "share_token", "share_slug"]
        read_only_fields = fields


class SharedCalendarSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    owner = CalendarOwnerSerializer()
    share_slug = serializers.CharField()
    share_token = serializers.CharField()
    access_id = serializers.IntegerField(allow_null=True)


class AccessibleCalendarSerializer(serializers.ModelSerializer):
    """Visitor-facing: do not expose blocked_by_creator/blocked_at (blocking is silent)."""

    creator = CalendarOwnerSerializer(read_only=True)
    calendar_id = serializers.IntegerField(source="creator.calendar.id", read_only=True)
    slot_count = serializers.IntegerField(read_only=True, default=0)
    share_token = serializers.CharField(source="creator.calendar.share_token", read_only=True)
    share_slug = serializers.CharField(source="creator.calendar.share_slug", read_only=True)

    class Meta:
        model = CalendarAccess
        fields = [
            "id",
            "creator",
            "calendar_id",
            "slot_count",
            "share_token",
            "share_slug",
            "archived_by_visitor",
            "first_accessed_at",
            "archived_at",
        ]
        read_only_fields = fields


class OwnerCalendarAccessSerializer(serializers.ModelSerializer):
    """Owner-facing: includes blocked status for managing visitors."""

    visitor = CalendarOwnerSerializer(read_only=True)

    class Meta:
        model = CalendarAccess
        fields = [
            "id",
            "visitor",
            "blocked_by_creator",
            "archived_by_visitor",
            "first_accessed_at",
            "blocked_at",
            "archived_at",
        ]
        read_only_fields = fields


class ArchiveCalendarSerializer(serializers.Serializer):
    archived = serializers.BooleanField()

    def validate(self, attrs):
        for field in ("blocked", "blocked_by_creator", "visitor", "creator", "id"):
            if field in self.initial_data:
                raise serializers.ValidationError({field: f"{field} cannot be set by client."})
        return attrs


class BlockUserSerializer(serializers.Serializer):
    blocked = serializers.BooleanField()

    def validate(self, attrs):
        for field in ("archived", "archived_by_visitor", "visitor", "creator", "id"):
            if field in self.initial_data:
                raise serializers.ValidationError({field: f"{field} cannot be set by client."})
        return attrs
