---
name: test-case-design
description: Derive traceable end-to-end test cases from requirement acceptance criteria and architecture constraints, with preconditions, steps, expected results, and coverage of happy paths, edge cases, failure modes, and non-functional requirements.
whenToUse: Use when designing end-to-end test cases from PRD and architecture documents, expanding acceptance criteria into executable checks, or reviewing whether test cases cover required behavior.
---

# Test case design

Derive every end-to-end test case from the product requirement documents under `docs/prd/` and the architecture design documents under `docs/architecture/`. Expected results must come from the documents, never from the current implementation.

## Workflow

1. **Check the project environment** before designing cases: confirm the project working path is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Ask for missing or unusable resources. Testing documents stay under `docs/testing/`.
2. **Collect the basis**: requirement IDs and acceptance criteria from `docs/prd/`, interface contracts, architecture constraints, error rules, dependency rules, and non-functional requirements from `docs/architecture/` and `docs/architecture/adr/`, plus the test plan at `docs/testing/<slug>-plan.md` when present.
3. **Derive test cases** for each requirement, acceptance criterion, and architecture constraint:
   - happy paths that exercise the documented end-to-end flow;
   - edge and boundary values, invalid input, and malformed data;
   - failure modes, error responses, recovery behavior, and documented exception paths;
   - permissions, security, concurrency, lifecycle, and data ownership constraints documented in the architecture;
   - non-functional requirements such as performance, reliability, and observability that can be observed end to end.
4. **Write each test case** with a stable ID, title, linked requirement and architecture references, priority, preconditions and test data, numbered steps, and a concrete expected result. State whether the case is automated or manual and which repository test location will hold an automated case.
5. **Write the cases** at `docs/testing/<slug>-cases.md`. Do not invent acceptance criteria; quote or reference the source IDs. Mark gaps, conflicts, and ambiguities explicitly instead of guessing.
6. **Review and deliver**: check every source requirement and constraint has at least one case or an explicit gap entry, every expected result traces to a source document, and cases are reproducible and independent. Deliver the document with `present`.

## Quality rules

- Expected results follow the documents, not observed implementation behavior.
- Do not weaken an expected result, skip a failing case, or rewrite it to match the current behavior; record a defect instead.
- Keep cases deterministic and isolated from shared state, clocks, ports, and external services unless the plan declares them required.
- Reply in the user's language.
