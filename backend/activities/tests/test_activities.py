from datetime import timedelta

import pytest
from django.db import IntegrityError, transaction
from django.utils import timezone

from accounts.services import create_user
from activities.models import ActivityCategory, ActivitySuggestion, Interest
from availability.models import AvailabilitySlot


@pytest.mark.django_db
def test_only_one_confirmed_or_closed_activity_per_slot_db_constraint():
    owner = create_user(email="owner@example.com", first_name="Owner", last_name="One")
    start = timezone.now() + timedelta(days=1)
    slot = AvailabilitySlot.objects.create(
        owner=owner,
        start_datetime=start,
        end_datetime=start + timedelta(hours=1),
    )
    ActivitySuggestion.objects.create(
        slot=slot,
        category=ActivityCategory.TENNIS,
        title="Tennis",
        status=ActivitySuggestion.Status.CONFIRMED,
    )
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            ActivitySuggestion.objects.create(
                slot=slot,
                category=ActivityCategory.COFFEE,
                title="Coffee",
                status=ActivitySuggestion.Status.CLOSED,
            )


@pytest.mark.django_db
def test_interest_unique_user_activity_db_constraint():
    owner = create_user(email="owner2@example.com", first_name="Owner", last_name="Two")
    visitor = create_user(email="visitor2@example.com", first_name="Visitor", last_name="Two")
    start = timezone.now() + timedelta(days=1)
    slot = AvailabilitySlot.objects.create(
        owner=owner,
        start_datetime=start,
        end_datetime=start + timedelta(hours=1),
    )
    activity = ActivitySuggestion.objects.create(
        slot=slot,
        category=ActivityCategory.RUNNING,
        title="Run",
        status=ActivitySuggestion.Status.OPEN,
    )
    Interest.objects.create(user=visitor, activity=activity)
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            Interest.objects.create(user=visitor, activity=activity)
