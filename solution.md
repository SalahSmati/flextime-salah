# FlexTime — Solution Notes

FlexTime lets people share blocks of free time and turn them into concrete group activities without endless back-and-forth messaging. It consists of a Django REST backend and a React + TypeScript single-page app.

## Setup Instructions

You can run the project either directly on your machine (fastest for inspecting code and running tests) or via Docker Compose.

### Local Development (Python + Node)

**Requirements:** Python 3.11+, Node.js 20+, and npm.

#### 1. Start the Django API

```bash
cd backend

python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate

pip install -r requirements.txt
cp .env.example .env

python manage.py migrate
python manage.py runserver
```

The API is mounted under `http://localhost:8000/api/v1/`.

> **Email delivery — choose one mode before signing in.** The copied `backend/.env` has `EMAIL_HOST=smtp.gmail.com` with placeholder credentials, so Django uses SMTP and magic links will *not* print to stdout.
>
> * **Console mode (fastest):** clear `EMAIL_HOST` (and the SMTP credential lines) in `backend/.env`. Django then falls back to the console email backend and prints outgoing emails, including the sign-in link, to the terminal running `runserver`. Grab the link from there.
> * **Real email mode:** set `EMAIL_HOST`, `EMAIL_PORT=587`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` (a Gmail App Password, not the account password), `EMAIL_USE_TLS=True`, `DEFAULT_FROM_EMAIL`, and `FRONTEND_BASE_URL=http://localhost:5173`. The email then arrives in the inbox and the link points at `http://localhost:5173/auth/verify?token=...`.
>
> **Testing tip:** use a disposable inbox such as [yopmail.com](https://yopmail.com/) to test several distinct accounts (a new user, a returning user, different calendar visitors) without needing real email addresses.

#### 2. Start the React App

In a second terminal:

```bash
cd frontend

npm install
npm run dev
```

Open `http://localhost:5173` in your browser. The Vite dev server proxies `/api` to the Django API (root `.env` supplies `VITE_API_PROXY_TARGET` and `VITE_API_BASE=/api/v1`).

#### 3. Run the Test Suites

```bash
# Backend (pytest)
cd backend && pytest

# Frontend (Vitest)
cd frontend && npm test
```

### Docker Compose

If you prefer containers:

```bash
cp .env.example .env
cp backend/.env.example backend/.env
docker-compose up --build
```

`backend/.env` is required because `docker-compose.yml` loads it through `env_file`; the same SMTP-vs-console choice above applies inside the container (clear `EMAIL_HOST` to print links in the backend container logs, or configure real Gmail SMTP credentials).

## Architecture Decisions

```text
React / TypeScript SPA (frontend/)
  ├── Pages: Dashboard, MyCalendar, OtherCalendars, SharedCalendar
  ├── Auth state & guards: AuthProvider, RequireAuth
  └── Typed fetch wrapper & helpers: src/lib/api.ts
               │
            REST / JSON  (/api/v1)
               │
Django + DRF API (backend/)
  ├── accounts      (passwordless magic-link tokens, user model, auth)
  ├── calendars     (personal & shared calendars, unlisted share URLs)
  ├── availability  (free-time slots, visibility rules)
  ├── activities    (activity proposals, status transitions, participant interest)
  └── common        (SQLite WAL tuning, rate limiting, caching, error formatting)
```

### Backend Structure

* **Domain apps instead of a single monolith:** Rather than dumping everything into one `core` app, each area (`accounts`, `calendars`, `availability`, `activities`) owns its models, serializers, URLs, and tests.
* **Business logic in `services.py`:** Views stay thin and deal with HTTP concerns. Rules around who can see a slot, how access flags behave, and which activity status transitions are legal live in service functions so they can be tested without spinning up full HTTP requests.
* **Consistent error payloads:** A custom DRF exception handler (`config/api/exception_handler.py`) normalizes validation, permission, and 404 responses into one predictable shape so the frontend doesn't have to guess how errors are structured.
* **Versioned API:** All routes are mounted under `/api/v1/` from day one. This makes a future montée en version (moving to v2) easier: clients can migrate at their own pace while v1 keeps working.

### How the React App Authenticates Against the API

FlexTime uses passwordless magic links rather than passwords:

1. `SignInPage.tsx` posts to `/api/v1/auth/sign-up/` for a new user (first name, last name, email) or to `/api/v1/auth/sign-in/` for a returning user (email only).
2. The backend creates a single-use, expiring `SignInToken` (`accounts/tokens.py`) and emails a link to `<FRONTEND_BASE_URL>/auth/verify?token=...` using the HTML and plain-text templates in `accounts/templates/email/`.
3. Opening that link loads the React `/auth/verify` route (`VerifyLinkPage.tsx`), which POSTs the token to `/api/v1/auth/verify/`.
4. The backend consumes the token and establishes an authenticated Django session (`accounts/authentication.py`, `django.contrib.auth.login`).
5. `AuthProvider.tsx` loads the current user via `/api/v1/auth/me` and exposes auth state through `useAuth()`. Private routes are wrapped in `<RequireAuth>`. `src/lib/api.ts` fetches the CSRF cookie from `/api/v1/auth/csrf/` and attaches it as the `X-CSRFToken` header on every unsafe request, alongside the session cookie.

### Frontend Organization

* **Single API layer (`src/lib/api.ts`):** Components never call `fetch` directly. All endpoints, request types, and response shapes are defined in `api.ts` and `types.ts`.
* **Pure helper modules:** Logic for date/time formatting (`date-format.ts`), slot filtering (`slot-filters.ts`), activity categories (`categories.ts`), and share-link parsing (`calendar-link.ts`) lives outside React components so it can be unit-tested cleanly.

## Rules Enforced by the API

These rules are implemented in `services.py` and the API views — hiding something in the React UI is never the only barrier.

* **Access:** a user can only read another calendar through a valid shared URL or an existing `CalendarAccess` record. Opening a shared link creates that record automatically (and unarchives it if the visitor had archived it). Own calendars are synthesized without a self-access row.
* **Archive (visitor-side):** hides the calendar only from that visitor, is silent, and preserves all historical records. **Block (owner-side):** is silent and preserves history; a blocked visitor stops seeing slots created after `blocked_at`, while slots they could already see remain visible. Both are reversible flags, never deletes.
* **Selection:** a slot may hold several activities, but at most one may be Confirmed. Confirming one activity automatically Cancels every sibling activity; cancelled activities are hidden from visitors, including users who had expressed interest.
* **Closing:** closing the confirmed activity closes its slot. The closed activity remains visible only to users who had already expressed interest, and they can still withdraw interest; afterwards it is hidden for them until the owner reopens it.
* **Status control:** the owner cannot directly close a slot. Closing happens only through the confirmed activity, and `reopen` is an explicit action (Closed → Confirmed). Cancelling a slot cascades cancellation to all of its activities.
* **Time window:** all calendar views list slots in chronological order and show only the last 7 days plus future slots.
* **Interest:** interest is allowed only on other users' activities and at most once per activity. The interested-users endpoint returns first and last names only — email addresses are never exposed to other users.

## API Overview

All endpoints are mounted under `/api/v1/` (`backend/config/urls.py`). In debug mode, generated schema and Swagger docs are available at `/api/v1/schema/` and `/api/v1/docs/`.

### Auth & Health

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/auth/csrf/` | No | Set the CSRF cookie for the SPA |
| `POST` | `/api/v1/auth/sign-up/` | No | Create an account if needed and email a sign-in link (first name, last name, email) |
| `POST` | `/api/v1/auth/sign-in/` | No | Email a fresh sign-in link to an existing user (email) |
| `POST` | `/api/v1/auth/verify/` | No | Exchange the token from the email link for a session |
| `GET` | `/api/v1/auth/me` (`/api/v1/auth/me/`) | Session (401 if signed out) | Get the signed-in user's profile |
| `POST` | `/api/v1/auth/sign-out/` | Yes | End the current session |
| `GET` | `/api/v1/health/` (also `/health`, `/health/`) | No | Basic liveness check |

### Calendars & Access

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/calendars/me/` | Yes | View my calendar metadata and share URL |
| `GET` | `/api/v1/calendars/me/accesses/` | Yes | List visitors who have accessed my calendar (for blocking) |
| `GET` | `/api/v1/calendars/shared/<share_token>/` | No; optional session creates access when signed in | Resolve a shared URL; the token may be the raw token or the full name-based slug |
| `GET` | `/api/v1/calendars/accessible/` | Yes | List my calendar plus calendars I have access to |
| `GET` | `/api/v1/calendars/archived/` | Yes | List calendars archived by me |
| `GET` | `/api/v1/calendars/consolidated/slots/` | Yes | Consolidated view: my slots plus visible slots from accessible calendars |
| `GET` | `/api/v1/calendars/<calendar_id>/slots/` | Yes | Slots for one calendar, subject to the access and visibility rules |
| `PATCH` | `/api/v1/calendar-access/<pk>/archive/` | Yes (visitor on that record) | Archive or unarchive a calendar (`{"archived": true|false}`) |
| `PATCH` | `/api/v1/calendar-access/<pk>/block/` | Yes (creator on that record) | Block or unblock a visitor (`{"blocked": true|false}`) |

A calendar has one unlisted share URL built from a random unique token and a slugified owner name.

### Availability Slots

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` / `POST` | `/api/v1/slots/` | Yes | List my visible slots / create a slot (`start_datetime`, `end_datetime`) |
| `GET` | `/api/v1/slots/<id>/` | Yes | Read a slot (owner, or visitor with a valid access relationship) |
| `PATCH` | `/api/v1/slots/<id>/` | Yes (owner) | Update the time window; closed and cancelled slots cannot be edited |
| `POST` | `/api/v1/slots/<id>/cancel/` | Yes (owner) | Cancel a slot and cascade cancellation to its activities |

Slots carry only a time window and a status. There is no `DELETE` method on slots; removal is the cancel action above.

### Activities, Categories & Interest

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/categories/` | No | List the predefined activity categories |
| `POST` | `/api/v1/slots/<slot_id>/activities/` | Yes (slot owner) | Propose an activity on an Open slot (category, title, description) |
| `GET` | `/api/v1/activities/<id>/` | Yes (owner) | Read an activity |
| `PATCH` | `/api/v1/activities/<id>/` | Yes (owner) | Edit an activity; only Open activities are editable (409 otherwise) |
| `POST` | `/api/v1/activities/<id>/confirm/` | Yes (owner) | Confirm; cancels siblings and confirms the slot |
| `POST` | `/api/v1/activities/<id>/close/` | Yes (owner) | Close the confirmed activity and its slot |
| `POST` | `/api/v1/activities/<id>/reopen/` | Yes (owner) | Reopen a Closed activity back to Confirmed |
| `POST` | `/api/v1/activities/<id>/cancel/` | Yes (owner) | Cancel an activity |
| `POST` / `DELETE` | `/api/v1/activities/<id>/interest/` | Yes (non-owner) | Express or withdraw interest |
| `GET` | `/api/v1/activities/<id>/interests/` | Yes (owner) | List interested users (first and last name only) |

Status changes go through these explicit POST action endpoints so invalid transitions are rejected server-side.

## Assumptions

* Every user gets a personal calendar automatically on account creation (`get_or_create`), so users land on a working schedule immediately instead of a setup wizard.
* Email is the login identifier. First name and last name are required at sign-up and stored on the user; email is used only for authentication and is never exposed to other users through the API or UI.
* The REST API is versioned under `/api/v1/` from day one. This will make a future montée en version (for example, introducing v2) easier: clients can migrate at their own pace while v1 keeps working.
* The share token is generated with `secrets.token_urlsafe(16)` (22 URL-safe characters), stored unique in the database, and never derived from names; the public slug is the slugified first and last name plus that token.
* Activity status changes are controlled by explicit server-side transitions rather than arbitrary status updates, preventing interest in cancelled events. Updates are allowed only while an activity is Open; Confirmed/Closed/Cancelled updates are rejected with 409.
* Real email delivery was tested with Gmail SMTP using a Gmail App Password, configured through `backend/.env.example` (`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS`, `DEFAULT_FROM_EMAIL`, `FRONTEND_BASE_URL`). Leaving `EMAIL_HOST` empty falls back to Django's console email backend.
* Migrations: fresh initial migrations were created for the new apps; the local SQLite database may be recreated during development.

## Trade-offs

* **SQLite with WAL mode** (`common/sqlite.py`) instead of PostgreSQL: zero setup and a single portable database file, at the cost of limited write concurrency and harder horizontal scaling.
* **Versioned `/api/v1/` routes from day one**: a clean upgrade path for a future v2, at the cost of a prefix every client and doc must include.
* **Passwordless magic links** instead of passwords: no password storage or reset flows, but sign-in depends on email delivery and SMTP configuration. A 30-minute token lifetime and a per-recipient send cooldown limit abuse.
* **Explicit POST action endpoints** (confirm, close, reopen, cancel) instead of a generic status PATCH: illegal transitions are rejected server-side with 409, at the cost of more endpoints to document and maintain.
* **Archive and block as reversible flags that preserve history** rather than deleting access records: no data loss and silent behaviour, but a blocked visitor still has the slots that were visible before `blocked_at`.
* **Last-7-days-plus-future window** on calendar views (`_cutoff` in `availability/services.py`): compact views and bounded queries, but older slots are not listed in lists (the owner can still open a detail by id).
* **One calendar per user**: a simple ownership model, but no multiple calendars and no per-audience share links in this version.
* **No recurring rules and no in-app comment threads**: smaller scope and a lightweight activity UI, but users must create concrete slots and coordinate details outside the app.
* **Domain apps with a services layer**: business rules are unit-testable without HTTP requests, at the cost of more files and indirection than a single-app layout.

## Completed Features

* **Passwordless Sign-In:** sign-up and sign-in flows, single-use expiring tokens, HTML and plain-text email templates, session management, CSRF handling, and route guards (`RequireAuth`).
* **My Calendar (`MyCalendarPage`):** create, edit, filter, and cancel availability slots (time window and status), each acting as a container for activity proposals.
* **Calendar Sharing (`OtherCalendarsPage`, `SharedCalendarPage`):** unlisted share URLs built from a random unique token and a name-based slug, accessible and archived calendar lists, and reversible archive/block controls on calendar access.
* **Activities & Interest Tracking:** proposals with category, title, and description, controlled status transitions, toggleable participant interest, and an interested-users list showing names only.
* **Consolidated Calendar:** own slots plus visible slots from accessible calendars, in a compact chronological list.
* **Dashboard (`DashboardPage`):** overview of upcoming availability, active proposals, and items needing a response.
* **Tests & API Hardening:** request rate limiting, security headers middleware, normalized JSON error responses, health check endpoint, and automated tests covering both backend (`pytest`) and frontend (`vitest`).

## Omitted Features

* **Recurring Availability Rules (RRULEs):** slots represent concrete start/end timestamps rather than recurrence patterns.
* **In-App Comment Threads:** omitted so activity descriptions and interest indicators stay lightweight instead of turning the app into a messaging client.
* **notifications:** no internal/external notifications integration in this version.
* **Admin/superuser roles:** no special role exists; every user has the same capabilities.

## Future Improvements

With more time, I would tackle these next:

1. **Two-Way Calendar Sync:** export confirmed FlexTime activities to external calendars and import busy blocks so users don't double-book themselves.
2. **Recurring Weekly Availability:** let users define templates (e.g., "Tuesdays 18:00–21:00") with one-off overrides for holidays or busy weeks.
3. **Overlap Finder:** highlight time windows where multiple followed contacts are free at the same time before proposing an activity.
4. **PostgreSQL & Production Deployment Config:** add a production Compose profile with Postgres, Gunicorn, and Nginx serving the built Vite assets.
5. **Audit Logs:** record a full audit trail of state changes to debug issues, strengthen security, and provide clear *pistes d'audit* of who changed what and when.
6. **Holiday-Aware Availability:** support automatic holiday days and explicitly distinguish weekends from normal open days when creating and displaying availability.
7. **Smart Alerts:** for example, notify me when two or more people whose calendars I follow are free at the same time and there is an Open activity I would be interested in, or send a reminder shortly before a confirmed activity starts.
8. **Admin / Super-Admin:** add a management role to administer users.
9. **Benchmarking:** benchmark the solution (API response times, query counts, and frontend load performance) to establish baselines and guide optimization.
10. **Automated Code Review with SonarQube:** scan the codebase with SonarQube to catch code smells, bugs, and security issues early and continuously improve code quality.
