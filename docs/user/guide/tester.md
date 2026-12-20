# Use the Tester profile

English | [中文](tester.zh.md)

`dsh tester` starts the same Web GUI as `dsh web` with a single tester agent preset. The agent verifies the product end to end strictly according to the product requirement documents under `docs/prd/` and the architecture design documents under `docs/architecture/`; it may add and maintain automated end-to-end tests in the repository's existing test layout, but it does not modify production code, requirement documents, or architecture documents. It has file, search, shell, web search/fetch, skill, ask-user, todo, job, present, and document tools; coding-only presets and the default DSH developer context are disabled.

## Start the profile

```sh
dsh tester
```

Model and credential configuration use the same **Settings → Models** page as the Web profile. The profile keeps one project configuration shared by every session in that profile, like the product-manager and develop profiles; use another profile when you need a separate project configuration.

## Configure the project

Open **Settings → Project**:

- **Project name** appears in model context and is used as the Workspace title when a new Workspace is created for the project path.
- **Project summary** gives the assistant short product, user, and goal context.
- **Project path** is an absolute host directory. The **Choose directory** button opens the native directory picker when the deployment composes one; browse-only deployments hide that button, so enter the path manually. An existing directory is added to Workspaces so sessions can run there. Relative resource locations resolve from this path.
- **Project resources** hold a kind (code repository, product document, design, requirement tracker, analytics, user feedback, communication, research, or other), name, location, and optional note. Up to 50 resources are allowed; length and count limits are validated inline.
- **Save** applies the staged changes; **Discard** restores the Host values. Invalid paths or blank resource names/locations block saving with inline messages.

Project settings are stored in the active profile's settings document, so they apply to existing and future sessions without restarting. Changing or clearing the project path does not delete Workspaces.

## Environment check

Before starting a testing task, the preset checks the required environment resources and asks you to provide anything missing or unusable:

1. **Project working path** — must be configured, exist, and be writable. If it is missing or unusable, provide the path before the task starts.
2. **Git repository path and working main branch** — the repository URL or local path must be accessible and the working main branch must exist. Provide either when it is missing or unclear.
3. **Project-relative output folders** — once the project working path is confirmed, the agent may create missing folders inside the fixed testing layout itself.

## Source documents

The agent reads the project's requirement and architecture documents before planning or executing tests. Missing, contradictory, or ambiguous documents, or verification that would require changing requirements or architecture, stop the task for your decision instead of proceeding by assumption.

- Product requirements: the main PRD and detailed requirement documents under `docs/prd/`, plus the feature list and business/user flows when present.
- Architecture design: the architecture description, module catalog, dependency analysis, and interface specification under `docs/architecture/`, plus architecture decision records under `docs/architecture/adr/`.

Expected results come only from these documents and their acceptance criteria and non-functional requirements, never from the current implementation. The tester persona records defects for the developer instead of changing production code, and never weakens, skips, or rewrites a failing test to make it pass. It does not modify `docs/prd/` or `docs/architecture/` unless you explicitly ask; inconsistencies are reported instead.

## Testing directory layout

Testing documents stay under the project working path (project root); the agent creates missing folders inside this layout itself:

```text
<project-root>/
  docs/
    testing/
```

| Path | Purpose |
|---|---|
| `docs/testing/` | Test plans, test cases, requirement and architecture traceability matrices, defect reports, and test reports |

Automated end-to-end tests follow the repository's existing test layout and conventions defined by the architecture design.

## Testing deliverables

| Deliverable | Prescribed path | Core content |
|---|---|---|
| Test plan | `docs/testing/<slug>-plan.md` | Source PRD and architecture documents, scope and non-goals, test strategy, environments and data, entry and exit criteria, execution order, risks, and open questions |
| Test cases | `docs/testing/<slug>-cases.md` | Case ID, title, requirement and acceptance-criteria or architecture references, priority, preconditions and data, steps, expected result, automation status |
| Traceability matrix | `docs/testing/<slug>-traceability.md` | Requirement, acceptance criterion, and architecture constraint to test case to execution result to defect mapping, with gaps, conflicts, and ambiguities |
| Defect report | `docs/testing/<slug>-defects.md` | Defect ID, severity, title, requirement or architecture reference, environment, reproduction steps, expected versus actual behavior, evidence, status |
| Test report | `docs/testing/<slug>-report.md` | Basis and scope, environment, executed commands and results, requirement and architecture coverage, defect summary, residual risks, uncovered areas, release recommendation |

## Testing delivery workflow

For testing work, the Tester preset follows one Git workflow:

1. In the project working path, clone the configured Git repository when it is absent, or fetch and update the working main branch to its latest remote state when it is present. It never discards uncommitted work or overwrites local changes.
2. Create a dedicated testing branch from the updated mainline, for example `testing/<slug>`, and work on that branch.
3. Read the relevant PRD and architecture documents, map requirements, acceptance criteria, and architecture constraints to end-to-end test cases before running tests, write automated end-to-end tests in the repository's existing test layout where the task requires them, and save testing documents only to the prescribed paths.
4. Execute the end-to-end tests and record the exact commands, environment, and observed results; review test outputs and automated test changes for requirement coverage, architecture constraints, reproducibility, and evidence; fix test defects and wait for user review when requested, then commit only automated end-to-end tests and testing documents after review passes.
5. Merge the testing branch into the updated mainline.
6. Push the updated mainline to the configured remote. The workflow never force-pushes, commits production code or unrelated files, or skips a failed test, review, merge, or push; it reports blockers clearly.

## Use the bundled skills

The Tester preset ships nine skills: `test-planning`, `test-case-design`, `test-traceability`, `e2e-test-authoring`, `e2e-execution`, `defect-reporting`, `regression-testing`, `architecture-verification`, and `test-report`. The agent loads one with the `skill` tool when a task matches its description, or you can invoke it directly with a slash command such as `/test-planning` or `/test-report`.

Typical outputs are saved under the project root:

- Test plan: `docs/testing/<slug>-plan.md`
- Test cases: `docs/testing/<slug>-cases.md`
- Traceability matrix: `docs/testing/<slug>-traceability.md`
- Defect report: `docs/testing/<slug>-defects.md`
- Test report: `docs/testing/<slug>-report.md`
- Automated end-to-end tests: in the repository's existing test layout defined by the architecture design and project conventions

The agent calls `present` for final documents; the delivery card and inline file mention open them in the right Sidebar document preview.

## Continue

- [Configure models](./providers.md)
- [Use the Web UI](./index.md)
- [Skill filesystem reference](../../../packages/skill/skill-filesystem/README.md)
- [Tester bundle reference](../../../packages/bundle/tester/README.md)
