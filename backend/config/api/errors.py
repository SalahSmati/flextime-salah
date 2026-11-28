from __future__ import annotations

from django.http import JsonResponse


def _json_error(code: str, detail: str, status: int) -> JsonResponse:
    return JsonResponse({"code": code, "detail": detail}, status=status)


def handler404(request, exception):  # noqa: ANN001, ARG001
    if request.path.startswith("/api/"):
        return _json_error("not_found", "Not found.", 404)
    return _json_error("not_found", "Not found.", 404)


def handler500(request):  # noqa: ANN001
    if request.path.startswith("/api/"):
        return _json_error("server_error", "An internal server error occurred.", 500)
    return _json_error("server_error", "An internal server error occurred.", 500)
