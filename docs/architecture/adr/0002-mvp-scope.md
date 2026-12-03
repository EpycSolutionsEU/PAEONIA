# 0002. MVP Scope (Foundation First)

- **Status:** Accepted
- **Date:** 2026-12-04
- **Deciders:** Project owner (EpycSolutions Group)
- **Related:** [Architecture Overview](../overview.md), ADR 0001, ADR 0004

## Context

Product scope and target users are fixed in ADR 0001. The feature set for the
first milestone was an open decision (OD-3). A first deliverable is required that
is small enough to build and verify, but complete enough to be a usable base for
the differentiating features.

## Decision

We will implement the first milestone as the **foundation of the product**:

1. **Authentication** - email and password registration, login, logout and
   session handling.
2. **Accounts** - create, list, update and delete financial accounts.
3. **Transactions** - record, list, update and delete transactions on accounts.
4. **Import** - import transactions from CSV files.

The differentiating capabilities from the product vision (for example a
financial memory, "money leaks" detection, financial goals) are **explicitly out
of scope** for this milestone and are planned for a later increment.

## Alternatives considered

| Alternative | Reason for rejection |
| --- | --- |
| Foundation plus one differentiating feature | The differentiating features build on accounts and transactions data that does not exist yet; the foundation must come first. |
| Port the feature breadth of the archived iteration | Not a fresh, compliant build and too large to verify as a first step. |
| A single prototype feature only | Produces a demo, not a base the product can grow on. |

## Consequences

### Positive

- A minimal, verifiable base (auth, accounts, transactions, import) that later
  features can build on.
- Clear scope boundary prevents scope creep into the design still being
  refined.

### Negative

- The product's differentiators are not visible in the first milestone.

### Neutral

- CSV import is chosen as the first import format; PDF and XLSX import may follow
  as separate increments.

## Compliance and security impact

Authentication and session handling are security-sensitive. Their design MUST
follow the [API and Integration](../../standards/api-and-integration.md) and
[Security and Privacy](../../security/security-and-privacy.md) standards.
Authentication changes on productive systems require explicit approval
([Agent Permissions](../../../agents/PERMISSIONS.md), level 4). This milestone
introduces authentication in a development environment only.

## Follow-up actions

- [ ] Define the data model for accounts and transactions (see ADR 0004 follow-ups).
- [ ] Plan the differentiating features as a later increment.
