---
name: requirement-traceability
description: Build and maintain a requirement-to-implementation-to-test traceability matrix from PRD and architecture documents, listing covered items, gaps, contradictions, and ambiguities as explicit blockers.
whenToUse: Use when mapping requirements to code and tests, checking requirement coverage, or when the user asks whether every PRD requirement is implemented and verified.
---

# Requirement traceability

Keep every product requirement and acceptance criterion traceable from its source document to the code and tests that satisfy it. Traceability findings must cite document and code locations; never mark something covered without inspecting the implementation and test.

## Workflow

1. **Check the project environment** before tracing: confirm the project working path is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Ask the user to provide any missing or unusable resource. Durable traceability output stays under `docs/development/`.
2. **Collect the sources**: requirement IDs, statements, and acceptance criteria from `docs/prd/` (main and detailed documents, feature list, flows) and architecture constraints from `docs/architecture/` (modules, dependencies, interfaces, ADRs). Record exact paths and IDs.
3. **Inspect the implementation**: find the modules, operations, tests, and verification evidence for each requirement. Cite file paths, test names, and commands actually observed.
4. **Classify every requirement and acceptance criterion**:
   - covered: implementation and tests exist and match the requirement;
   - partially covered: implementation or tests are incomplete, with the gap stated;
   - missing: no implementation or test found;
   - contradicting or ambiguous: the PRD and architecture disagree, or the requirement is unclear.
   Treat gaps, contradictions, and ambiguities as explicit blockers; do not resolve them by inventing behavior. Ask the user when a decision belongs to the product or architecture owner.
5. **Write the matrix** at `docs/development/<slug>-traceability.md`: columns for requirement ID, source path, requirement or acceptance summary, module/interface, implementation files, tests, status, and notes. Add a summary of uncovered items, contradictions, and open questions.
6. **Re-check after changes**: update the matrix when implementation, tests, or source documents change. Keep the matrix consistent with the latest code and document states.
7. **Deliver**: present the matrix with `present` and summarize blockers and uncovered items in the closing response.

## Quality rules

- Never invent requirements, acceptance criteria, or coverage evidence.
- Prefer stable requirement IDs from the source documents; quote them exactly.
- Keep the traceability document under `docs/development/`; do not modify `docs/prd/` or `docs/architecture/` to make the matrix pass.
- Reply in the user's language.
