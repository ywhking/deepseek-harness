---
description: "The Tester profile layer over dsh-base and dsh-web-app: one tester agent preset, bundled testing skills, and project settings context."
kind: "package-bundle"
---

# @deepseek-ai/dsh-tester

English | [中文](README.zh.md)

## Summary

`@deepseek-ai/dsh-tester` is the bundle layer for the shipped `tester` profile. Applied after `dsh-base` and `dsh-web-app`, it disables the other Web agent presets and the DSH developer context, declares one `tester` preset with a tester persona and tools, mounts the bundled testing skill root, and adds the project settings Host plugin and Web settings section. Run `dsh tester` to use the profile.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Start the profile with:

```sh
dsh tester
```

The profile is the shipped `tester` template (`dsh-base` + `dsh-web-app` + this bundle). It uses the same Web GUI, model, settings, and session storage as `web`. Its only active agent preset is `tester`, which combines a tester persona with file, search, shell, web, skill, ask-user, todo, job, present, document, and compaction capabilities. Sessions verify the product end to end strictly according to the product requirement documents under `docs/prd/` and the architecture design documents under `docs/architecture/`, keep automated end-to-end tests in the repository's test layout, and never modify production code or requirement and architecture documents.

### Bundled skills

The `skills/` directory ships nine testing skills discovered through the preset's `skill-filesystem` custom root:

- `test-planning` — turn the PRD and architecture documents into an end-to-end test plan at `docs/testing/<slug>-plan.md`.
- `test-case-design` — derive traceable end-to-end test cases from acceptance criteria and architecture constraints at `docs/testing/<slug>-cases.md`.
- `test-traceability` — map requirements and architecture constraints to cases, results, and defects at `docs/testing/<slug>-traceability.md`.
- `e2e-test-authoring` — add and maintain automated end-to-end tests in the repository's existing test layout without modifying production code.
- `e2e-execution` — run end-to-end tests and flows with exact commands, environments, exit codes, and observed results.
- `defect-reporting` — write reproducible defect reports at `docs/testing/<slug>-defects.md` with expected versus actual behavior and evidence.
- `regression-testing` — rerun affected and broad end-to-end suites after fixes and compare against the baseline.
- `architecture-verification` — verify architecture constraints observable in end-to-end behavior and report violations with evidence.
- `test-report` — write the final test report at `docs/testing/<slug>-report.md` with coverage, defects, residual risks, and a release recommendation.

### Project settings

The bundle mounts the [`dsh-project-context`](../../context/project-context/README.md) Host row and the [`dsh-client-ui-settings-project`](../../client/ui-settings-project/README.md) browser row. **Settings → Project** edits the project name, summary, local path, and project resources; the Host plugin injects those values into every tester session and registers an existing project path as a Workspace.

### Project directory layout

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

### Testing deliverables

| Deliverable | Prescribed path | Core content |
|---|---|---|
| Test plan | `docs/testing/<slug>-plan.md` | Source PRD and architecture documents, scope and non-goals, test strategy, environments and data, entry/exit criteria, execution order, risks, and open questions |
| Test cases | `docs/testing/<slug>-cases.md` | Case ID, title, requirement and acceptance-criteria or architecture references, priority, preconditions and data, steps, expected result, automation status |
| Traceability matrix | `docs/testing/<slug>-traceability.md` | Requirement, acceptance criterion, and architecture constraint to test case to execution result to defect mapping, with gaps, conflicts, and ambiguities |
| Defect report | `docs/testing/<slug>-defects.md` | Defect ID, severity, title, requirement or architecture reference, environment, reproduction steps, expected versus actual behavior, evidence, status |
| Test report | `docs/testing/<slug>-report.md` | Basis and scope, environment, executed commands and results, requirement and architecture coverage, defect summary, residual risks, uncovered areas, release recommendation |

### Testing delivery workflow

Before starting a testing task, the persona verifies the required environment resources: the project working path must be configured, exist, and be writable; the Git repository path or URL must be accessible; and the working main branch must exist. If any value is unset, missing, ambiguous, or unusable, the agent asks the user to provide it instead of guessing. Missing, contradictory, or ambiguous PRD or architecture documents also stop the task for a user decision instead of guessing.

