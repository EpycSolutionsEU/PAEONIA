# Changelog

All notable changes to this repository are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Entries must reflect the actual development state. Do not invent versions,
dates, features or fixes. PAEONIA has no released version yet; no version number
is assigned until the first real release.

---

## [Unreleased]

### Added

- Initialized the PAEONIA repository foundation on the EpycSolutions Group
  Development Standard (repository: `EpycSolutionsEU/PAEONIA`).
- Engineering Constitution and standards documentation under `docs/standards/`.
- Architecture, development, operations and security documentation under
  `docs/`.
- PAEONIA architecture overview with a transparent list of open product and
  technology decisions (`docs/architecture/overview.md`).
- GitHub Issue Forms, pull request template and label system.
- GitHub Actions CI and pull request validation workflows.
- Repository foundation files: `README.md`, `CONTRIBUTING.md`,
  `CONTRIBUTORS.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `SUPPORT.md`.
- Repository license: EpycSolutions Group Public Source License (`LICENSE.md`).
- Editor and Git configuration: `.editorconfig`, `.gitattributes`, `.gitignore`.
- EpycSolutions Group Agent Governance Standard: `AGENTS.md` as the agent entry
  point and the `agents/` rule set (governance, permissions, security, privacy,
  data handling, autonomy, human oversight, approvals, development, Git,
  testing, documentation, communication, tool usage, error handling,
  auditability, task lifecycle, role definitions, incident response,
  exceptions).
- Agent templates under `agents/templates/` (agent, task, approval, report,
  incident) and role definitions under `agents/roles/`.
- Central EpycSolutions Group support, contact and community channels
  (`SUPPORT.md`), referenced consistently from `README.md`, `SECURITY.md`,
  `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` and the GitHub issue templates.
- Architecture decision records establishing product scope, MVP scope, the
  server-based system architecture and the repository/technology stack
  (`docs/architecture/adr/0001`-`0004`).
- pnpm workspace monorepo: root `package.json`, `pnpm-workspace.yaml`,
  `pnpm-lock.yaml` and a shared ESLint flat configuration (`eslint.config.mjs`).
- Backend service `@paeonia/backend`: Fastify HTTP API with a normalized
  response envelope, PostgreSQL access layer, Redis client, SQL migration
  runner, environment configuration, health/readiness endpoints, session-based
  authentication (scrypt password hashing, HMAC-hashed session tokens), account
  and transaction CRUD with derived balances, and idempotent CSV import.
- Backend unit tests under `backend/test/` for configuration, crypto, CSV
  parsing and request validation.
- Frontend application `@paeonia/frontend`: Vite + React + TypeScript single
  page app with Tailwind CSS, a typed API client, a session context, protected
  routing and pages for login, registration, dashboard, accounts, transactions
  and CSV import.
- Local development infrastructure: `docker-compose.yml` (PostgreSQL and Redis)
  and a documented `.env.example`.
- CI stack job that lints, typechecks, builds and tests the Node workspace.

### Changed

- _none_

### Deprecated

- _none_

### Removed

- _none_

### Fixed

- _none_

### Security

- _none_

---

## Release notes conventions

- Group entries under `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed` and
  `Security`.
- Reference related issues or pull requests where useful.
- One entry may link to a migration note for breaking changes.
- Unreleased changes accumulate under `[Unreleased]` until a release is tagged.
- When a release is tagged, move the entries under a new `[X.Y.Z] - YYYY-MM-DD`
  heading and add a fresh empty `[Unreleased]` section.
