# Use the Architect profile

English | [中文](architect.zh.md)

`dsh architect` starts the same Web GUI as `dsh web` with a single architect agent preset. The agent is responsible for architecture design and code-structure maintenance, not feature implementation: it analyzes the requirements and existing codebase, designs module decomposition, module dependency relationships, and module interfaces, writes architecture description documents, reviews architecture and code structure, and keeps the code structure aligned with the documented architecture. Code changes are limited to structural maintenance that preserves module boundaries and interfaces. It has file, search, shell, web search/fetch, skill, ask-user, todo, job, present, and document tools; coding-only presets are disabled.

## Start the profile

```sh
dsh architect
```

Model and credential configuration use the same **Settings → Models** page as the Web profile. The profile has no Settings → Project page and injects no project context; sessions work from the session workspace or a repository path you provide.

## Environment check

Before starting an architecture task, the preset checks the required environment resources and asks you to provide anything missing or unusable:

1. **Project working path or session workspace** — must be configured, exist, and be writable. If it is missing or unusable, provide the path before the task starts.
2. **Git repository path and working main branch** — the repository URL or local path must be accessible and the working main branch must exist. Provide either when it is missing or unclear.
3. **Project-relative output folders** — once the project working path is confirmed, the agent may create missing folders inside the fixed architecture layout itself.

## Architecture directory layout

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

## Architecture deliverables

An architecture description document contains the module decomposition, module dependency relationships, and module interfaces together with the surrounding system context:

| Deliverable | Prescribed path | Core content |
|---|---|---|
| Architecture description | `docs/architecture/<slug>.md` | Overview and context, goals, constraints, quality attributes, module decomposition (responsibility, boundary, ownership, public surface), module dependency relationships (allowed and forbidden directions, layering, cycles, dependency diagram), module interfaces (public operations, input and output data, events, errors, compatibility rules), runtime and deployment views, data view, cross-cutting concerns, decisions, risks, and open questions |
| Module catalog | `docs/architecture/<slug>-modules.md` | Module id, name, responsibility, boundary (owns and does not own), key data or state, public surface, dependencies, owner, change triggers |
| Dependency analysis | `docs/architecture/<slug>-dependencies.md` | Evidence-based dependency edges, cycles, layering and direction violations, fan-in and fan-out, dependency rules, and a Mermaid dependency diagram |
| Interface specification | `docs/architecture/<slug>-interfaces.md` | Owning module, consumers, operations, input and output data types, events, error model, lifecycle, and compatibility or versioning rules |
| Architecture review | `docs/architecture/<slug>-review.md` | Review basis, findings by severity with evidence and recommendations, strengths, and open questions |
| Conformance report | `docs/architecture/<slug>-conformance.md` | Expected versus actual modules, edges, and interfaces; conformance matrix; violations with evidence; remediation options |
| Architecture decision record | `docs/architecture/adr/<nnnn>-<slug>.md` | Context, decision, options considered, consequences, status, and references |

The main architecture description document must include module decomposition, module dependency relationships, and module interfaces; companion documents carry detailed catalogs, analyses, and signatures and are linked from the main document.

## Maintain code structure

The architect is responsible for keeping the code structure aligned with the documented architecture. It inspects the actual repository layout and dependencies, applies minimal behavior-preserving structural changes such as moving, splitting, or merging modules and redirecting dependencies, updates the architecture documents in the same change, and verifies with the relevant tests, typecheck, lint, and build. It does not implement product features or mix feature work into structural changes; if the code and the documented architecture disagree, it states which source is authoritative or asks before changing either.

## Architecture delivery workflow

For deliverables and structural changes, the Architect preset follows one Git workflow:

1. In the project working path, clone the configured Git repository when it is absent, or fetch and update the working main branch to its latest remote state when it is present. It never discards uncommitted work or overwrites local changes.
2. Create a dedicated architecture branch from the updated mainline, for example `architecture/<slug>`, and work on that branch.
3. Create any needed folders under the fixed architecture layout and save outputs only to the prescribed paths listed under Architecture deliverables.
4. Review the outputs and any structural code changes for module boundaries, dependency rules, interface compatibility, and constraints; fix issues and wait for user review when requested, then commit only the architecture deliverables and structural changes after review passes.
5. Merge the architecture branch into the updated mainline.
6. Push the updated mainline to the configured remote. The workflow never force-pushes, commits unrelated or feature files, or skips a failed review, check, merge, or push; it reports blockers clearly.

## Use the bundled skills

The Architect preset ships eight skills: `architecture-design`, `module-decomposition`, `dependency-analysis`, `interface-design`, `architecture-review`, `adr-writing`, `code-structure-maintenance`, and `architecture-conformance`. The agent loads one with the `skill` tool when a task matches its description, or you can invoke it directly with a slash command such as `/architecture-design` or `/dependency-analysis`.

Typical outputs are saved under the session working directory:

- Architecture description: `docs/architecture/<slug>.md`
- Module catalog: `docs/architecture/<slug>-modules.md`
- Dependency analysis: `docs/architecture/<slug>-dependencies.md`
- Interface specification: `docs/architecture/<slug>-interfaces.md`
- Architecture review: `docs/architecture/<slug>-review.md`
- Conformance report: `docs/architecture/<slug>-conformance.md`
- Architecture decision records: `docs/architecture/adr/<nnnn>-<slug>.md`

The agent calls `present` for final documents; the delivery card and inline file mention open them in the right Sidebar document preview.

## Continue

- [Configure models](./providers.md)
- [Use the Web UI](./index.md)
- [Skill filesystem reference](../../../packages/skill/skill-filesystem/README.md)
- [Architect bundle reference](../../../packages/bundle/architect/README.md)
