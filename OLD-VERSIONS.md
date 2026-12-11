# Archived iterations: `old/v0.1` and `old/v0.2`

`old/` holds earlier iterations that predate PAEONIA. It is excluded from the
pnpm workspace and from version control (see [`.gitignore`](.gitignore)) and is
kept locally as reference only. This document records the **design structure** of
the two archived iterations so earlier decisions can be traced. It describes the
archived code as found; it is **not** a specification for PAEONIA and does not
state that any of these capabilities are part of the current product.

- `old/v0.1` - a local-first finance analysis application with on-device AI.
- `old/v0.2` - a re-architecture into a Monorepo with a PostgreSQL backend, a
  proper authentication/RBAC stack and a Tauri desktop shell, focused on the
  platform rather than the financial domain.

## At a glance

| Area | v0.1 | v0.2 |
| --- | --- | --- |
| Internal name | `finance-manager` (local) | `financial-os` |
| Shape | Flat full-stack app (browser) | Monorepo (`backend/`, `frontend/`, `docs/`) |
| Backend | Express 4 | Custom Node.js `http` server |
| Database | SQLite via `better-sqlite3` (local file) | PostgreSQL 17 via `pg` (raw SQL) |
| Cache / realtime | - | Redis 7 via `ioredis` |
| Frontend | React 18, Zustand, state-based routing | React 19, `react-router-dom` 7, React Context |
| Desktop shell | - | Tauri 2 |
| Styling | Tailwind CSS 3, dark-only | Tailwind CSS 4 (`@tailwindcss/vite`) |
| AI | On-device Llama (`node-llama-cpp`) | Planned only, not implemented |
| Auth | bcrypt + session tokens + RBAC | scrypt + session cookies + OAuth + RBAC |
| Migrations | Inline `CREATE TABLE IF NOT EXISTS` on startup | Versioned SQL migration (PostgreSQL) |

---

# v0.1 - local finance analysis with on-device AI

## Purpose

A local, single-machine application that imports bank transactions, normalises
merchants, categorises bookings and detects recurring contracts/subscriptions,
using a **fully local** Llama model for the AI steps (no external API calls).
All data lives in `~/.finance-manager/` (models in `models/`, exports in
`exports/`, database as `finance.db`). If the Llama runtime or model is missing,
the app routes the user into a setup wizard.

## Tech stack

- **Backend:** `express` 4, `better-sqlite3` 11, `multer` (uploads),
  `cookie-parser`, `cors`, `bcryptjs`.
- **AI:** `node-llama-cpp` 3.14.5 (loaded via dynamic ESM import).
- **Frontend:** `react` 18, `zustand` 5 (RC), `lucide-react`.
- **Import:** `papaparse` (CSV), `pdf-parse` (PDF), `xlsx` (Excel).
- **Tooling:** `vite` 5, `tailwindcss` 3, `postcss` + `autoprefixer`,
  `typescript` 5, `tsx`, `concurrently`.
- **Ports:** backend `3001`, frontend dev server `5173` (Vite proxies `/api`).

## Directory / layer architecture

```text
old/v0.1/
├── src/                 # React frontend
│   ├── components/      # UI building blocks
│   ├── pages/           # One component per screen
│   ├── lib/             # api.ts (fetch client) + store.ts (Zustand)
│   ├── App.tsx          # Page switch + setup guard
│   └── index.css        # Tailwind layers + component classes
├── server/              # Express backend
│   ├── engine/          # Analysis pipeline + recurrence detection
│   ├── llm/             # Provider, rule-based fallback, setup/download
│   ├── banking/         # Bank provider factory (Tink adapter)
│   ├── billing/         # Billing provider factory (Stripe adapter)
│   ├── import/          # CSV / PDF / XLSX parsers
│   ├── index.ts         # Server entry + routes
│   ├── db.ts            # Schema + inline migrations
│   ├── auth.ts          # Sessions + RBAC
│   └── training.ts, quality.ts, feedback.ts, notifications.ts, export.ts
├── shared/              # Types + helpers shared by client and server
│   ├── types.ts
│   └── utils.ts
└── data/                # Local SQLite database
```

