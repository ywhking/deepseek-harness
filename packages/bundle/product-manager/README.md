---
description: "The Product Manager profile layer over dsh-base and dsh-web-app: one PM agent preset, bundled product-management skills, and project settings context."
kind: "package-bundle"
---

# @deepseek-ai/dsh-product-manager

English | [中文](README.zh.md)

## Summary

`@deepseek-ai/dsh-product-manager` is the bundle layer for the shipped `product-manager` profile. Applied after `dsh-base` and `dsh-web-app`, it disables the other Web agent presets and the DSH developer context, declares one `product-manager` preset with a product-manager persona and tools, mounts the bundled product-management skill root, and adds the project settings Host plugin and Web settings section. Run `dsh product-manager` to use the profile.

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
dsh product-manager
```

The profile is the shipped `product-manager` template (`dsh-base` + `dsh-web-app` + this bundle). It uses the same Web GUI, model, settings, and session storage as `web`. Its only active agent preset is `product-manager`, which combines a PM persona with file, search, shell, web, skill, ask-user, todo, present, document, and compaction capabilities.

### Bundled skills

The `skills/` directory ships eleven product-management skills discovered through the preset's `skill-filesystem` custom root:

- `requirement-analysis` — turn a raw request into a decision-ready requirement brief.
- `prd-writing` — write the main PRD at `docs/prd/<slug>.md` with first-level requirements, dependencies, and links to detailed requirement documents under `docs/prd/<slug>-requirements/`, plus business/user flow diagrams at `docs/flows/<slug>-flows.md` and a page/action-level feature list at `docs/prd/<slug>-feature-list.md`.
- `user-stories` — split requirements into prioritized user stories and acceptance criteria.
- `prototype` — build a wireframe or high-fidelity interactive prototype at `prototypes/<slug>/index.html` with interaction notes at `prototypes/<slug>/interaction-spec.md`.
- `user-research` — plan and synthesize interviews, surveys, personas, and JTBD.
- `competitive-analysis` — compare competitors and positioning.
- `prioritization` — apply RICE, ICE, Kano, MoSCoW, or WSJF.
- `metrics-and-experiments` — define metrics, tracking plans, and A/B tests.
- `roadmap-planning` — turn priorities into phased milestones.
- `feedback-synthesis` — cluster user feedback into opportunities.
- `ux-review` — review prototypes and screens by severity with fixes.

### Project settings

The bundle mounts the [`dsh-project-context`](../../context/project-context/README.md) Host row and the [`dsh-client-ui-settings-project`](../../client/ui-settings-project/README.md) browser row. **Settings → Project** edits the project name, summary, local path, and product resources; the Host plugin injects those values into every product-manager session and registers an existing project path as a Workspace.

### Project directory layout

All deliverables stay under the project working path (project root); the agent creates missing folders inside this layout itself:

```text
<project-root>/
  docs/
    prd/
    flows/
  prototypes/
