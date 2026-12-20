# Use the Develop profile

English | [中文](develop.zh.md)

`dsh develop` starts the same Web GUI as `dsh web` with a single developer agent preset. The agent implements software strictly according to the product requirement documents under `docs/prd/` and the architecture design documents under `docs/architecture/`; it does not invent or silently change requirements, module boundaries, or interfaces. It has file, search, shell, web search/fetch, skill, ask-user, todo, job, present, and document tools; coding-only presets and the default DSH developer context are disabled.

## Start the profile

```sh
dsh develop
```

Model and credential configuration use the same **Settings → Models** page as the Web profile. The profile keeps one project configuration shared by every session in that profile, like the product-manager profile; use another profile when you need a separate project configuration.

## Configure the project

Open **Settings → Project**:

- **Project name** appears in model context and is used as the Workspace title when a new Workspace is created for the project path.
- **Project summary** gives the assistant short product, user, and goal context.
- **Project path** is an absolute host directory. The **Choose directory** button opens the native directory picker when the deployment composes one; browse-only deployments hide that button, so enter the path manually. An existing directory is added to Workspaces so sessions can run there. Relative resource locations resolve from this path.
- **Project resources** hold a kind (code repository, product document, design, requirement tracker, analytics, user feedback, communication, research, or other), name, location, and optional note. Up to 50 resources are allowed; length and count limits are validated inline.
- **Save** applies the staged changes; **Discard** restores the Host values. Invalid paths or blank resource names/locations block saving with inline messages.

Project settings are stored in the active profile's settings document, so they apply to existing and future sessions without restarting. Changing or clearing the project path does not delete Workspaces.

## Environment check

Before starting a development task, the preset checks the required environment resources and asks you to provide anything missing or unusable:

1. **Project working path** — must be configured, exist, and be writable. If it is missing or unusable, provide the path before the task starts.
2. **Git repository path and working main branch** — the repository URL or local path must be accessible and the working main branch must exist. Provide either when it is missing or unclear.
3. **Project-relative output folders** — once the project working path is confirmed, the agent may create missing folders inside the fixed development layout itself.

## Source documents

The agent reads the project's requirement and architecture documents before writing code. Missing, contradictory, or ambiguous documents, or work that would require changing requirements or architecture, stop the task for your decision instead of proceeding by assumption.

- Product requirements: the main PRD and detailed requirement documents under `docs/prd/`, plus the feature list and business/user flows when present.
- Architecture design: the architecture description, module catalog, dependency analysis, and interface specification under `docs/architecture/`, plus architecture decision records under `docs/architecture/adr/`.

The developer persona implements production code, tests, configuration, and migrations in the repository's existing layout. It does not modify `docs/prd/` or `docs/architecture/` unless you explicitly ask; inconsistencies are reported instead.

## Development directory layout

Development documents stay under the project working path (project root); the agent creates missing folders inside this layout itself:

```text
<project-root>/
  docs/
    development/
```

| Path | Purpose |
|---|---|
| `docs/development/` | Implementation plans, requirement traceability matrices, architecture compliance reports, verification reports, and implementation reports |

## Development deliverables

| Deliverable | Prescribed path | Core content |
|---|---|---|
| Implementation plan | `docs/development/<slug>-plan.md` | Source PRD and architecture documents, scope and non-goals, requirement-to-module/interface/test mapping, implementation order, test and verification plan, risks and open questions |
| Requirement traceability | `docs/development/<slug>-traceability.md` | Requirement ID, source path, acceptance summary, module/interface, implementation files, tests, status, gaps, contradictions, and ambiguities |
| Architecture compliance report | `docs/development/<slug>-compliance.md` | Expected module decomposition, dependency rules, and interfaces versus observed implementation; violations with evidence and remediation |
| Verification report | `docs/development/<slug>-verification.md` | Environment, change scope, exact commands and results, acceptance-criteria coverage, residual risks, and skipped or unrun checks |
| Implementation report | `docs/development/<slug>-report.md` | Source documents, implementation summary, requirement traceability, architecture compliance, verification evidence, deviations, blockers, and delivery status |

## Development delivery workflow

For implementation work, the Develop preset follows one Git workflow:

1. In the project working path, clone the configured Git repository when it is absent, or fetch and update the working main branch to its latest remote state when it is present. It never discards uncommitted work or overwrites local changes.
2. Create a dedicated development branch from the updated mainline, for example `development/<slug>`, and work on that branch.
3. Read the relevant PRD and architecture documents, map requirements and acceptance criteria to modules, interfaces, and tests before coding, implement production code and tests in the repository layout, and create any needed folders under the fixed development layout while saving development documents only to the prescribed paths.
4. Verify the implementation against the acceptance criteria and architecture constraints by running the relevant tests, typecheck, lint, and build; review changes for requirement coverage, architecture compliance, and constraints; fix issues and wait for user review when requested, then commit only related implementation files and development documents after review passes.
5. Merge the development branch into the updated mainline.
6. Push the updated mainline to the configured remote. The workflow never force-pushes, commits unrelated files, or skips a failed check, review, merge, or push; it reports blockers clearly.

## Use the bundled skills

The Develop preset ships nine skills: `implementation-planning`, `requirement-traceability`, `code-implementation`, `test-authoring`, `debugging`, `architecture-compliance`, `code-review`, `verification`, and `implementation-report`. The agent loads one with the `skill` tool when a task matches its description, or you can invoke it directly with a slash command such as `/implementation-planning` or `/verification`.

Typical outputs are saved under the project root:

- Implementation plan: `docs/development/<slug>-plan.md`
- Requirement traceability: `docs/development/<slug>-traceability.md`
- Architecture compliance report: `docs/development/<slug>-compliance.md`
- Verification report: `docs/development/<slug>-verification.md`
- Implementation report: `docs/development/<slug>-report.md`
- Production code and tests: in the repository layout defined by the architecture design and project conventions

The agent calls `present` for final documents; the delivery card and inline file mention open them in the right Sidebar document preview.

## Continue

- [Configure models](./providers.md)
- [Use the Web UI](./index.md)
- [Skill filesystem reference](../../../packages/skill/skill-filesystem/README.md)
- [Develop bundle reference](../../../packages/bundle/develop/README.md)