**Layers:** the frontend talks to the backend through a single `fetch` wrapper
(`src/lib/api.ts`); the backend is the only component that touches the database;
`shared/` carries the types and utilities both sides import.

## Frontend design

- **Routing:** no router. The current screen is a field in the Zustand store
  (`page`), and `App.tsx` renders the matching page component.
- **State:** one large Zustand store (`src/lib/store.ts`) holding UI state,
  financial data, auth/permission state, LLM state, analysis progress and a
  toast system, with a large set of action methods.
- **API client:** a single typed wrapper (`src/lib/api.ts`) over every backend
  route, using credentials-included requests.
- **Pages:** dashboard, contracts, merchants, transactions, import,
  imports, accounts, analysis, quality, setup, training, feedback, LLM debug,
  notifications, settings, profile.
- **Components:** sidebar, top nav, toasts, permission gate (`IfPerm`),
  checkbox, modals, select, tier badge.
- **Styling:** Tailwind with a **dark-only** theme. A small design system is
  defined in `tailwind.config.js` (colour roles such as `bg`/`fg`/`accent` and
  semantic states, Inter + JetBrains Mono) plus component classes
  (`.btn`, `.card`, `.input`, `.sidebar-item`, `.table-wrap`, `.tabs`) in
  `index.css`.

## Backend design

- **HTTP:** Express with `cors`, `cookie-parser` and `multer`; routes are
  mounted in a single entry file. Configuration is loaded by a small
  dependency-free `.env` reader.
- **Database:** SQLite (`better-sqlite3`), WAL mode, foreign keys on. Schema is
  created with inline `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE` statements
  guarded by `PRAGMA table_info` checks.
- **Core tables:** `transactions`, `merchants`, `contracts`, `feedback`,
  `training_examples`, `analysis_runs` / `analysis_stages` / `analysis_logs`,
  `llm_traces`, `import_sessions`, `accounts`, `merchant_rules`,
  `notifications`, plus auth tables (`users`, `user_sessions`, `roles`,
  `permissions`) and billing (`subscriptions`).
- **Auth:** bcrypt password hashing, random session tokens (hashed at rest),
  a default owner bootstrapped on first start, and a permission set mapped onto
  built-in roles (`owner`, `admin`, `manager`, `user`, `viewer`).
- **AI layer:** an `LLMProvider` interface with a `LocalLlamaProvider`
  (on-device) and a deterministic **rule-based fallback** used when the runtime
  is unavailable. `setup.ts` handles model download, runtime diagnostics and
  local model discovery.
- **Analysis pipeline:** a job manager tracks each run stage by stage. The
  stage list is: load transactions, normalise, group merchants, detect
  recurrence, LLM analysis, categorise, detect contracts, finalise overview.
  Recurrence detection is a statistical pass over booking intervals
  (weekly/biweekly/monthly/quarterly/semiannual/annual).
- **Provider abstractions (factory pattern):** `banking/` registers
  `IBankProviderAdapter` implementations (Tink) and `billing/` registers
  `IBillingProvider` implementations (Stripe, incl. checkout and webhooks), so
  a provider can be swapped without touching route code.
- **Import pipeline:** CSV (`papaparse`), PDF (`pdf-parse`) and XLSX (`xlsx`),
  each running through a preview stage that shows the detected format, suggested
  column mapping and sample rows before committing.

## Notable features

Multi-format import with preview; merchant normalisation and rules; recurrence
and contract detection; a data-quality workflow (duplicates, amount anomalies,
false contracts); a feedback loop that stores user corrections as training
data; LLM call tracing for debugging; an analysis job queue with logs; a
persistent notification inbox; and provider-based banking and billing.

## Design decisions and limitations

