import os

import pytest
from rest_framework.test import APIClient

# Ensure Django settings can import during pytest collection/setup.
os.environ.setdefault("DEBUG", "True")
os.environ.setdefault(
    "SECRET_KEY",
    "test-secret-key-for-pytest-only-0123456789abcdef0123456789abcdef",
)


def pytest_configure(config):  # noqa: ARG001
    os.environ.setdefault("DEBUG", "True")
    os.environ.setdefault(
        "SECRET_KEY",
        "test-secret-key-for-pytest-only-0123456789abcdef0123456789abcdef",
    )


@pytest.fixture
def api_client():
    return APIClient()


