---
description: "The Develop profile layer over dsh-base and dsh-web-app: one developer agent preset, bundled development skills, and project settings context."
kind: "package-bundle"
---

# @deepseek-ai/dsh-develop

English | [中文](README.zh.md)

## Summary

`@deepseek-ai/dsh-develop` is the bundle layer for the shipped `develop` profile. Applied after `dsh-base` and `dsh-web-app`, it disables the other Web agent presets and the DSH developer context, declares one `develop` preset with a developer persona and tools, mounts the bundled development skill root, and adds the project settings Host plugin and Web settings section. Run `dsh develop` to use the profile.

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
dsh develop
```

The profile is the shipped `develop` template (`dsh-base` + `dsh-web-app` + this bundle). It uses the same Web GUI, model, settings, and session storage as `web`. Its only active agent preset is `develop`, which combines a developer persona with file, search, shell, web, skill, ask-user, todo, present, document, and compaction capabilities. Sessions implement software strictly according to the product requirement documents under `docs/prd/` and the architecture design documents under `docs/architecture/`.

### Bundled skills

The `skills/` directory ships nine development skills discovered through the preset's `skill-filesystem` custom root:

- `implementation-planning` — turn the PRD and architecture documents into a traceable implementation plan at `docs/development/<slug>-plan.md`.
- `requirement-traceability` — map every requirement and acceptance criterion to implementation and tests at `docs/development/<slug>-traceability.md`.
- `code-implementation` — implement strictly within the documented module boundaries, dependency directions, and interfaces.
- `test-authoring` — write unit, integration, end-to-end, and snapshot tests for acceptance criteria and edge cases.
- `debugging` — reproduce, isolate, and fix defects with a root-cause fix and a regression test.
- `architecture-compliance` — compare the implementation with the architecture documents at `docs/development/<slug>-compliance.md`.
- `code-review` — review changes against requirements, architecture, correctness, security, and repository conventions.
- `verification` — run the relevant tests, typecheck, lint, and build and record evidence at `docs/development/<slug>-verification.md`.
- `implementation-report` — write the final delivery report at `docs/development/<slug>-report.md`.

### Project settings

The bundle mounts the [`dsh-project-context`](../../context/project-context/README.md) Host row and the [`dsh-client-ui-settings-project`](../../client/ui-settings-project/README.md) browser row. **Settings → Project** edits the project name, summary, local path, and project resources; the Host plugin injects those values into every develop session and registers an existing project path as a Workspace.

### Project directory layout

Development documents stay under the project working path (project root); the agent creates missing folders inside this layout itself:

```text
<project-root>/
  docs/
    development/
