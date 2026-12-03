# 0004. Repository Structure and Technology Stack

- **Status:** Accepted
- **Date:** 2026-12-04
- **Deciders:** Project owner (EpycSolutions Group)
- **Related:** [Architecture Overview](../overview.md), ADR 0002, ADR 0003

## Context

The technology stack was previously documented as *provisional* (OD-4, OD-5, OD-6,
OD-7) and the repository contained no product code. Implementing the first
milestone requires a fixed, reproducible project layout and a decided stack.

## Decision

We will use a **pnpm workspace monorepo** with the following top-level projects:

| Project | Path | Responsibility |
| --- | --- | --- |
| Backend API | `backend/` | HTTP API, business logic, persistence. |
| Web/desktop frontend | `frontend/` | React user interface. |
| Desktop shell | `frontend/src-tauri/` | Tauri native shell around the frontend. |

The stack is fixed as:

- **Frontend:** React with TypeScript, Vite, Tailwind CSS, React Router.
- **Desktop shell:** Tauri 2.
- **Backend:** Node.js with Fastify, TypeScript.
- **Persistence:** PostgreSQL (driver `pg`), migration-based schema.
- **Cache/realtime:** Redis (`ioredis`).
- **Package manager:** pnpm workspaces.

Exact dependency versions are pinned in the respective `package.json` files and
the lockfile. The archived `old/` directory is **not** part of the workspace and
is excluded from version control.

## Alternatives considered

| Alternative | Reason for rejection |
| --- | --- |
| Reuse the archived monorepo layout as-is | Archived and not aligned with the current standard; a fresh scaffold was chosen. |
| Separate repositories per component | Higher coordination cost for a single product at this stage. |
| A different backend framework than Fastify | Fastify was already chosen and proven in the predecessor context; no reason to change. |

## Consequences

### Positive

- One install, one lockfile, shared tooling and reproducible builds.
- Clear separation of concerns between API and client.

### Negative

- A monorepo requires disciplined workspace boundaries.

### Neutral

- Additional libraries (for example a state-management or data-fetching library)
  are decided separately and recorded as their own ADRs when introduced.

## Compliance and security impact

Every dependency addition MUST follow
[Dependency and Open Source](../../development/dependency-and-open-source.md),
including license review (OD-13). Secrets MUST NOT be committed; configuration is
provided through environment files that are ignored by Git, with committed
`.env.example` templates.

## Follow-up actions

- [ ] Define the database schema and migration strategy (OD-7).
- [ ] Define the authentication and authorization model (OD-8).
- [ ] Define supported platforms and prerequisites (OD-10).