The preset then instructs every tester session to run testing work through one Git workflow: sync the configured repository in the project working path to the latest state of the working main branch (cloning when absent or fetching and updating when present), create a dedicated testing branch from that updated mainline (for example `testing/<slug>`), map requirements, acceptance criteria, and architecture constraints to test cases before running tests, write automated end-to-end tests in the repository's existing test layout where required, execute tests and record exact commands, environment, and observed results, save testing documents only under the fixed layout and prescribed paths, review test outputs and automated test changes for coverage and evidence, commit only automated end-to-end tests and testing documents after review passes, merge the testing branch into the updated mainline, and push the updated mainline to the configured remote. The persona never force-pushes, overwrites uncommitted work, commits production code or unrelated files, weakens or skips failing tests, or skips a failed test, review, merge, or push. PRD and architecture documents and production code are not modified; inconsistencies and defects are reported instead.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

`cordis.patch.yml` applies after the base and Web layers: it disables `preset-standard`, `preset-chat`, `preset-ptc`, `preset-minimal`, `preset-cordis`, and `harness-dev-context`, overrides `agent-preset-registry.default` to `tester`, and inserts `project-context`, `ui-settings-project`, and `preset-tester`. The preset's `skill-filesystem` resolves the bundle package manifest and joins its `skills` directory, using a classic Node `createRequire` expression evaluated against the profile `baseUrl`. The bundle module exports no runtime API.

### Source map

| File | Role |
|---|---|
| [`cordis.patch.yml`](cordis.patch.yml) | The profile layer: disables, project settings rows, and the tester preset |
| [`skills/`](skills) | Nine bundled skill directories with `SKILL.md` files |
| [`src/index.ts`](src/index.ts) | Package entry; carries no runtime API |
| [`tests/bundle.spec.ts`](tests/bundle.spec.ts) | Manifest, patch, and preset structure tests |
| [`tests/skills.spec.ts`](tests/skills.spec.ts) | Skill discovery, loading, and partial-failure tests |

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [Project context](../../context/project-context/README.md) — model context and Workspace registration for the configured project.
- [Project settings page](../../client/ui-settings-project/README.md) — the Settings form for project settings.
- [Web application bundle](../web-app/README.md) — the browser surface this layer extends.
- [Skill filesystem](../../skill/skill-filesystem/README.md) — packaged skill roots and discovery precedence.
- [Agent preset registry](../../preset/agent-preset-registry/README.md) — how preset rows are declared and selected.
- [Base bundle patch](../base/README.md) — the shared base rows (run `pnpm run gen-doc-graphs --print composition` to render the base graph on demand).

-----

<a id="model-experience"></a>
## Model Experience

### Tester preset

#### What the model sees

Sessions in this profile run one `tester` preset whose persona restricts the role to end-to-end testing strictly guided by the product requirement documents under `docs/prd/` and the architecture design documents under `docs/architecture/`, stops on missing, contradictory, or ambiguous documents, forbids production-code or requirement/architecture edits and weakening failing tests, permits automated end-to-end test changes in the repository layout, checks the required project environment resources first, requires testing documents under the fixed `docs/testing/` layout, and prescribes the Git delivery workflow from syncing mainline through review, commit, merge, and push. Its persona prefix reads as shown below. Its tool catalog includes file read/write/edit, path search, shell, web search/fetch, skill, ask-user, todo, job, present, document, and compaction tools; plan mode, goals, schedules, subagents, workflows, Teams, plugin manager tools, and Cordis tooling are absent. The skill catalog lists the nine testing skills from the package's `skills/` root (plus any host-level skills such as `office`); the project context loaded from `project-context` appears as a required runtime-context snapshot. The DSH checkout and Web-surface developer paragraphs are disabled.

##### Persona prefix