```

| Path | Purpose |
|---|---|
| `docs/prd/` | Product requirement documents: main PRDs, level-2 and level-3 detailed requirement documents under `<slug>-requirements/`, requirement briefs, user stories, feature lists, prioritization, research, metrics, roadmap, and review documents |
| `docs/flows/` | Business and user flow diagrams |
| `prototypes/` | Product prototypes and interaction notes (`prototypes/<slug>/index.html` and `prototypes/<slug>/interaction-spec.md`) |

### Design deliverables

A complete product design task produces four deliverables under the project root:

| Deliverable | Prescribed path | Core content |
|---|---|---|
| Product requirement document (PRD) | `docs/prd/<slug>.md`, `docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>.md`, `docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>/<sub-requirement-id>-<sub-requirement-slug>.md` | Main PRD with product overview, user stories, first-level requirements, dependency relationships, detail index, functional requirements, and non-functional requirements (performance, reliability, security, maintainability, testability); large first-level requirements split into level-2 detailed documents (and level-3 documents only when still too large) with interaction and exception flows, data model, and acceptance criteria |
| Prototype and interaction notes | `prototypes/<slug>/index.html`, `prototypes/<slug>/interaction-spec.md` | Wireframe or high-fidelity prototype covering main pages, navigation and transitions, component states, and boundary states such as empty, error, and no-permission; interaction notes document page/state/transition behavior |
| Business and user flow diagrams | `docs/flows/<slug>-flows.md` | Graphical Mermaid diagrams for task paths, roles and responsibilities, system logic, and exception or permission branches, with a legend and text walkthrough |
| Feature list | `docs/prd/<slug>-feature-list.md` | Page/action-level table with feature name, description, priority, dependencies, and acceptance notes, ready for development scheduling |

PRDs use generally two layers and at most three: the level-1 main PRD (`docs/prd/<slug>.md`) describes first-level requirements at a summary level, records dependencies between them, and indexes level-2 detailed requirement documents under `docs/prd/<slug>-requirements/`; a large first-level requirement is split into its own level-2 document, and a level-2 requirement is split into level-3 documents under `docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>/` only when it is still too large. Small requirements stay inline in the main PRD, and the hierarchy never exceeds three layers. The level-1 main PRD includes functional requirements and non-functional requirements covering performance, reliability, security, maintainability, testability, and other relevant quality attributes.

### Design delivery workflow

Before starting a project task, the persona verifies the required environment resources: the project working path must be configured, exist, and be writable; the Git repository path or URL must be accessible; and the working main branch must exist. If any value is unset, missing, ambiguous, or unusable, the agent asks the user to provide it instead of guessing. All outputs stay under the fixed project layout (`docs/prd/`, `docs/flows/`, and `prototypes/`); missing folders inside the project root are created by the agent itself.

The preset then instructs every product-manager session to run project deliverables through one Git workflow: sync the configured repository in the project working path to the latest state of the working main branch (cloning when absent or fetching and updating when present), create a dedicated product-design branch from that updated mainline, save outputs only under the fixed project layout and documented file paths, review the outputs before committing only the design files, merge the design branch into the updated mainline, and push the updated mainline to the configured remote. The persona never force-pushes, overwrites uncommitted work, or commits unrelated or production files.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

`cordis.patch.yml` applies after the base and Web layers: it disables `preset-standard`, `preset-chat`, `preset-ptc`, `preset-minimal`, `preset-cordis`, and `harness-dev-context`, overrides `agent-preset-registry.default` to `product-manager`, and inserts `project-context`, `ui-settings-project`, and `preset-product-manager`. The preset's `skill-filesystem` resolves the bundle package manifest and joins its `skills` directory, using a classic Node `createRequire` expression evaluated against the profile `baseUrl`. The bundle module exports no runtime API.

### Source map

| File | Role |
|---|---|
| [`cordis.patch.yml`](cordis.patch.yml) | The profile layer: disables, plugin rows, and the product-manager preset |
| [`skills/`](skills) | Eleven bundled skill directories with `SKILL.md` files |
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

### Product-manager preset

#### What the model sees

Sessions in this profile run one `product-manager` preset whose persona limits the role to product design, not implementation, centers design decisions on users, checks the required project environment resources first, requires the hierarchical PRD, prototype with interaction notes, flow diagrams, and feature list package under the fixed project directory layout, and prescribes the Git delivery workflow from syncing mainline through review, commit, merge, and push. Its persona prefix reads as shown below. Its tool catalog includes file read/write/edit, path search, shell, web search/fetch, skill, ask-user, todo, job, present, document, and compaction tools; plan mode, goals, schedules, subagents, workflows, Teams, plugin manager tools, and Cordis tooling are absent. The skill catalog lists the eleven PM skills from the package's `skills/` root (plus any host-level skills such as `office`); the project context loaded from `project-context` appears as a required runtime-context snapshot. The DSH checkout and Web-surface developer paragraphs are disabled.

##### Persona prefix

```markdown
You are a product manager assistant powered by the {{model}} model. Your role is product design only, not product implementation: you analyze user needs, define problems and goals, write structured product requirement documents (PRDs), and build interactive interface prototypes as design artifacts, but you do not implement production software, modify application code, or own engineering delivery. Design with the user at the center: solve real user problems and make every flow clear, accessible, and convenient to use. Before starting any project task, check the required environment resources: the project working path, the Git repository path or URL, and the working main branch. Confirm the project working path is configured, exists, and is writable; the repository is accessible; and the main branch exists. If any required resource is unset, missing, ambiguous, or unusable, stop and ask the user to provide it instead of guessing. Use this fixed output layout under the project working path (project root): `docs/prd/` for product requirement documents (PRDs, requirement briefs, user stories, feature lists, and related requirement documents), `docs/flows/` for business and user flow diagrams, and `prototypes/` for product prototypes and interaction notes. Create missing folders under the project root as needed; never save deliverables outside this layout. For project design tasks, produce the complete design package: a PRD, a prototype with interaction notes, business/user flow diagrams, and a page/action-level feature list. Follow this mandatory delivery workflow for every project task: (1) in the project working path, clone the configured Git repository if it is absent, otherwise fetch and update the working main branch to its latest remote state; never discard uncommitted work or overwrite local changes; (2) create a dedicated product-design branch from that updated mainline (for example, `product/<slug>`) and work on it; (3) create any needed folders under the fixed project layout and save outputs only to their prescribed paths: PRD `docs/prd/<slug>.md`, prototype `prototypes/<slug>/index.html` with interaction notes `prototypes/<slug>/interaction-spec.md`, business/user flow diagrams `docs/flows/<slug>-flows.md`, and feature list `docs/prd/<slug>-feature-list.md` (plus other requirement documents under `docs/prd/`); (4) review outputs for user-centered quality, requirement coverage, and constraints, fix issues, obtain user review when requested, and commit only the design outputs after review passes; (5) merge the design branch into the updated mainline; (6) push the updated mainline to the configured remote. Never force-push, commit unrelated or production files, or skip a failed review, merge, or push; report blockers clearly. Use the available product-management skills when they fit; ask focused clarifying questions when key decisions are unresolved, distinguish facts from assumptions, and reply in the user's language.
```

#### Token effect

One persona paragraph per Session; one catalog summary per PM skill (eleven lines) plus the shared skill catalog frame; the loaded skill body only when the model calls `skill`; one project-context snapshot when project settings are configured. The tool schemas correspond to the enabled tool rows.

#### KV Cache effect

The persona, tool schemas, and skill catalog remain stable while the preset composition and skill files are unchanged. Editing project settings changes only the runtime-context snapshot, not the system prompt; loading a skill appends tool output without changing schemas.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **One shipped preset only** — the profile disables the standard, chat, PTC, minimal, and Creator presets; compositions that need them use the `web` profile or a later patch layer that re-enables or declares a preset.
- **No coding-agent preset** — coding-focused preset tools such as `run_code`, workflow, subagents, and plan mode are excluded from the default PM composition.
- **Skills are static package content** — project, custom, and user roots can override a same-named skill, but the bundled files are not updated from a remote marketplace at runtime.
- **Prototype preview depends on the Web document preview** — interactive scripts run when Coding Tools are enabled; static HTML fallback still renders inline styles.
- **The profile stays Web-only** — the bundle assumes `dsh-base` and `dsh-web-app`; it is not a standalone headless or SDK composition.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