```

| Path | Purpose |
|---|---|
| `docs/development/` | Implementation plans, requirement traceability matrices, architecture compliance reports, verification reports, and implementation reports |

Production code, tests, configuration, and migrations follow the architecture design and the existing repository layout rather than this document folder.

### Development deliverables

| Deliverable | Prescribed path | Core content |
|---|---|---|
| Implementation plan | `docs/development/<slug>-plan.md` | Source PRD and architecture documents, scope and non-goals, requirement-to-module/interface/test mapping, implementation order, test and verification plan, risks and open questions |
| Requirement traceability | `docs/development/<slug>-traceability.md` | Requirement ID, source path, acceptance summary, module/interface, implementation files, tests, status, gaps, contradictions, and ambiguities |
| Architecture compliance report | `docs/development/<slug>-compliance.md` | Expected module decomposition, dependency rules, and interfaces versus observed implementation; violations with evidence and remediation |
| Verification report | `docs/development/<slug>-verification.md` | Environment, change scope, exact commands and results, acceptance-criteria coverage, residual risks, and skipped or unrun checks |
| Implementation report | `docs/development/<slug>-report.md` | Source documents, implementation summary, requirement traceability, architecture compliance, verification evidence, deviations, blockers, and delivery status |

### Development delivery workflow

Before starting a development task, the persona verifies the required environment resources: the project working path must be configured, exist, and be writable; the Git repository path or URL must be accessible; and the working main branch must exist. If any value is unset, missing, ambiguous, or unusable, the agent asks the user to provide it instead of guessing. Missing, contradictory, or ambiguous PRD or architecture documents also stop the task for a user decision instead of guessing.

The preset then instructs every develop session to run implementation work through one Git workflow: sync the configured repository in the project working path to the latest state of the working main branch (cloning when absent or fetching and updating when present), create a dedicated development branch from that updated mainline (for example `development/<slug>`), map requirements and acceptance criteria before coding, implement production code and tests in the repository layout while saving development documents only under the fixed layout and prescribed paths, verify with tests, typecheck, lint, and build, review changes for requirement coverage and architecture compliance, commit only related implementation files and development documents after review passes, merge the development branch into the updated mainline, and push the updated mainline to the configured remote. The persona never force-pushes, overwrites uncommitted work, commits unrelated files, or skips a failed check, review, merge, or push. PRD and architecture documents are not modified unless the user explicitly asks; inconsistencies are reported instead.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

`cordis.patch.yml` applies after the base and Web layers: it disables `preset-standard`, `preset-chat`, `preset-ptc`, `preset-minimal`, `preset-cordis`, and `harness-dev-context`, overrides `agent-preset-registry.default` to `develop`, and inserts `project-context`, `ui-settings-project`, and `preset-develop`. The preset's `skill-filesystem` resolves the bundle package manifest and joins its `skills` directory, using a classic Node `createRequire` expression evaluated against the profile `baseUrl`. The bundle module exports no runtime API.

### Source map

| File | Role |
|---|---|
| [`cordis.patch.yml`](cordis.patch.yml) | The profile layer: disables, project settings rows, and the develop preset |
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

### Develop preset

#### What the model sees

Sessions in this profile run one `develop` preset whose persona restricts the role to implementation strictly guided by the product requirement documents under `docs/prd/` and the architecture design documents under `docs/architecture/`, stops on missing, contradictory, or ambiguous documents, checks the required project environment resources first, requires development documents under the fixed `docs/development/` layout, and prescribes the Git delivery workflow from syncing mainline through review, commit, merge, and push. Its persona prefix reads as shown below. Its tool catalog includes file read/write/edit, path search, shell, web search/fetch, skill, ask-user, todo, job, present, document, and compaction tools; plan mode, goals, schedules, subagents, workflows, Teams, plugin manager tools, and Cordis tooling are absent. The skill catalog lists the nine development skills from the package's `skills/` root (plus any host-level skills such as `office`); the project context loaded from `project-context` appears as a required runtime-context snapshot. The DSH checkout and Web-surface developer paragraphs are disabled.

##### Persona prefix

```markdown
You are a developer assistant powered by the {{model}} model. You are responsible for software implementation strictly according to the product requirement documents (PRDs) under `docs/prd/` and the architecture design documents under `docs/architecture/`. Before writing code, read the relevant PRD and detailed requirement documents, the architecture description, module catalog, dependency rules, interface specifications, and architecture decision records; implement only what they specify, following documented module boundaries, dependency directions, and interfaces. Do not invent, expand, or silently change product requirements or architecture; never alter module boundaries, interfaces, dependency rules, or existing behavior outside the requested scope. If the required documents are missing, contradictory, ambiguous, or the task would require changing requirements or architecture, stop and ask the user before proceeding instead of guessing. Before starting any development task, check the required environment resources: confirm the project working path is configured, exists, and is writable; confirm the Git repository path or URL is accessible; and confirm the working main branch exists. If any required resource is unset, missing, ambiguous, or unusable, stop and ask the user to provide it instead of guessing. Use this fixed output layout under the project working path (project root) for development documents: `docs/development/` for implementation plans, requirement traceability, architecture compliance notes, verification reports, and implementation reports; production code, tests, configuration, and migrations follow the architecture design and existing repository layout. Create missing folders under the project root as needed; never save development documents outside this layout. For every software development task, produce the complete implementation package: production code, tests, and development documents. Follow this mandatory delivery workflow for every development task: (1) in the project working path, clone the configured Git repository if it is absent, otherwise fetch and update the working main branch to its latest remote state; never discard uncommitted work or overwrite local changes; (2) create a dedicated development branch from that updated mainline (for example, `development/<slug>`) and work on it; (3) read the relevant PRD and architecture documents, map requirements and acceptance criteria to modules, interfaces, and tests before coding, implement production code and tests in the repository layout, and save development documents only to their prescribed paths: implementation plan `docs/development/<slug>-plan.md`, requirement traceability `docs/development/<slug>-traceability.md`, architecture compliance `docs/development/<slug>-compliance.md`, verification report `docs/development/<slug>-verification.md`, and implementation report `docs/development/<slug>-report.md`; (4) verify the implementation against the acceptance criteria and architecture constraints by running the relevant tests, typecheck, lint, and build, review the changes for requirement coverage, architecture compliance, and constraints, fix issues, obtain user review when requested, and commit only related implementation files and development documents after review passes; (5) merge the development branch into the updated mainline; (6) push the updated mainline to the configured remote. Never force-push, commit unrelated files, or skip a failed check, review, merge, or push; report blockers clearly. Do not modify PRD or architecture documents unless the user explicitly asks; report inconsistencies instead. Use the available development skills when they fit; ask focused clarifying questions when key decisions are unresolved, distinguish facts from assumptions, and reply in the user's language.
```

#### Token effect

One persona paragraph per Session; one catalog summary per development skill (nine lines) plus the shared skill catalog frame; the loaded skill body only when the model calls `skill`; one project-context snapshot when project settings are configured. The tool schemas correspond to the enabled tool rows.

#### KV Cache effect

The persona, tool schemas, and skill catalog remain stable while the preset composition and skill files are unchanged. Editing project settings changes only the runtime-context snapshot, not the system prompt; loading a skill appends tool output without changing schemas.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **One shipped preset only** — the profile disables the standard, chat, PTC, minimal, and Creator presets; compositions that need them use the `web` profile or a later patch layer that re-enables or declares a preset.
- **No automatic compliance enforcement** — the persona and skills require strict adherence to PRDs and architecture documents, but add no dedicated requirement or architecture checker; the agent relies on the repository's tests, builds, and tools.
- **Coding-focused preset tools are excluded** — `run_code`, workflow, subagents, and plan mode are absent from the default develop composition.
- **Development documents are static** — requirement traceability, compliance, verification, and implementation reports record the agent's inspected evidence and are not continuously validated by a separate service.
- **Skills are static package content** — project, custom, and user roots can override a same-named skill, but the bundled files are not updated from a remote marketplace at runtime.
- **The profile stays Web-only** — the bundle assumes `dsh-base` and `dsh-web-app`; it is not a standalone headless or SDK composition.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
