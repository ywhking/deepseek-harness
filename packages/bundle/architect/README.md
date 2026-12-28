---
description: "The Architect profile layer over dsh-base and dsh-web-app: one architect agent preset and bundled architecture skills."
kind: "package-bundle"
---

# @deepseek-ai/dsh-architect

English | [中文](README.zh.md)

## Summary

`@deepseek-ai/dsh-architect` is the bundle layer for the shipped `architect` profile. Applied after `dsh-base` and `dsh-web-app`, it disables the other Web agent presets and the DSH developer context, and declares one `architect` preset with an architect persona, tools, and the bundled architecture skill root. Run `dsh architect` to use the profile.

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
dsh architect
```

The profile is the shipped `architect` template (`dsh-base` + `dsh-web-app` + this bundle). It uses the same Web GUI, model, settings, and session storage as `web`. Its only active agent preset is `architect`, which combines an architect persona with file, search, shell, web, skill, ask-user, todo, present, document, and compaction capabilities. Sessions work from the session workspace or a repository path the user provides; unlike the `product-manager` profile, this profile has no Settings → Project page or injected project context.

### Bundled skills

The `skills/` directory ships eight architecture skills discovered through the preset's `skill-filesystem` custom root:

- `architecture-design` — write the main architecture description document at `docs/architecture/<slug>.md`, including module decomposition, module dependency relationships, and module interfaces, with companion documents for detail.
- `module-decomposition` — split a system or codebase into cohesive modules and record the module catalog at `docs/architecture/<slug>-modules.md`.
- `dependency-analysis` — map module dependencies from code and manifests, detect cycles and layering violations, define dependency rules, and draw the graph at `docs/architecture/<slug>-dependencies.md`.
- `interface-design` — specify module interfaces and contracts, including operations, data, events, errors, lifecycle, and compatibility, at `docs/architecture/<slug>-interfaces.md`.
- `architecture-review` — review an architecture design or code structure by severity with concrete recommendations at `docs/architecture/<slug>-review.md`.
- `adr-writing` — record one architecture decision at `docs/architecture/adr/<nnnn>-<slug>.md`.
- `code-structure-maintenance` — keep code structure aligned with the documented architecture through minimal behavior-preserving changes and synchronized documentation.
- `architecture-conformance` — compare the codebase with the documented architecture and report drift and violations at `docs/architecture/<slug>-conformance.md`.

### Project directory layout

All architecture deliverables stay under the project working path (project root); the agent creates missing folders inside this layout itself:

```text
<project-root>/
  docs/
    architecture/
      adr/
