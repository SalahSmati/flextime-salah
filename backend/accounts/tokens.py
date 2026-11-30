from __future__ import annotations

import uuid

from django.db import transaction
from django.utils import timezone

from accounts.models import SignInToken, User

SIGN_IN_MAX_AGE_MINUTES = 30


def make_sign_in_token(*, user: User) -> str:
    record = SignInToken.objects.create(user=user)
    return str(record.token)


def consume_sign_in_token(token: str) -> User:
    if token is None or not str(token).strip():
        raise ValueError("invalid token")
    try:
        token_uuid = uuid.UUID(str(token).strip())
    except (ValueError, TypeError, AttributeError) as exc:
        raise ValueError("invalid token") from exc

    with transaction.atomic():
        try:
            record = (
                SignInToken.objects.select_for_update()
                .select_related("user")
                .get(token=token_uuid)
            )
        except SignInToken.DoesNotExist as exc:
            raise ValueError("invalid token") from exc

        if not record.is_valid():
            raise ValueError("invalid token")

        user = record.user
        if not user.is_active:
            raise ValueError("invalid token")

        record.used_at = timezone.now()
        record.save(update_fields=["used_at"])
    return user
