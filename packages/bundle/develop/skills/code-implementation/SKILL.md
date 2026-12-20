---
name: code-implementation
description: Implement production code strictly within the documented product requirements and architecture design, following module boundaries, dependency directions, interfaces, and existing repository patterns without scope creep.
whenToUse: Use when implementing feature code or fixing behavior according to an approved implementation plan, PRD, and architecture design documents.
---

# Code implementation

Implement exactly what the PRD and architecture design specify, inside the documented module boundaries and interfaces. The implementation is the deliverable; requirements and architecture are inputs, not areas for improvisation.

## Workflow

1. **Check the project environment and working tree** before editing: confirm the project working path is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Inspect Git status and existing uncommitted changes; never discard local work or force-push. Ask the user for missing or unusable resources.
2. **Read the authoritative documents** before changing code: the relevant PRD and detailed requirements under `docs/prd/`, the architecture description, module catalog, dependency rules, interface specifications, and decision records under `docs/architecture/`, the implementation plan under `docs/development/`, and the repository conventions. If documents are missing, contradictory, or ambiguous, or the change requires altering requirements, architecture, module boundaries, or interfaces, stop and ask the user instead of guessing.
3. **Keep changes inside the approved scope**:
   - Implement the planned requirement and acceptance criteria only; do not add unrequested features, refactors, formatting churn, or unrelated cleanup.
   - Follow the documented module decomposition, dependency directions, interface contracts, error model, and data ownership.
   - Reuse existing functions, classes, patterns, and error handling instead of introducing parallel designs.
   - Preserve public behavior outside the requested scope; if a documented interface must change, confirm it with the user and treat the document change as a separate explicit task.
4. **Implement cohesively**: read files before editing; handle errors with the repository's typed, structured failure conventions; keep boundaries and lifecycle ownership intact; update source, configuration, migrations, and tests that belong to the same change together so no intermediate state is broken.
5. **Add or update tests** required by the acceptance criteria and the plan, covering success, edge, and failure paths. Keep tests deterministic and isolated.
6. **Review and verify**: check the diff against the requirements and architecture constraints, then run the relevant tests, typecheck, lint, and build. Fix failures before claiming completion; report any unmet requirement or blocker clearly.
7. **Deliver**: summarize changed files, requirement coverage, verification commands and results, and any deviations or blockers. Keep implementation documents under `docs/development/` and deliver the implementation report with `present` when one is produced.

## Quality rules

- No invention or silent modification of product requirements, architecture, interfaces, or dependency rules.
- Prefer minimal, behavior-preserving changes outside the requested behavior.
- Do not modify `docs/prd/` or `docs/architecture/` unless the user explicitly asks; report inconsistencies instead.
- Report only checks actually run and their results.
- Reply in the user's language.
