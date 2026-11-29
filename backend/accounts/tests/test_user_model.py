import pytest
from django.db import IntegrityError, transaction

from accounts.models import User
from accounts.services import create_user


@pytest.mark.django_db
def test_create_user_service_creates_calendar():
    user = create_user(email="Alice@Example.com", first_name="Alice", last_name="Smith")
    assert user.email == "alice@example.com"
    assert user.calendar is not None
    assert user.calendar.share_token


@pytest.mark.django_db
def test_email_is_normalized_and_case_insensitive_unique():
    User.objects.create_user(email="Test@Example.com", first_name="A", last_name="B")
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            User.objects.create_user(email="test@example.com", first_name="C", last_name="D")


@pytest.mark.django_db
def test_user_has_no_usable_password():
    user = create_user(email="nopass@example.com", first_name="No", last_name="Pass")
    assert not user.has_usable_password()
