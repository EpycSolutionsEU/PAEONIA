# 0003. System Architecture and Deployment Model

- **Status:** Accepted
- **Date:** 2026-12-04
- **Deciders:** Project owner (EpycSolutions Group)
- **Related:** [Architecture Overview](../overview.md), ADR 0001, ADR 0002, ADR 0004

## Context

The deployment and runtime topology (OD-9), the database and persistence (OD-7)
and the client targets (OD-4) were open decisions. The first milestone needs a
concrete system shape so that auth, accounts, transactions and import can be
implemented consistently.

## Decision

We will build PAEONIA as a **server-based (cloud) system** with a clearly
separated client and API:

- A **backend API** (Node.js) owns business logic, authentication and data
  persistence. It is the only component that talks to the database.
- **PostgreSQL** is the system of record. Schema changes are applied through
  versioned migrations.
- **Redis** is used for caching, sessions and realtime event delivery where
  required.
- A **desktop client (Tauri)** and a **web frontend (React)** are the user
  interfaces; they communicate with the API only.

The exact hosting environments, distribution channel and update mechanism remain
open (OD-9) and are documented separately.

## Alternatives considered

| Alternative | Reason for rejection |
| --- | --- |
| Local-first / offline-first client with a local database | Not selected for this product iteration; a server-based model was chosen. |
| Hybrid (local data plus cloud sync) | Added complexity without a decided requirement; deferred. |
| Direct database access from the client | Violates least privilege and centralizes trust in the client; rejected. |

## Consequences

### Positive

- A single, authoritative data store simplifies consistency and backup.
- A clear client/API boundary keeps business rules in one place and eases
  multi-device use.

### Negative

- Requires operational infrastructure (database, cache) and network access.
- Raises privacy obligations, because personal finance data is stored on
  servers that the project must secure.

### Neutral

- Realtime delivery can start with database-backed delivery and adopt Redis
  pub/sub later without changing the API contract.

## Compliance and security impact

Storing personal finance data server-side activates the full weight of
[Security and Privacy](../../security/security-and-privacy.md): transport
security (HTTPS), least-privilege database access, secret management and strict
logging rules. Data classification and handling follow
[Agent Data Handling](../../../agents/DATA_HANDLING.md).

## Follow-up actions

- [ ] Decide the concrete environments and hosting (OD-9).
- [ ] Define the authentication and authorization model in detail (OD-8).
