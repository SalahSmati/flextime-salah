import os
import subprocess
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[2]


def run_settings_import(env_overrides: dict[str, str]) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    # Keep a clean baseline; explicit overrides win.
    env.pop("SECRET_KEY", None)
    # A developer's backend/.env may define SECRET_KEY; neutralise it so these
    # tests always exercise the value passed explicitly by the test case.
    env["SECRET_KEY"] = ""
    env.update(env_overrides)
    env["DJANGO_SETTINGS_MODULE"] = "config.settings"
    return subprocess.run(
        [sys.executable, "-c", "import config.settings"],
        cwd=BACKEND_DIR,
        env=env,
        capture_output=True,
        text=True,
    )


def test_production_mode_refuses_default_secret():
    result = run_settings_import(
        {
            "DEBUG": "False",
            "SECRET_KEY": "django-insecure-change-me",
        }
    )
    assert result.returncode != 0
    assert "SECRET_KEY must be set" in (result.stdout + result.stderr)


def test_production_mode_refuses_short_secret():
    result = run_settings_import({"DEBUG": "False", "SECRET_KEY": "short"})
    assert result.returncode != 0
    assert "SECRET_KEY must be set" in (result.stdout + result.stderr)


def test_production_mode_refuses_missing_secret():
    result = run_settings_import({"DEBUG": "False"})
    assert result.returncode != 0
    assert "SECRET_KEY must be set" in (result.stdout + result.stderr)

