# PAEONIA

<!--
  CI status badge - enable after the repository is published on GitHub.

  ![CI](https://github.com/EpycSolutionsEU/PAEONIA/actions/workflows/ci.yml/badge.svg?branch=dev)
-->

PAEONIA is a new EpycSolutions Group software product. It is developed on the
binding [EpycSolutions Group Development Standard](docs/standards/engineering-constitution.md).

This repository currently contains the complete, standard-compliant **project
foundation** only. No product functionality is implemented yet. Product scope,
objective and features are not yet fixed and are tracked transparently as open
decisions in [the architecture overview](docs/architecture/overview.md).

---

## 1. Project Name

**PAEONIA**

## 2. Short description

PAEONIA is a new, standalone EpycSolutions Group product, independent of any
earlier or archived work in this repository. The concrete product scope - target
domain, target users and value proposition - is not yet fixed and is documented
as an open decision in [the architecture overview](docs/architecture/overview.md).

The repository is at the initialization stage. It provides the repository
foundation, the binding engineering standards, the Agent Governance Standard and
the CI baseline. No product features exist yet.

## 3. Project objective

The product objective of PAEONIA will be defined during product conception and
recorded in [the architecture overview](docs/architecture/overview.md) and, where
significant, as an Architecture Decision Record. Until it is defined, it is an
open decision and MUST NOT be treated as fixed.

The objective of this repository in its current state is to provide one complete,
verifiable and long-term maintainable foundation that PAEONIA's product work can
build on.

## 4. Development Name

**EpycSolutions Group**

## 5. Project status

**Pre-Alpha / Initialization.**

The repository foundation is complete and standard-compliant. The product itself
is in the concept phase; no maturity stage (Alpha, Beta, Stable - see
[Release and Lifecycle](docs/operations/release-and-lifecycle.md)) has been
reached yet. No version numbers are assigned until the first real release.

## 6. Features

No product features are implemented yet, and the product feature set is an open
decision.

The repository foundation currently provides the following (non-product)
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

The intended (provisional) technology stack, chosen as the starting point for
PAEONIA, is:

| Area | Intended technology |
| --- | --- |
| Native/desktop client | Tauri |
| Frontend | React with TypeScript, Tailwind CSS |
| Backend | Node.js with Fastify |
| Package manager | pnpm |

> [!IMPORTANT]
> This stack is a provisional working assumption. Exact framework versions,
> additional libraries, the database and the hosting model are **not yet
> decided** and are listed as open decisions in
> [the architecture overview](docs/architecture/overview.md). No dependency is
> added to the repository until the corresponding decision is recorded.

The repository foundation itself is written in Markdown, YAML and basic shell
scripting and requires no application runtime.

## 8. Prerequisites

Prerequisites for the product will be finalized together with the stack and the
product scope.

Working with the repository foundation requires only:

- Git.
- A GitHub account with access to the repository.

No local application runtime is required until a stack is confirmed and
implemented.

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

`old/` holds earlier, archived iterations that predate PAEONIA. It is excluded
from the foundation (see [`.gitignore`](.gitignore)) and its future handling is
an open decision (see [the architecture overview](docs/architecture/overview.md)).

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
