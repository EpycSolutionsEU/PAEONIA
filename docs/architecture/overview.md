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

PAEONIA is at the initialization stage. The repository foundation is complete and
based on the EpycSolutions Group Development Standard. **No product code exists.**
As a consequence, most architecture information is explicitly marked below as an
open decision and MUST NOT be treated as fixed.

## 3. System overview

The system overview - purpose, scope and context - is **not yet defined**.

| Aspect | State |
| --- | --- |
| Purpose of the system | Open decision (see OD-1). |
| Scope and boundaries | Open decision (see OD-1). |
| Target users | Open decision (see OD-2). |
| Main components and responsibilities | Not yet defined. |
| Component interfaces | Not yet defined. |
| Data flows and external dependencies | Not yet defined. |
| Deployment and runtime topology | Open decision (see OD-9). |

## 4. Intended technology stack (provisional)

A provisional working stack was selected as the starting point for PAEONIA. It is
**not a finalized decision**; exact versions, additional libraries and the
database are open.

| Area | Intended technology | State |
| --- | --- | --- |
| Native/desktop client | Tauri | Provisional |
| Frontend | React with TypeScript, Tailwind CSS | Provisional |
| Backend | Node.js with Fastify | Provisional |
| Package manager | pnpm | Provisional |

## 5. Planned repository layout

The source directory layout is project specific and MUST be documented here once
it is defined. It is **not yet defined**. The repository currently contains only
the project foundation (standards, agent governance, CI baseline, templates) and
the archived `old/` directory.

## 6. Open decisions

Every item below is unresolved. When an item is decided, it MUST be recorded as
an Architecture Decision Record (ADR) under [`adr/`](adr) before or together with
the corresponding implementation.

| ID | Topic | Notes |
| --- | --- | --- |
| OD-1 | Product purpose and scope | Defines the system overview. |
| OD-2 | Target users and value proposition | Defines the short description and objective. |
| OD-3 | Feature set / MVP scope | Defines the README feature section. |
| OD-4 | Client framework details and targets | Tauri version, desktop/mobile targets. |
| OD-5 | Frontend libraries | State management, routing, internationalization, styling details. |
| OD-6 | Backend framework and runtime versions | Fastify / Node.js versions and modules. |
| OD-7 | Database and persistence | Engine, schema management, migrations. |
| OD-8 | Authentication and authorization model | Identities, sessions, roles, permissions. |
| OD-9 | Deployment and hosting topology | Environments, distribution, update channel. |
| OD-10 | Supported platforms and prerequisites | Operating systems and runtime requirements. |
| OD-11 | Cryptography and data-protection requirements | Where relevant to the product. |
| OD-12 | i18n / localization scope | Supported languages and default language. |
| OD-13 | Dependency licensing | Third-party license review (see [dependency guidance](../development/dependency-and-open-source.md)). |
| OD-14 | Release model and supported versions | Feeds [SECURITY.md](../../SECURITY.md). |
| OD-15 | Handling of the archived `old/` directory | Retain, archive under `docs/archive/`, or remove - pending an explicit decision. |

No ADR has been created yet because no architectural decision has been finalized.

## 7. Constraints and non-goals

Constraints, risks and non-goals are **not yet defined** and will be recorded once
the product objective (OD-1) is fixed.

## 8. Relationship to the standard

- This document is project documentation and is subordinate to the
  [Engineering Constitution](../standards/engineering-constitution.md) and the
  other [binding standards](../standards).
- Significant decisions MUST NOT remain only in this document; once taken, they
  MUST be recorded as ADRs under [`adr/`](adr).
- Deviations from any standard MUST follow the
  [Standard Hierarchy](../standards/standard-hierarchy.md) process.
