"""Consistent API error responses for all 4xx/5xx errors."""

from __future__ import annotations

import logging
from typing import Any

from django.core.exceptions import PermissionDenied
from django.http import Http404
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

logger = logging.getLogger(__name__)


def _error_code(exc: Exception, response: Response) -> str:
    if isinstance(exc, exceptions.ValidationError):
        return "validation_error"
    if isinstance(exc, exceptions.NotAuthenticated):
        return "not_authenticated"
    if isinstance(exc, exceptions.AuthenticationFailed):
        return "authentication_failed"
    if isinstance(exc, exceptions.PermissionDenied) or isinstance(exc, PermissionDenied):
        return "permission_denied"
    if isinstance(exc, exceptions.NotFound) or isinstance(exc, Http404):
        return "not_found"
    if isinstance(exc, exceptions.MethodNotAllowed):
        return "method_not_allowed"
    if isinstance(exc, exceptions.NotAcceptable):
        return "not_acceptable"
    if isinstance(exc, exceptions.UnsupportedMediaType):
        return "unsupported_media_type"
    if isinstance(exc, exceptions.Throttled):
        return "throttled"
    if isinstance(exc, exceptions.ParseError):
        return "parse_error"
    detail = getattr(exc, "detail", None)
    if isinstance(detail, dict) and "code" in detail and isinstance(detail["code"], str):
        return detail["code"]
    code = getattr(getattr(exc, "default_code", None), "__str__", None)
    if code:
        return str(exc.default_code)
    return f"error_{response.status_code}"


def _flatten_detail(detail: Any) -> str:
    if isinstance(detail, str):
        return detail
    if isinstance(detail, list):
        for item in detail:
            if isinstance(item, str):
                return item
            if isinstance(item, dict):
                return _flatten_detail(item)
        return "Invalid request."
    if isinstance(detail, dict):
        for key in ("detail", "message", "error"):
            value = detail.get(key)
            if isinstance(value, str):
                return value
        for value in detail.values():
            if isinstance(value, list) and value:
                first = value[0]
                if isinstance(first, str):
                    return first
            if isinstance(value, str):
                return value
        return "Invalid request."
    return "Request failed."


def _serialize_fields(detail: Any) -> dict[str, Any] | None:
    if not isinstance(detail, dict):
        return None
    fields: dict[str, Any] = {}
    for key, value in detail.items():
        if key == "detail":
            continue
        if isinstance(value, list):
            fields[key] = [str(item) for item in value]
        elif isinstance(value, dict):
            fields[key] = value
        else:
            fields[key] = [str(value)]
    return fields or None


def custom_exception_handler(exc: Exception, context: dict[str, Any]) -> Response:
    """Return consistent error bodies for API exceptions.

    Unhandled exceptions become a generic 500 response. The log entry includes
    only exception type/location metadata, never request bodies or PII.
    """

    response = drf_exception_handler(exc, context)

    if response is None:
        view = context.get("view")
        view_name = view.__class__.__name__ if view is not None else "unknown"
        logger.exception(
            "unhandled_api_exception view=%s exc_type=%s",
            view_name,
            exc.__class__.__name__,
        )
        return Response(
            {
                "code": "server_error",
                "detail": "An internal server error occurred.",
            },
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    detail = response.data
    body: dict[str, Any] = {
        "code": _error_code(exc, response),
        "detail": _flatten_detail(detail),
    }
    fields = _serialize_fields(detail)
    if fields:
        body["fields"] = fields

    if isinstance(exc, exceptions.Throttled):
        wait = getattr(exc, "wait", None)
        if wait is not None:
            response["Retry-After"] = str(max(1, int(wait)))

    response.data = body
    return response
