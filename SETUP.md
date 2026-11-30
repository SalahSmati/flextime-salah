# FlexTime

Django REST API in `backend/`, React + Vite SPA in `frontend/`. Development runs two processes: the API on port 8000 and Vite on 5173, with `/api` proxied to the API.

## Requirements

- Python 3.12
- Node 22 (Vite 8 needs 20.19+ or 22.12+)
- npm

On Windows, if `python` opens the Microsoft Store, it is resolving the Store alias rather than a real install. Use the interpreter path directly or disable the alias under Settings > Apps > App execution aliases. The stub cannot create virtualenvs.

## Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python manage.py migrate
python manage.py runserver
```

PowerShell blocks activation by default. Run `Set-ExecutionPolicy -Scope Process Bypass` in the current shell first, or call `.venv\Scripts\python.exe` directly. On macOS/Linux use `source .venv/bin/activate`.

The API is at http://localhost:8000/api/v1/. Health is `/api/v1/health/`; Swagger is at `/api/v1/docs/` while `DEBUG=True`. Migrations create `backend/db.sqlite3`, which is gitignored.

The `.env` defaults are fine for local work. `DEBUG=False` requires a real key:

```powershell
python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
```

Keep `FRONTEND_URL` and the CORS/CSRF origin lists on the host you actually browse. `localhost` and `127.0.0.1` are different origins for cookies.

## Frontend

```powershell
cd frontend
npm ci
npm run dev
```

The root `.env` is optional. Without it, Vite proxies `/api` to http://localhost:8000 and the client calls `/api/v1`. Copy `.env.example` to `.env` only if the API runs elsewhere:

```
VITE_API_PROXY_TARGET=http://localhost:8000
VITE_API_BASE=/api/v1
```

The app runs at http://localhost:5173.

## Auth and email

Sign-in uses a magic link. If `EMAIL_HOST` is set the backend sends SMTP; otherwise it prints the mail to the `runserver` terminal.

For local work, leave the SMTP fields empty in `backend/.env`:

```
EMAIL_HOST=
EMAIL_HOST_USER=
EMAIL_HOST_PASSWORD=
```

Requesting a link prints it in the backend log. It points at `http://localhost:5173/auth/verify?token=...`. Sign-up uses the same flow.

For Gmail, set `EMAIL_HOST=smtp.gmail.com`, `EMAIL_PORT=587`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` (an App Password, not the account password), `DEFAULT_FROM_EMAIL`, and `FRONTEND_BASE_URL=http://localhost:5173`.

Sign-in is throttled at 10/min with a 60s per-address cooldown. Set `SIGN_IN_EMAIL_COOLDOWN_SECONDS=0` while testing multiple accounts.

## Tests

```powershell
cd backend; .venv\Scripts\python.exe -m pytest -q
cd frontend; npm test
cd frontend; npm run build
```

`npm run build` runs `tsc -b` first, so it also type-checks the app. Lint with `ruff check .` (inside the venv) and `npm run lint` (oxlint).

## Docker

```powershell
Copy-Item .env.example .env
Copy-Item backend\.env.example backend\.env
docker compose up --build
```

Compose loads `backend/.env` through `env_file`, so the file must exist. The database lives in the `sqlite-data` volume. With console email mode, links appear in `docker compose logs -f backend`.

## Configuration that matters

`backend/.env`:

- `DEBUG`, `SECRET_KEY`, `ALLOWED_HOSTS`
- `SQLITE_DB_PATH`, `SQLITE_BUSY_TIMEOUT_MS`
- `FRONTEND_URL`, `FRONTEND_BASE_URL`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`
- `EMAIL_*` (empty host means console mode)
- `THROTTLE_*`, `SIGN_IN_EMAIL_COOLDOWN_SECONDS`
- `SECURE_SSL_REDIRECT`, `SECURE_HSTS_*`, `CSRF_COOKIE_SECURE`, `SESSION_COOKIE_SECURE` for production

Root `.env`:

- `VITE_API_PROXY_TARGET`, `VITE_API_BASE`