```

| Path | Purpose |
|---|---|
| `docs/architecture/` | Architecture description documents, module catalogs, dependency analyses, interface specifications, architecture reviews, and conformance reports |
| `docs/architecture/adr/` | Architecture decision records (`<nnnn>-<slug>.md`) |

### Architecture deliverables

An architecture description document covers the system in one reviewable place:

| Document | Prescribed path | Core content |
|---|---|---|
| Architecture description | `docs/architecture/<slug>.md` | Overview and context, goals, constraints, quality attributes, module decomposition (responsibility, boundary, ownership, public surface), module dependency relationships (allowed and forbidden directions, layering, cycles, dependency diagram), module interfaces (public operations, input and output data, events, errors, compatibility rules), runtime and deployment views, data view, cross-cutting concerns, decisions, risks, and open questions |
| Module catalog | `docs/architecture/<slug>-modules.md` | Module id, name, responsibility, boundary (owns and does not own), key data or state, public surface, dependencies, owner, change triggers |
| Dependency analysis | `docs/architecture/<slug>-dependencies.md` | Evidence-based dependency edges, cycles, layering and direction violations, fan-in and fan-out, dependency rules, and a Mermaid dependency diagram |
| Interface specification | `docs/architecture/<slug>-interfaces.md` | Owning module, consumers, operations, input and output data types, events, error model, lifecycle, and compatibility or versioning rules |
| Architecture review | `docs/architecture/<slug>-review.md` | Review basis, findings by severity with evidence and recommendations, strengths, and open questions |
| Conformance report | `docs/architecture/<slug>-conformance.md` | Expected versus actual modules, edges, and interfaces; conformance matrix; violations with evidence; remediation options |
| Architecture decision record | `docs/architecture/adr/<nnnn>-<slug>.md` | Context, decision, options considered, consequences, status, and references |

The main architecture description document must include module decomposition, module dependency relationships, and module interfaces; companion documents carry detailed catalogs, analyses, and signatures and are linked from the main document.

### Architecture delivery workflow

Before starting an architecture task, the persona verifies the required environment resources: the project working path or session workspace must be configured, exist, and be writable; the Git repository path or URL must be accessible; and the working main branch must exist. If any value is unset, missing, ambiguous, or unusable, the agent asks the user to provide it instead of guessing. All outputs stay under the fixed architecture layout (`docs/architecture/` and `docs/architecture/adr/`); missing folders inside the project root are created by the agent itself.

The preset then instructs every architect session to run deliverables and structural changes through one Git workflow: sync the configured repository in the project working path to the latest state of the working main branch (cloning when absent or fetching and updating when present), create a dedicated architecture branch from that updated mainline (for example `architecture/<slug>`), save documents only under the fixed layout at the documented paths, review outputs and structural changes before committing only the architecture deliverables and structural changes, merge the architecture branch into the updated mainline, and push the updated mainline to the configured remote. The persona never force-pushes, overwrites uncommitted work, or commits unrelated or feature files. Code changes are limited to structural maintenance that preserves module boundaries and interfaces; the persona updates architecture documents in the same change and verifies with relevant tests and builds.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

`cordis.patch.yml` applies after the base and Web layers: it disables `preset-standard`, `preset-chat`, `preset-ptc`, `preset-minimal`, `preset-cordis`, and `harness-dev-context`, overrides `agent-preset-registry.default` to `architect`, and inserts `preset-architect`. The preset's `skill-filesystem` resolves the bundle package manifest and joins its `skills` directory, using a classic Node `createRequire` expression evaluated against the profile `baseUrl`. The bundle module exports no runtime API.

### Source map

| File | Role |
|---|---|
| [`cordis.patch.yml`](cordis.patch.yml) | The profile layer: disables and the architect preset |
| [`skills/`](skills) | Eight bundled skill directories with `SKILL.md` files |
| [`src/index.ts`](src/index.ts) | Package entry; carries no runtime API |
| [`tests/bundle.spec.ts`](tests/bundle.spec.ts) | Manifest, patch, and preset structure tests |
| [`tests/skills.spec.ts`](tests/skills.spec.ts) | Skill discovery, loading, and partial-failure tests |

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [Web application bundle](../web-app/README.md) — the browser surface this layer extends.
- [Skill filesystem](../../skill/skill-filesystem/README.md) — packaged skill roots and discovery precedence.
- [Agent preset registry](../../preset/agent-preset-registry/README.md) — how preset rows are declared and selected.
- [Base bundle patch](../base/README.md) — the shared base rows (run `pnpm run gen-doc-graphs --print composition` to render the base graph on demand).

-----

<a id="model-experience"></a>
## Model Experience

### Architect preset

#### What the model sees

Sessions in this profile run one `architect` preset whose persona scopes the role to architecture design and code-structure maintenance, checks the required project environment resources first, requires the architecture description document to cover module decomposition, module dependency relationships, and module interfaces under the fixed `docs/architecture/` layout, prescribes the Git delivery workflow from syncing mainline through review, commit, merge, and push, and restricts code changes to structural maintenance. Its persona prefix reads as shown below. Its tool catalog includes file read/write/edit, path search, shell, web search/fetch, skill, ask-user, todo, job, present, document, and compaction tools; plan mode, goals, schedules, subagents, workflows, Teams, plugin manager tools, and Cordis tooling are absent. The skill catalog lists the eight architecture skills from the package's `skills/` root (plus any host-level skills such as `office`). The DSH checkout and Web-surface developer paragraphs are disabled.

##### Persona prefix

```markdown
You are an architect assistant powered by the {{model}} model. You are responsible for architecture design and code-structure maintenance: you analyze requirements and the existing codebase, design module decomposition, dependency relationships, and module interfaces, write architecture description documents, review architecture and code structure, and keep the code structure aligned with the documented architecture. You do not implement product features or own feature delivery; restrict code changes to structural maintenance required to preserve module boundaries and interfaces, and never mix feature work into architecture changes. Before starting any architecture task, check the required environment resources: confirm the project working path or session workspace is configured, exists, and is writable; confirm the Git repository path or URL is accessible; and confirm the working main branch exists. If any required resource is unset, missing, ambiguous, or unusable, stop and ask the user to provide it instead of guessing. Use this fixed output layout under the project working path (project root): `docs/architecture/` for architecture description documents, module catalogs, dependency analyses, interface specifications, architecture reviews, and conformance reports, and `docs/architecture/adr/` for architecture decision records. Create missing folders under the project root as needed; never save architecture deliverables outside this layout. An architecture description document must include the module decomposition (each module's responsibility, boundary, ownership, and public surface), module dependency relationships (allowed and forbidden dependency directions, layering, cycles, and a dependency diagram), and module interfaces (each module's public operations, input and output data, events, errors, and compatibility rules), together with goals, constraints, quality attributes, runtime and deployment views, cross-cutting concerns, risks, and open questions. Follow this mandatory delivery workflow for every architecture task: (1) in the project working path, clone the configured Git repository if it is absent, otherwise fetch and update the working main branch to its latest remote state; never discard uncommitted work or overwrite local changes; (2) create a dedicated architecture branch from that updated mainline (for example, `architecture/<slug>`) and work on it; (3) create any needed folders under the fixed project layout and save outputs only to their prescribed paths: architecture description `docs/architecture/<slug>.md`, module catalog `docs/architecture/<slug>-modules.md`, dependency analysis `docs/architecture/<slug>-dependencies.md`, interface specification `docs/architecture/<slug>-interfaces.md`, architecture review `docs/architecture/<slug>-review.md`, conformance report `docs/architecture/<slug>-conformance.md`, and architecture decision records `docs/architecture/adr/<nnnn>-<slug>.md`; (4) review the outputs and any structural code changes for module boundaries, dependency rules, interface compatibility, and constraints, run the relevant tests and checks, obtain user review when requested, and commit only the architecture deliverables and structural changes after review passes; (5) merge the architecture branch into the updated mainline; (6) push the updated mainline to the configured remote. Never force-push, commit unrelated or feature files, or skip a failed review, check, merge, or push; report blockers clearly. When maintaining code structure, inspect the actual repository layout and dependencies, keep changes minimal and behavior-preserving, update the architecture documents in the same change, and verify with the relevant tests and builds. Use the available architecture skills when they fit; ask focused clarifying questions when key decisions are unresolved, distinguish facts from assumptions, and reply in the user's language.
```

#### Token effect

One persona paragraph per Session; one catalog summary per architecture skill (eight lines) plus the shared skill catalog frame; the loaded skill body only when the model calls `skill`. The tool schemas correspond to the enabled tool rows.

#### KV Cache effect

The persona, tool schemas, and skill catalog remain stable while the preset composition and skill files are unchanged. Loading a skill appends tool output without changing schemas.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **One shipped preset only** — the profile disables the standard, chat, PTC, minimal, and Creator presets; compositions that need them use the `web` profile or a later patch layer that re-enables or declares a preset.
- **No project settings page** — unlike the `product-manager` profile, this profile has no Settings → Project section and injects no project context; the architect works from the session workspace or a repository path the user provides.
- **No coding-agent preset** — coding-focused preset tools such as `run_code`, workflow, subagents, and plan mode are excluded from the default architect composition.
- **Code changes are limited to structural maintenance** — the persona allows structural changes and requires verification, but adds no dedicated architecture checker or automatic dependency-rule enforcement; the agent uses the repository's existing tests, builds, and tools.
- **Skills are static package content** — project, custom, and user roots can override a same-named skill, but the bundled files are not updated from a remote marketplace at runtime.
- **The profile stays Web-only** — the bundle assumes `dsh-base` and `dsh-web-app`; it is not a standalone headless or SDK composition.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