- Flat frontend with **state-based routing** instead of a router.
- A **monolithic** Express entry file rather than modular route registration.
- **SQLite only**, single-machine, no client/server database.
- **Dark-only** theme.
- Local-first: no cloud sync; multi-user RBAC exists but single-user local use
  is the primary mode.

---

# v0.2 - platform re-architecture (backend, auth, desktop)

## Purpose

A self-hosted finance analysis platform (`financial-os`, `0.1.0`), rebuilt as a
Monorepo with a server-based backend and a Tauri desktop client. The focus of
this iteration was the **platform**: authentication, RBAC, notifications and a
desktop shell. The financial domain itself is described as a plan
(three tiers: data, understanding, action) rather than implemented.

## Tech stack

- **Workspace:** pnpm Monorepo (`backend/`, `frontend/`, `docs/`), Node 22,
  TypeScript 6, ESLint 9 flat config.
- **Backend:** Node.js built-in `http` (no Express/Fastify), `pg` 8 (raw
  parameterised SQL, no ORM), `ioredis` 5, `jose` 6 (OIDC/JWT), `resend` for
  email, `tsx` for development.
- **Frontend:** `react` 19, `react-router-dom` 7, `vite` 8, `tailwindcss` 4
  (`@tailwindcss/vite`), `zustand` 5, `axios`, import libraries
  (`papaparse`, `xlsx`, `pdf-parse`), and `node-llama-cpp` listed as a
  dependency.
- **Desktop:** Tauri 2 (`@tauri-apps/api`, `@tauri-apps/cli`, OS/opener
  plugins), icon set for macOS/Windows/Linux, transparent window config.
- **Infrastructure:** Docker Compose with `postgres:17-alpine`,
  `redis:7-alpine` and a backend service (healthcheck on `/health`).

## Directory / layer architecture

```text
old/v0.2/
├── backend/             # @financial-os/backend
│   ├── src/             # app.ts (server + routes), index.ts, auth, services
│   ├── test/            # integration.test.ts, security.test.ts
│   ├── Dockerfile
│   └── docs reference
├── frontend/            # React app + Tauri shell
│   ├── src/
│   │   ├── contexts/    # AuthContext, NotificationContext
│   │   ├── routing/     # desktop-routing.tsx
│   │   ├── services/    # api.service.ts, auth.service.ts
│   │   ├── types/       # rbac, authentication, two-factor, notification
│   │   ├── style/       # index.css and related stylesheets
│   │   ├── app-routing.tsx
│   │   └── financial-os.tsx   # entry (providers + router + shell)
│   └── src-tauri/       # Rust shell, capabilities, icons, tauri.conf.json
├── docs/                # Backend.md, Database.md, Permissions.md, ...
└── docker-compose.yml
```

## Backend design

