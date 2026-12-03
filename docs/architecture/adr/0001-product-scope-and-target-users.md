# 0001. Product Scope and Target Users

- **Status:** Accepted
- **Date:** 2026-12-04
- **Deciders:** Project owner (EpycSolutions Group)
- **Related:** [Architecture Overview](../overview.md), ADR 0002, ADR 0003, ADR 0004

## Context

PAEONIA is initialized on the EpycSolutions Group Development Standard. Before
this decision, the product purpose and the target users were explicitly open
(open decisions OD-1 and OD-2 in the
[architecture overview](../overview.md)), so no product behavior could be defined
without inventing facts.

The repository retains two archived predecessor iterations under `old/`
(a local-first finance manager and a server-based financial OS). They are kept
locally for reference only and are not part of the PAEONIA foundation. Their
guiding idea was that a finance application must not merely display numbers but
explain them ("understand, explain, act").

## Decision

We will build PAEONIA as a **personal finance application for private
individuals**, positioned as a **new concept** in the finance domain rather than
a continuation of the archived iterations. The archived code in `old/` is treated
as reference only and is not ported.

The product is guided by the principle **understand -> explain -> act**: it must
help users understand where their money goes, explain why it changed, and support
decisions. The differentiating capabilities (for example a financial memory that
answers "why did this happen?") are part of the product vision but are not part
of the first milestone (see ADR 0002).

## Alternatives considered

| Alternative | Reason for rejection |
| --- | --- |
| Continue or port the archived `old/` iterations | They are archived, not a compliant foundation, and would carry legacy constraints; a fresh build on the current standard was chosen. |
| Build PAEONIA in a domain other than personal finance | The retained context, product name and predecessor iterations all point to personal finance; no other domain was requested. |
| Delay the decision and stay technology/domain neutral | Blocks any product work, because scope and interfaces depend on it. |

## Consequences

### Positive

- A clear product purpose and audience unblock architecture and feature work.
- The "explain, do not just display" principle gives a consistent product north star.

### Negative

- A precise value proposition and competitive boundary still need refinement as
  the product matures.

### Neutral

- The archived `old/` iterations remain available as design reference but are not
  a source of truth.

## Compliance and security impact

Personal finance data is personal and confidential. All product work MUST follow
[Security and Privacy](../../security/security-and-privacy.md) and the
[Agent Privacy rules](../../../agents/PRIVACY.md). Data protection and least
privilege are treated as design constraints from the start.

## Follow-up actions

- [ ] Refine the value proposition and non-goals in the architecture overview.
- [ ] Record the first milestone scope (ADR 0002).
