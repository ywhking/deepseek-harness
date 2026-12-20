---
name: module-decomposition
description: Decompose a system or codebase into cohesive modules with clear responsibilities, boundaries, ownership, and public surfaces, and record the module catalog.
whenToUse: Use when the user asks how to split a system into modules, define module boundaries, evaluate cohesion and coupling, or catalog the modules of a codebase.
---

# Module decomposition

Define modules that can change and be tested independently. Base boundaries on responsibilities and dependencies grounded in the repository and requirements, not on an arbitrary diagram.

## Workflow

1. **Check the project environment** before decomposing: confirm the project working path or session workspace is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Ask the user to provide any missing or unusable resource instead of guessing. Durable outputs stay under `docs/architecture/`.
2. **Collect inputs**: architecture goals and quality attributes, requirements or PRDs, the existing package, directory, and deployment layout, dependency manifests, public entry points, and known ownership. Separate confirmed facts from proposals.
3. **Identify candidate modules** by responsibility and change boundary:
   - Single responsibility: one reason to change, expressed as a short responsibility statement.
   - Cohesion: related rules, data, and behavior stay together.
   - Coupling: minimize synchronous dependencies and shared mutable state; prefer explicit interfaces over reaching into another module's internals.
   - Ownership and lifecycle: align with team ownership, deployment, and data ownership where those exist.
   - Testability and replaceability: a module can be tested and evolved without rewriting unrelated modules.
   - Avoid over-decomposition: do not split tiny closely coupled concerns into separate modules without a clear boundary benefit.
4. **Check boundaries against the existing code**: keep working module names and paths when they already match, and call out merges, splits, or moves explicitly with their reason and migration impact.
5. **Write the module catalog** with a table containing module id, name, responsibility, boundary (owns and does not own), key data or state, public surface, dependencies, owner if known, and change triggers. Add a context or module map diagram when relationships are easier to read visually.
6. **Document the decompositions decisions**: module-count trade-offs, deferred splits, shared concerns, and open questions. When a boundary is a durable architectural choice, offer an ADR using the `adr-writing` skill.
7. **Save and deliver**: write `docs/architecture/<slug>-modules.md`, update the module decomposition section of the main architecture description when one exists, deliver the files with `present`, and summarize the boundaries and open questions in the closing response.

## Quality rules

- Every module has one clearly stated responsibility and an explicit boundary.
- Every dependency listed in the catalog names the direction and the reason it exists.
- Do not invent code structure that contradicts the repository without marking it as a proposed change.
- Reply in the user's language.
