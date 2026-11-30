from __future__ import annotations

from django.conf import settings
from django.contrib.auth import login, logout
from django.core.cache import cache
from django.core.mail import EmailMultiAlternatives
from django.middleware.csrf import get_token
from django.template.loader import render_to_string
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.authentication import CsrfExemptSessionAuthentication
from accounts.models import User
from accounts.services import create_user
from accounts.tokens import SIGN_IN_MAX_AGE_MINUTES, consume_sign_in_token, make_sign_in_token


def _frontend_base_url(request) -> str:
    configured = (
        getattr(settings, "FRONTEND_BASE_URL", "") or getattr(settings, "FRONTEND_URL", "")
    ).rstrip("/")
    if configured:
        return configured
    return f"{request.scheme}://{request.get_host()}".rstrip("/")


def _sign_in_email_key(email: str) -> str:
    return f"signin-email:{email.strip().lower()}"


def _recent_sign_in_email(email: str) -> bool:
    return cache.get(_sign_in_email_key(email)) is not None


def _mark_sign_in_email_sent(email: str) -> None:
    timeout = getattr(settings, "SIGN_IN_EMAIL_COOLDOWN_SECONDS", 60)
    cache.set(_sign_in_email_key(email), True, timeout=timeout)


def _send_sign_in_email(*, request, user: User, token: str) -> None:
    verify_url = f"{_frontend_base_url(request)}/auth/verify?token={token}"
    context = {
        "first_name": user.first_name,
        "email": user.email,
        "verify_url": verify_url,
        "expires_minutes": SIGN_IN_MAX_AGE_MINUTES,
    }
    email = EmailMultiAlternatives(
        subject="Your FlexTime sign-in link",
        body=render_to_string("email/sign_in.txt", context),
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=[user.email],
    )
    email.attach_alternative(render_to_string("email/sign_in.html", context), "text/html")
    email.send(fail_silently=False)


class AuthMeView(APIView):
    authentication_classes = [CsrfExemptSessionAuthentication]
    permission_classes = [AllowAny]

    def get(self, request):
        if not request.user.is_authenticated:
            return Response({"detail": "Authentication credentials were not provided."}, status=401)
        return Response(
            {
                "id": str(request.user.id),
                "name": f"{request.user.first_name} {request.user.last_name}".strip(),
            }
        )


class AuthSignUpView(APIView):
    authentication_classes = [CsrfExemptSessionAuthentication]
    permission_classes = [AllowAny]
    throttle_scope = "auth_sign_in"

    def post(self, request):
        data = request.data or {}
        email = (data.get("email") or "").strip().lower()
        first_name = (data.get("first_name") or "").strip()
        last_name = (data.get("last_name") or "").strip()
        if not email or not first_name or not last_name:
            return Response({"code": "validation_error", "detail": "Invalid input."}, status=400)

        user = User.objects.filter(email=email).first()
        if user is None:
            user = create_user(email=email, first_name=first_name, last_name=last_name)

        # Suppress duplicate delivery without changing the response shape.
        if _recent_sign_in_email(email):
            return Response({"ok": True})
        token = make_sign_in_token(user=user)
        _send_sign_in_email(request=request, user=user, token=token)
        _mark_sign_in_email_sent(email)
        return Response({"ok": True})


class AuthSignInView(APIView):
    authentication_classes = [CsrfExemptSessionAuthentication]
    permission_classes = [AllowAny]
    throttle_scope = "auth_sign_in"

    def post(self, request):
        data = request.data or {}
        email = (data.get("email") or "").strip().lower()
        if not email:
            return Response({"code": "validation_error", "detail": "Invalid input."}, status=400)
        try:
            user = User.objects.get(email=email, is_active=True)
        except User.DoesNotExist:
            return Response({"code": "not_found", "detail": "Not found."}, status=404)
        if _recent_sign_in_email(email):
            return Response({"ok": True})
        token = make_sign_in_token(user=user)
        _send_sign_in_email(request=request, user=user, token=token)
        _mark_sign_in_email_sent(email)
        return Response({"ok": True})


class AuthVerifyView(APIView):
    authentication_classes = [CsrfExemptSessionAuthentication]
    permission_classes = [AllowAny]

    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        token = data.get("token")
        if not isinstance(token, str) or not token.strip():
            return Response({"code": "validation_error", "detail": "Token required."}, status=400)
        try:
            user = consume_sign_in_token(token.strip())
        except ValueError:
            return Response({"code": "unauthorized", "detail": "Invalid or expired token."}, status=401)
        login(request, user)
        return Response({"ok": True})


class AuthCsrfTokenView(APIView):
    """Set the CSRF cookie for the SPA; the token is readable in document.cookie."""

    authentication_classes = [CsrfExemptSessionAuthentication]
    permission_classes = [AllowAny]

    def get(self, request):
        get_token(request)
        return Response({"ok": True})


class AuthSignOutView(APIView):
    authentication_classes = [CsrfExemptSessionAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        logout(request)
        return Response(status=204)
