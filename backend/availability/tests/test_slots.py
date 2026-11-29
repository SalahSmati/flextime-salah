from datetime import timedelta

import pytest
from django.db import IntegrityError, transaction
from django.utils import timezone

from accounts.services import create_user
from availability.models import AvailabilitySlot


@pytest.mark.django_db
def test_slot_end_must_be_after_start_db_constraint():
    user = create_user(email="slot@example.com", first_name="Slot", last_name="Owner")
    start = timezone.now()
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            AvailabilitySlot.objects.create(
                owner=user,
                start_datetime=start,
                end_datetime=start - timedelta(hours=1),
                status=AvailabilitySlot.Status.OPEN,
            )
