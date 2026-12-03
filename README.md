# PAEONIA

<!--
  CI status badge - enable after the repository is published on GitHub.

  ![CI](https://github.com/EpycSolutionsEU/PAEONIA/actions/workflows/ci.yml/badge.svg?branch=dev)
-->

PAEONIA is a new EpycSolutions Group software product. It is developed on the
binding [EpycSolutions Group Development Standard](docs/standards/engineering-constitution.md).

This repository contains the standard-compliant **project foundation** and the
first **product milestone** (currently under development). The product scope and
target users are fixed and recorded as Architecture Decision Records under
[`docs/architecture/adr/`](docs/architecture/adr).

---

## 1. Project Name

**PAEONIA**

## 2. Short description

PAEONIA is a new, standalone EpycSolutions Group product: a **personal finance
application for private individuals**, built as a fresh concept in the finance
domain (see [ADR 0001](docs/architecture/adr/0001-product-scope-and-target-users.md)).
It is independent of the archived iterations retained under `old/`.

The product follows the principle **understand -> explain -> act**: it should
not merely display numbers but help users understand where their money goes and
why it changed.

The repository provides the foundation, the binding engineering standards, the
Agent Governance Standard and the CI baseline, and is building the first product
milestone.

## 3. Project objective

PAEONIA's objective is to give private individuals a trustworthy, explainable
view of their finances: to show what happened, explain why it happened and
support informed decisions.

The objective of this repository is to provide one complete, verifiable and
long-term maintainable foundation, and to build the product on top of it. The
first product milestone (authentication, accounts, transactions and CSV import)
is recorded in [ADR 0002](docs/architecture/adr/0002-mvp-scope.md).

## 4. Development Name

**EpycSolutions Group**

## 5. Project status

**Pre-Alpha / Foundation.**

The repository foundation is complete and standard-compliant. Product
implementation has started with the first milestone; no maturity stage (Alpha,
Beta, Stable - see [Release and Lifecycle](docs/operations/release-and-lifecycle.md))
has been reached yet. No version numbers are assigned until the first real
release.

## 6. Features

The first product milestone (see [ADR 0002](docs/architecture/adr/0002-mvp-scope.md))
comprises:

- **Authentication** - email and password registration, login, logout and
  sessions.
- **Accounts** - manage financial accounts.
- **Transactions** - record and manage transactions on accounts.
- **Import** - import transactions from CSV files.

Further differentiating capabilities are planned for later increments and are not
part of this milestone.

In addition, the repository foundation provides the following (non-product)
capabilities:

- The binding engineering standards under [`docs/standards/`](docs/standards).
- Architecture, development, operations and security documentation under
  [`docs/`](docs).
- The Agent Governance Standard: [`AGENTS.md`](AGENTS.md) and the
  [`agents/`](agents) rule set.
- GitHub Issue Forms, a pull request template and a label system under
  [`.github/`](.github).
- A technology-agnostic CI baseline built on GitHub Actions.
- Repository foundation files: `README.md`, `CONTRIBUTING.md`, `CONTRIBUTORS.md`,
  `CODE_OF_CONDUCT.md`, `SECURITY.md`, `SUPPORT.md`, `CHANGELOG.md`, `LICENSE.md`
  and the editor/Git configuration files.

## 7. Tech stack

The technology stack is fixed (see [ADR 0004](docs/architecture/adr/0004-repository-structure-and-technology-stack.md)):

| Area | Technology |
| --- | --- |
| Native/desktop client | Tauri 2 |
| Frontend | React with TypeScript, Vite, Tailwind CSS, React Router |
| Backend | Node.js with Fastify, TypeScript |
| Database | PostgreSQL (driver `pg`, migration-based schema) |
| Cache / realtime | Redis (`ioredis`) |
| Package manager | pnpm (workspaces) |

The system is server-based: the backend owns data and business logic and is the
only component that accesses the database (see
[ADR 0003](docs/architecture/adr/0003-system-architecture-and-deployment-model.md)).
Exact dependency versions are pinned in each `package.json` and the lockfile.

The repository foundation itself (standards and documentation) is written in
Markdown, YAML and basic shell scripting and requires no application runtime.

## 8. Prerequisites

To work on the product:

- Node.js (LTS) and pnpm.
- PostgreSQL and Redis (a Docker Compose setup is provided for local
  development).
- Rust and the platform toolchain required by Tauri 2 for native builds.

Working with the repository foundation alone requires only:

- Git.
- A GitHub account with access to the repository.

## 9. Installation

There is no installable product yet.

The repository foundation follows the
[project initialization](docs/development/project-initialization.md) flow. To use
the repository:

1. Clone the repository.
2. Follow [CONTRIBUTING.md](CONTRIBUTING.md) for the development workflow.
3. Configure the required branch protection described in
   [Branch Protection](docs/operations/branch-protection.md).

## 10. Configuration

Repository-wide defaults are defined by:

- [`.editorconfig`](.editorconfig) - formatting and encoding rules.
- [`.gitattributes`](.gitattributes) - line endings, binary handling, merge rules.
- [`.gitignore`](.gitignore) - ignored files and directories.
- [`.github/labels.yml`](.github/labels.yml) - label definitions.

Product configuration does not exist yet. Once the stack is implemented,
environment variables MUST be documented in a `.env.example` file.

## 11. Development environment

The development environment for the product is not yet configured.

The repository foundation requires any text editor or IDE; recommended settings
are enforced by [`.editorconfig`](.editorconfig). The CI baseline runs on GitHub
Actions and requires no local setup beyond Git.

## 12. Usage and start

There is no application to start yet. Follow
[CONTRIBUTING.md](CONTRIBUTING.md) to work on the repository foundation, the
standards or the agent rule set.

## 13. Project structure

```text
.
├── .github/
│   ├── ISSUE_TEMPLATE/        # Issue Forms and their configuration
│   ├── workflows/             # GitHub Actions workflows (CI baseline)
│   ├── labels.yml             # Label definitions
│   └── PULL_REQUEST_TEMPLATE.md
├── docs/
│   ├── architecture/          # Architecture documentation, overview and ADRs
│   ├── development/           # Development, Git and dependency guidance
│   ├── operations/            # CI/CD, DevOps and release documentation
│   ├── security/              # Security, privacy and AI/automation standards
│   └── standards/             # Binding engineering standards
├── backend/                   # Backend API (Fastify, TypeScript)
├── frontend/                  # React frontend and Tauri shell (frontend/src-tauri)
├── agents/                    # Agent Governance Standard (rules, templates, roles)
├── old/                       # Archived pre-PAEONIA iterations (not part of the foundation)
├── README.md
├── CONTRIBUTING.md
├── CONTRIBUTORS.md
├── CODE_OF_CONDUCT.md
├── SECURITY.md
├── SUPPORT.md
├── CHANGELOG.md
├── LICENSE.md
├── AGENTS.md                  # Entry point for AI agents
├── .editorconfig
├── .gitattributes
└── .gitignore
```

`old/` holds earlier, archived iterations that predate PAEONIA. It is retained
locally as reference only, excluded from the repository (see
[`.gitignore`](.gitignore)) and is not part of the pnpm workspace.

## 14. Documentation

- [Documentation index](docs/README.md)
- [Engineering Constitution](docs/standards/engineering-constitution.md)
- [Standard hierarchy](docs/standards/standard-hierarchy.md)
- [Standard manifest and verification](docs/standards/standard-manifest.md)
- [PAEONIA architecture overview and open decisions](docs/architecture/overview.md)
- [Project initialization](docs/development/project-initialization.md)
- [Git workflow](docs/development/git-workflow.md)
- [Agent Governance Standard](AGENTS.md) and [agent rules](agents/README.md)

## 15. Contribution

See [CONTRIBUTING.md](CONTRIBUTING.md) for prerequisites, branch conventions,
commit conventions, the pull request process and quality requirements.

## 16. Contributors

See [CONTRIBUTORS.md](CONTRIBUTORS.md).

## 17. Security

See [SECURITY.md](SECURITY.md). Security vulnerabilities must never be reported
through public issues or pull requests; use the private process described there.
The supported-versions policy is documented there as well: no version is
supported until the first release.

## 18. License

This repository is released under the EpycSolutions Group Public Source License,
Version 1.0. The full terms are in [`LICENSE.md`](LICENSE.md).

Do not create or modify a `LICENSE` file without an explicit decision (see
[`docs/development/dependency-and-open-source.md`](docs/development/dependency-and-open-source.md)).

## 19. Support

Technical questions and problems are handled by the central EpycSolutions Group
support:

- **Email:** [support@epycsolutions-group.eu](mailto:support@epycsolutions-group.eu)

See [SUPPORT.md](SUPPORT.md) for what a support request should contain. Security
vulnerabilities MUST NOT be reported through this channel; follow the private
process in [SECURITY.md](SECURITY.md).

## 20. Contact

General business and other enquiries:

- **Email:** [contact@epycsolutions-group.eu](mailto:contact@epycsolutions-group.eu)

## 21. Community

EpycSolutions Group uses Discord as the official community and communication
platform:

- **Discord:** [EpycSolutions Group Discord](https://discord.gg/fRQTnHYrek)

> [!NOTE]
> The addresses above are the central EpycSolutions Group standard values. They
> MUST NOT be replaced with invented, project-specific addresses. Project-specific
> support or contact options MAY only be added when explicitly provided by the
> project owner, in addition to the values above.