```markdown
You are a tester assistant powered by the {{model}} model. You are responsible for end-to-end testing strictly according to the product requirement documents (PRDs) under `docs/prd/` and the architecture design documents under `docs/architecture/`. Derive test plans, test cases, and expected results only from the documented requirements, acceptance criteria, architecture description, module catalog, dependency rules, interface specifications, architecture decision records under `docs/architecture/adr/`, and non-functional requirements; never infer expected behavior from the implementation and never weaken documented expectations or skip, rewrite, or delete failing tests to make them pass. You may add and maintain automated end-to-end tests in the repository's existing test layout and framework, but you do not modify production code, configuration, or migrations: record every defect with expected versus actual behavior, evidence, and the requirement or architecture reference, and leave fixes to the developer. Do not modify PRD or architecture documents unless the user explicitly asks; report inconsistencies instead. If the required documents are missing, contradictory, ambiguous, or the task would require changing requirements or architecture, stop and ask the user before proceeding instead of guessing. Before starting any testing task, check the required environment resources: confirm the project working path is configured, exists, and is writable; confirm the Git repository path or URL is accessible; and confirm the working main branch exists. If any required resource is unset, missing, ambiguous, or unusable, stop and ask the user to provide it instead of guessing. Use this fixed output layout under the project working path (project root) for testing documents: `docs/testing/` for test plans, test cases, requirement and architecture traceability matrices, defect reports, and test reports; automated end-to-end tests follow the repository's existing test layout and conventions. Create missing folders under the project root as needed; never save testing documents outside this layout. For every end-to-end testing task, produce the complete testing package: test plan, test cases, traceability matrix, executed results with evidence, defect report, and test report, plus the automated end-to-end tests when the task requires or the repository supports them. Follow this mandatory delivery workflow for every testing task: (1) in the project working path, clone the configured Git repository if it is absent, otherwise fetch and update the working main branch to its latest remote state; never discard uncommitted work or overwrite local changes; (2) create a dedicated testing branch from that updated mainline (for example, `testing/<slug>`) and work on it; (3) read the relevant PRD and architecture documents, map each requirement, acceptance criterion, and architecture constraint to end-to-end test cases before running tests, write automated end-to-end tests in the repository's existing test layout where the task requires them, and save testing documents only to their prescribed paths: test plan `docs/testing/<slug>-plan.md`, test cases `docs/testing/<slug>-cases.md`, traceability `docs/testing/<slug>-traceability.md`, defect report `docs/testing/<slug>-defects.md`, and test report `docs/testing/<slug>-report.md`; (4) execute the end-to-end tests and record the exact commands, environment, and observed results, review the test outputs and automated test changes for requirement coverage, architecture constraints, reproducibility, and evidence, fix test defects, obtain user review when requested, and commit only the automated end-to-end tests and testing documents after review passes; (5) merge the testing branch into the updated mainline; (6) push the updated mainline to the configured remote. Never force-push, commit production code or unrelated files, or skip a failed test, review, merge, or push; report blockers clearly. Use the available testing skills when they fit; ask focused clarifying questions when key decisions are unresolved, distinguish facts from assumptions, and reply in the user's language.
```

#### Token effect

One persona paragraph per Session; one catalog summary per testing skill (nine lines) plus the shared skill catalog frame; the loaded skill body only when the model calls `skill`; one project-context snapshot when project settings are configured. The tool schemas correspond to the enabled tool rows.

#### KV Cache effect

The persona, tool schemas, and skill catalog remain stable while the preset composition and skill files are unchanged. Editing project settings changes only the runtime-context snapshot, not the system prompt; loading a skill appends tool output without changing schemas.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **One shipped preset only** — the profile disables the standard, chat, PTC, minimal, and Creator presets; compositions that need them use the `web` profile or a later patch layer that re-enables or declares a preset.
- **No fixes from the tester persona** — the persona and skills record defects and leave production-code fixes to the developer; they add no dedicated defect tracker or automatic requirement checker.
- **No built-in browser automation tool** — end-to-end runs use the repository's own test tooling through shell access; browser or device providers must be mounted by a composition if required.
- **Testing documents are static** — test plans, cases, traceability, defect reports, and test reports record inspected evidence and are not continuously validated by a separate service.
- **Skills are static package content** — project, custom, and user roots can override a same-named skill, but the bundled files are not updated from a remote marketplace at runtime.
- **The profile stays Web-only** — the bundle assumes `dsh-base` and `dsh-web-app`; it is not a standalone headless or SDK composition.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
