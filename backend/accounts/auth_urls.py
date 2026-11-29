from django.urls import path

from accounts.auth_views import (
    AuthCsrfTokenView,
    AuthMeView,
    AuthSignInView,
    AuthSignOutView,
    AuthSignUpView,
    AuthVerifyView,
)

urlpatterns = [
    path("auth/csrf/", AuthCsrfTokenView.as_view(), name="auth-csrf"),
    path("auth/me", AuthMeView.as_view(), name="auth-me"),
    path("auth/me/", AuthMeView.as_view(), name="auth-me-slash"),
    path("auth/sign-up", AuthSignUpView.as_view(), name="auth-sign-up"),
    path("auth/sign-up/", AuthSignUpView.as_view(), name="auth-sign-up-slash"),
    path("auth/sign-in", AuthSignInView.as_view(), name="auth-sign-in"),
    path("auth/sign-in/", AuthSignInView.as_view(), name="auth-sign-in-slash"),
    path("auth/verify", AuthVerifyView.as_view(), name="auth-verify"),
    path("auth/verify/", AuthVerifyView.as_view(), name="auth-verify-slash"),
    path("auth/sign-out", AuthSignOutView.as_view(), name="auth-sign-out"),
    path("auth/sign-out/", AuthSignOutView.as_view(), name="auth-sign-out-slash"),
]
