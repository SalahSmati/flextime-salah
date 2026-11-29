from __future__ import annotations

from django.contrib.auth.base_user import BaseUserManager


class UserManager(BaseUserManager):
    """Manager for the custom User model."""

    def normalize_email_address(self, email: str) -> str:
        return self.normalize_email(email).lower().strip()

    def create_user(self, email: str, first_name: str, last_name: str, **extra_fields):
        if not email:
            raise ValueError("Email is required.")
        if not first_name:
            raise ValueError("First name is required.")
        if not last_name:
            raise ValueError("Last name is required.")

        email = self.normalize_email_address(email)
        user = self.model(
            email=email,
            first_name=first_name.strip(),
            last_name=last_name.strip(),
            **extra_fields,
        )
        user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email: str, first_name: str, last_name: str, **extra_fields):
        # No staff/superuser concept in this simplified setup.
        extra_fields.setdefault("is_active", True)
        return self.create_user(email, first_name, last_name, **extra_fields)
