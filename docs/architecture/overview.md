# PAEONIA Architecture Overview

> **Status:** Living document
> **Scope:** PAEONIA project
> **Source:** PAEONIA project documentation

## 1. Purpose

This document is the entry point for PAEONIA's architecture documentation. It
records the current, factual state of the project and makes every not-yet-decided
point explicit, so that nothing is mistaken for a fixed decision. It follows the
requirements defined in the
[architecture documentation standard](README.md) and the
[Documentation Standard](../standards/documentation-standard.md).

## 2. Current state

PAEONIA is at the foundation stage. The repository foundation is complete and
based on the EpycSolutions Group Development Standard, and the first product
milestone (authentication, accounts, transactions, CSV import) is under
construction. Decisions that are still open are explicitly marked below and MUST
NOT be treated as fixed.

## 3. System overview

PAEONIA is a **personal finance application for private individuals**
([ADR 0001](adr/0001-product-scope-and-target-users.md)). The system is
**server-based** ([ADR 0003](adr/0003-system-architecture-and-deployment-model.md)):
the backend owns data and business logic, and the clients only talk to the API.

| Aspect | State |
| --- | --- |
| Purpose of the system | Help private individuals understand and explain their finances (understand -> explain -> act). See [ADR 0001](adr/0001-product-scope-and-target-users.md). |
| Scope and boundaries | First milestone: authentication, accounts, transactions, CSV import. See [ADR 0002](adr/0002-mvp-scope.md). |
| Target users | Private individuals. See [ADR 0001](adr/0001-product-scope-and-target-users.md). |
| Main components and responsibilities | Backend API, PostgreSQL, Redis, React frontend, Tauri desktop shell. See [ADR 0003](adr/0003-system-architecture-and-deployment-model.md), [ADR 0004](adr/0004-repository-structure-and-technology-stack.md). |
| Component interfaces | HTTP/JSON between clients and backend; SQL between backend and PostgreSQL; Redis protocol between backend and Redis. |
| Data flows and external dependencies | Clients -> API -> PostgreSQL. Redis for sessions, cache and realtime delivery. Further external dependencies remain an open decision. |
| Deployment and runtime topology | Server-based model decided ([ADR 0003](adr/0003-system-architecture-and-deployment-model.md)); concrete environments and hosting remain open (OD-9). |

## 4. Technology stack

The stack is fixed in
[ADR 0004](adr/0004-repository-structure-and-technology-stack.md).

| Area | Technology |
| --- | --- |
| Native/desktop client | Tauri 2 |
| Frontend | React with TypeScript, Vite, Tailwind CSS, React Router |
| Backend | Node.js with Fastify, TypeScript |
| Database | PostgreSQL (driver `pg`, migration-based schema) |
| Cache / realtime | Redis (`ioredis`) |
| Package manager | pnpm (workspaces) |

Exact dependency versions are pinned in each `package.json` and the lockfile.
Additional libraries are recorded as their own ADRs when introduced.

## 5. Repository layout

The source is a pnpm workspace monorepo
([ADR 0004](adr/0004-repository-structure-and-technology-stack.md)):

| Project | Path | Responsibility |
| --- | --- | --- |
| Backend API | `backend/` | HTTP API, business logic, persistence. |
| Frontend | `frontend/` | React user interface. |
| Desktop shell | `frontend/src-tauri/` | Tauri 2 native shell around the frontend. |

The archived `old/` directory is retained locally as reference only and is not part
of the workspace.

## 6. Decisions and open points

Significant decisions are recorded as Architecture Decision Records (ADRs) under
[`adr/`](adr) before or together with the corresponding implementation. Decisions
that are still open are listed afterwards and MUST NOT be treated as fixed.

### 6.1 Decided (ADRs)

| ADR | Title | Resolves |
| --- | --- | --- |
| [0001](adr/0001-product-scope-and-target-users.md) | Product scope and target users | OD-1, OD-2 |
| [0002](adr/0002-mvp-scope.md) | MVP scope (foundation first) | OD-3 |
| [0003](adr/0003-system-architecture-and-deployment-model.md) | System architecture and deployment model | OD-7, OD-9 (model) |
| [0004](adr/0004-repository-structure-and-technology-stack.md) | Repository structure and technology stack | OD-4, OD-5, OD-6 |

### 6.2 Open decisions

| ID | Topic | Notes |
| --- | --- | --- |
| OD-4 | Client framework details and targets | Tauri 2 and desktop-first are set ([ADR 0004](adr/0004-repository-structure-and-technology-stack.md)); mobile targets remain open. |
| OD-5 | Frontend library details | React, Vite, Tailwind CSS and React Router are set ([ADR 0004](adr/0004-repository-structure-and-technology-stack.md)); state and data libraries remain open. |
| OD-8 | Authentication and authorization model | Only email/password sessions exist so far; roles, multi-factor and identity linking remain open. |
| OD-9 | Deployment and hosting topology | Server-based model decided ([ADR 0003](adr/0003-system-architecture-and-deployment-model.md)); concrete environments, distribution and update channel remain open. |
| OD-10 | Supported platforms and prerequisites | Operating systems and runtime requirements remain open. |
| OD-11 | Cryptography and data-protection requirements | Where relevant to the product. |
| OD-12 | i18n / localization scope | Supported languages and default language. |
| OD-13 | Dependency licensing | Third-party license review (see [dependency guidance](../development/dependency-and-open-source.md)). |
| OD-14 | Release model and supported versions | Feeds [SECURITY.md](../../SECURITY.md). |

OD-15 (handling of the archived `old/` directory) is decided: the archived
iterations are retained locally as reference only and excluded from the
repository (see [ADR 0001](adr/0001-product-scope-and-target-users.md) and
[`.gitignore`](../../.gitignore)).

## 7. Constraints and non-goals

- Personal finance data is personal and confidential; handling MUST follow the
  [security and privacy standard](../security/security-and-privacy.md) and the
  [Agent Privacy rules](../../agents/PRIVACY.md).
- The archived `old/` iterations are not a source of truth and are not ported.
- The first milestone deliberately excludes the differentiating features
  (financial memory, money leaks, goals); see [ADR 0002](adr/0002-mvp-scope.md).
- Further constraints, risks and non-goals are recorded as the product matures.

## 8. Relationship to the standard

- This document is project documentation and is subordinate to the
  [Engineering Constitution](../standards/engineering-constitution.md) and the
  other [binding standards](../standards).
- Significant decisions MUST NOT remain only in this document; once taken, they
  MUST be recorded as ADRs under [`adr/`](adr).
- Deviations from any standard MUST follow the
  [Standard Hierarchy](../standards/standard-hierarchy.md) process.