- **HTTP:** a **custom Node `http` server** (no framework). The request
  lifecycle is: assign `X-Request-ID`; set security headers
  (`Cache-Control: no-store`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer`); validate the `Origin` against the allowlist;
  apply rate limits (general and stricter for auth POSTs); match the route;
  then audit-log with request metadata.
- **Database:** PostgreSQL, raw SQL through `pg`. A versioned migration
  (`schema_migrations`) creates: `users`, `credentials`, `sessions`,
  `oauth_accounts`, `oauth_states`, `password_reset_tokens`,
  `email_verification_tokens`, `notifications` and `notification_events`
  (an outbox with a cursor column).
- **Auth:** server-side sessions stored as hashes and delivered via
  `HttpOnly`, `SameSite=Lax` cookies (no bearer tokens; `__Host-` prefix in
  production). Passwords use scrypt (N=32768, r=8, p=1). OAuth via Google and
  Apple OIDC with PKCE. Email verification and password reset use single-use
  tokens (reset invalidates all sessions). 2FA is not implemented here.
- **Security posture:** fails closed on unsafe configuration (wildcard CORS,
  insecure `SameSite`, missing production HTTPS origin); constant-time password
  checks with a dummy hash for unknown users; per-IP rate limiting; strict
  input validation. Covered by a dedicated security test suite.

## Frontend design

- **Entry:** `financial-os.tsx` composes `AuthProvider` -> `BrowserRouter` ->
  `NotificationProvider` -> `AppRouting` plus a toast viewport.
- **Routing:** `app-routing.tsx` detects the runtime (Tauri desktop vs web) and
  delegates to `desktop-routing.tsx`, which separates unauthenticated auth
  routes from an `AuthenticatedRoutes` guard that checks the session before
  rendering.
- **Contexts:** `AuthContext` (session handshake, sign-in/register/sign-out,
  OAuth, email verification, RBAC helpers such as `hasPermission` /
  `hasMinRole`, focus refresh) and `NotificationContext` (per-user polling with
  exponential backoff, cursor-based event sync, separate toasts vs persistent
  notifications, pause when the tab is hidden).
- **Services:** a single `axios` instance (`withCredentials`, timeout) that
  clears session state on `401`, plus a stateless `auth.service.ts`.
- **Platform utility:** `plattform.ts` detects Tauri vs web and the OS, exposing
  helpers such as `isDesktop`, `isMobile`, `isMacOS`.
- **Desktop shell:** Tauri 2 window (transparent, rounded, minimum 1000x700,
  product name `financialos`, identifier `eu.epycsolutions.software-solutions.financialos`),
  with the OS/opener plugins and per-platform icon bundling.

## RBAC / permissions model

A single ascending hierarchy (L0-L7) with 21 granular permissions:

| Level | Role | Adds |
| --- | --- | --- |
| L0 | `standard_user` | own notifications, own profile, own session |
| L1 | `premium_starter` | advanced UI |
| L2 | `premium_pro` | increased limits, advanced reports |
| L3 | `tester` | AI hub link, seed/snapshot, beta access |
| L4 | `premium_partner` | priority queue |
| L5 | `customer_support_agent` | support writes, read users |
| L6 | `customer_support_manager` | team manage, impersonate |
| L7 | `administrator` | all permissions incl. role management and system |

Enforcement is backend-side: every protected route runs `requireSession()` ->
`loadSessionUser()` -> `requireRole(currentUser, 'standard_user')` — the
baseline guard — and adds `requirePermission()` gates for finer checks. The
role strings are healed at load time for legacy accounts.

## Notable features

End-to-end authentication (register, login, logout, email verification,
password reset, Google/Apple OAuth); a hierarchical RBAC system; a notification
system with a persistent inbox and cursor-based polling; a Docker development
stack (PostgreSQL + Redis + hot-reload backend); and a Tauri desktop shell with
native platform detection.

## Design decisions and limitations

- **Financial domain not implemented yet:** accounts, bookings and contracts
  are described as a plan (see `more_features.md`), not built.
- **No HTTP framework:** the backend hand-rolls routing, headers and rate
  limiting on the Node `http` module.
- **Desktop-first:** the web (non-Tauri) path is not a supported target.
- **Polling, not push:** notification sync uses polling; Redis pub/sub is not
  used for realtime delivery yet.
- **No 2FA / passkeys / push** in this iteration.
- OAuth and email delivery require external configuration (provider env vars and
  an email gateway).

---

## How the iterations relate to PAEONIA

The two archives show a clear progression: v0.1 explored the **financial
domain** with a local, AI-assisted, SQLite app; v0.2 rebuilt the **platform**
(Monorepo, PostgreSQL, server-side auth, RBAC, Tauri) but left the financial
domain open. PAEONIA continues from that platform direction - server-based,
PostgreSQL, session cookies, layered standards - while adding the financial
domain back on top of the current architecture (see
[`docs/architecture/overview.md`](docs/architecture/overview.md) and the ADRs
under [`docs/architecture/adr/`](docs/architecture/adr)).

The archives are kept as reference only and are not part of the workspace, the
build or the test suite.
