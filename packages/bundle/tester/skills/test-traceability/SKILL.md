---
name: test-traceability
description: Build and check the requirement, acceptance-criteria, and architecture-constraint to test-case, execution-result, and defect traceability matrix, listing gaps, conflicts, and ambiguities as explicit blockers.
whenToUse: Use when checking test coverage against PRD and architecture documents, after test execution, or when the user asks for a requirement or architecture traceability matrix.
---

# Test traceability

Maintain a traceability matrix from the product requirements under `docs/prd/` and architecture constraints under `docs/architecture/` to test cases, execution results, and defects. Every entry must cite an actual document path, case ID, command result, or defect ID; never certify coverage without evidence.

## Workflow

1. **Check the project environment**: confirm the project working path is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Testing documents stay under `docs/testing/`.
2. **Collect the expected items**: requirement IDs and acceptance criteria from `docs/prd/`, and architecture constraints, interfaces, dependency rules, error model, and non-functional requirements from `docs/architecture/` and `docs/architecture/adr/`.
3. **Collect the actual evidence**: test cases from `docs/testing/<slug>-cases.md`, execution results and commands from `docs/testing/<slug>-report.md`, and defects from `docs/testing/<slug>-defects.md`.
4. **Build the matrix** at `docs/testing/<slug>-traceability.md`: one row per requirement, acceptance criterion, or architecture constraint with source path, mapped test case IDs, execution status, linked defect IDs, and evidence reference.
5. **List gaps and conflicts explicitly**:
   - requirements or architecture constraints with no test case;
   - test cases that do not trace to any requirement or constraint;
   - failing cases and open defects;
   - conflicting, ambiguous, or missing source documents.
   Treat gaps, conflicts, and ambiguities as blockers and report them instead of resolving them by assumption.
6. **Review and deliver**: verify the matrix matches the case, defect, and report documents, and every status traces to a result. Deliver it with `present`.

## Quality rules

- Do not mark an item covered without a test case and observed result.
- Do not change requirement or architecture documents to make the matrix complete; report the conflict instead.
- Update the matrix after regression runs instead of leaving stale results.
- Reply in the user's language.
