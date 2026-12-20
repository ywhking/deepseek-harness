---
name: code-structure-maintenance
description: Maintain code structure so the implementation matches the documented architecture by updating module layout, package boundaries, and dependency direction with minimal behavior-preserving changes and synchronized documentation.
whenToUse: Use when the user asks to reorganize modules, packages, or directories, enforce dependency boundaries, align code structure with architecture, or perform structural refactoring.
---

# Code structure maintenance

Keep the code structure aligned with the architecture: move, split, or merge modules only on an explicit boundary rationale, preserve observable behavior unless the user requests a behavior change, and update architecture documents in the same change.

## Workflow

1. **Check the project environment and working tree** before changing files: confirm the project working path or session workspace is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Ask the user to provide any missing or unusable resource instead of guessing. Inspect Git status and uncommitted work first; never discard local changes or force-push.
2. **Establish the target structure**: read the architecture description, module catalog, dependency rules, and interface specifications; inspect the actual repository layout, package manifests, build and TypeScript configuration, public entry points, and dependency graph. If the architecture document and the code disagree, state which is authoritative or ask before choosing.
3. **Plan the minimal structural change**:
   - Identify the exact modules, paths, packages, or edges to change and why the change preserves or restores the documented boundary.
   - Prefer moving code and redirecting imports over rewriting behavior; keep public behavior and wire formats stable unless the user explicitly requests a breaking change.
   - Keep one concern per change and split large restructurings into reviewable steps with verify points between them.
   - Identify affected manifests, exports maps, build configs, TypeScript project references, documentation, and tests.
4. **Apply the change carefully**: read files before editing; update imports, re-exports, package entry points, dependency declarations, and generated source references together so the tree stays consistent after each step. Do not mix feature changes, unrelated cleanup, or formatting churn into structural changes.
5. **Synchronize architecture documents**: update the module decomposition, dependency rules, interface specifications, and diagrams under `docs/architecture/` that the change affects. Record a durable boundary decision as an ADR through `adr-writing` when appropriate.
6. **Verify**: run the most relevant tests, typecheck, lint, and build for the affected packages, plus any architecture or dependency check the repository provides. Report the exact commands and results; do not claim a check passed without its output.
7. **Deliver**: summarize the structure before and after, the behavior-preservation argument, updated documents, and verification results; deliver changed architecture documents with `present`. Commit only the structural changes and architecture documents under the architecture delivery workflow when the user asks for commits.

## Quality rules

- No feature implementation or unrelated refactoring; restrict changes to structure, boundaries, and interfaces.
- Keep public interfaces compatible unless the user asked for a breaking interface change, and record any break in an ADR.
- Never leave architecture documents stale after a structural change.
- Reply in the user's language.
