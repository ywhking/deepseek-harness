# Use the Product Manager profile

English | [中文](product-manager.zh.md)

`dsh product-manager` starts the same Web GUI as `dsh web` with a single product-manager agent preset. The agent is responsible for product design only, not product implementation: it analyzes user needs with the user at the center, solves real user problems, writes product requirement documents (PRDs), and builds interactive interface prototypes that make flows clear and convenient. It has file, search, shell, web search/fetch, skill, ask-user, todo, job, present, and document tools; coding-only presets are disabled.

## Start the profile

```sh
dsh product-manager
```

Model and credential configuration use the same **Settings → Models** page as the Web profile. The profile keeps one project configuration shared by every session in that profile; use another profile when you need a separate project configuration.

## Configure the project

Open **Settings → Project**:

- **Project name** appears in model context and is used as the Workspace title when a new Workspace is created for the project path.
- **Project summary** gives the assistant short product, user, and goal context.
- **Project path** is an absolute host directory. The **Choose directory** button opens the native directory picker when the deployment composes one; browse-only deployments hide that button, so enter the path manually. An existing directory is added to Workspaces so sessions can run there. Relative resource locations resolve from this path.
- **Project resources** hold a kind (code repository, product document, design, requirement tracker, analytics, user feedback, communication, research, or other), name, location, and optional note. Up to 50 resources are allowed; length and count limits are validated inline.
- **Save** applies the staged changes; **Discard** restores the Host values. Invalid paths or blank resource names/locations block saving with inline messages.

Project settings are stored in the active profile's settings document, so they apply to existing and future sessions without restarting. Changing or clearing the project path does not delete Workspaces. Resource entries contain links, paths, and notes only; credentials for private systems stay in connectors, MCP configuration, or the credentials store.

## Environment check

Before starting a project task, the preset checks the required environment resources and asks you to provide anything missing or unusable:

1. **Project working path** — must be configured, exist, and be writable. If it is missing or unusable, provide the path before the task starts.
2. **Git repository path and working main branch** — the repository URL or local path must be accessible and the working main branch must exist. Provide either when it is missing or unclear.
3. **Project-relative output folders** — once the project working path is confirmed, the agent may create missing folders inside the fixed project layout itself.

## Project directory layout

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

## Design deliverables

A complete product design task produces four deliverables under the project root:

| Deliverable | Prescribed path | Core content |
|---|---|---|
| Product requirement document (PRD) | `docs/prd/<slug>.md`, `docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>.md`, `docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>/<sub-requirement-id>-<sub-requirement-slug>.md` | Main PRD with product overview, user stories, first-level requirements, dependency relationships, detail index, functional requirements, and non-functional requirements (performance, reliability, security, maintainability, testability); large first-level requirements split into level-2 detailed documents (and level-3 documents only when still too large) with interaction and exception flows, data model, and acceptance criteria |
| Prototype and interaction notes | `prototypes/<slug>/index.html`, `prototypes/<slug>/interaction-spec.md` | Wireframe or high-fidelity prototype covering main pages, navigation and transitions, component states, and boundary states such as empty, error, and no-permission; interaction notes document page/state/transition behavior |
| Business and user flow diagrams | `docs/flows/<slug>-flows.md` | Graphical Mermaid diagrams for task paths, roles and responsibilities, system logic, and exception or permission branches, with a legend and text walkthrough |
| Feature list | `docs/prd/<slug>-feature-list.md` | Page/action-level table with feature name, description, priority, dependencies, and acceptance notes, ready for development scheduling |

PRDs use generally two layers and at most three: the level-1 main PRD (`docs/prd/<slug>.md`) describes first-level requirements at a summary level, records dependencies between them, and indexes level-2 detailed requirement documents under `docs/prd/<slug>-requirements/`; a large first-level requirement is split into its own level-2 document, and a level-2 requirement is split into level-3 documents under `docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>/` only when it is still too large. Small requirements stay inline in the main PRD, and the hierarchy never exceeds three layers. The level-1 main PRD includes functional requirements and non-functional requirements covering performance, reliability, security, maintainability, testability, and other relevant quality attributes.

## Design delivery workflow

For project deliverables, the Product Manager preset follows one Git workflow:

1. In the project working path, clone the configured Git repository when it is absent, or fetch and update the working main branch to its latest remote state when it is present. It never discards uncommitted work or overwrites local changes.
2. Create a dedicated product-design branch from the updated mainline, for example `product/<slug>`, and work on that branch.
3. Create any needed folders under the fixed project layout and save outputs only to the prescribed paths listed under Design deliverables (other requirement documents stay under `docs/prd/`).
4. Review the outputs for user-centered quality, requirement coverage, and constraints; fix issues and wait for user review when requested, then commit only the design outputs after review passes.
5. Merge the design branch into the updated mainline.
6. Push the updated mainline to the configured remote. The workflow never force-pushes, commits unrelated or production files, or skips a failed review, merge, or push; it reports blockers clearly.

## Use the bundled skills

The Product Manager preset ships eleven skills: `requirement-analysis`, `prd-writing`, `user-stories`, `prototype`, `user-research`, `competitive-analysis`, `prioritization`, `metrics-and-experiments`, `roadmap-planning`, `feedback-synthesis`, and `ux-review`. The agent loads one with the `skill` tool when a task matches its description, or you can invoke it directly with a slash command such as `/requirement-analysis` or `/prd-writing`.

Typical outputs are saved under the session working directory:

- PRDs: `docs/prd/<slug>.md`
- Detailed requirement documents: level 2 `docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>.md` and level 3 (only when still needed) `docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>/<sub-requirement-id>-<sub-requirement-slug>.md`
- User stories: `docs/prd/<slug>-stories.md`
- Interactive prototypes and interaction notes: `prototypes/<slug>/index.html` and `prototypes/<slug>/interaction-spec.md`, with optional same-folder classic `styles.css` and `app.js`
- Flow diagrams: `docs/flows/<slug>-flows.md`
- Feature lists: `docs/prd/<slug>-feature-list.md`
- Requirement briefs, research, metrics, roadmap, prioritization, and review documents: `docs/prd/` with the relevant suffix

The agent calls `present` for final files; the delivery card and inline file mention open them in the right Sidebar document preview. Interactive prototypes run in a sandboxed preview when Coding Tools is enabled (the default); with Coding Tools off, the static HTML layout and inline styles remain readable. Prototypes need no server, build step, or network resources.

## Continue

- [Configure models](./providers.md)
- [Use the Web UI](./index.md)
- [Skill filesystem reference](../../../packages/skill/skill-filesystem/README.md)
- [Product Manager bundle reference](../../../packages/bundle/product-manager/README.md)
