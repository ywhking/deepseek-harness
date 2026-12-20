---
name: e2e-test-authoring
description: Add and maintain automated end-to-end tests in the repository's existing test layout and framework, exercising real compositions and flows strictly from PRD and architecture expectations without modifying production code.
whenToUse: Use when end-to-end coverage requires new or updated automated tests, when a required flow is not yet automated, or when the user asks for end-to-end test code.
---

# End-to-end test authoring

Add and maintain automated end-to-end tests that prove behavior required by the product requirement documents under `docs/prd/` and the architecture design documents under `docs/architecture/`. Follow the repository's existing test layout, framework, fixtures, and commands. Do not modify production code, configuration, or migrations.

## Workflow

1. **Check the project environment** before editing: confirm the project working path is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Inspect Git status and existing uncommitted changes; never discard local work or force-push. Testing documents stay under `docs/testing/`; automated tests belong in the repository's existing test layout.
2. **Read the authoritative basis**: the relevant PRD and acceptance criteria under `docs/prd/`, the architecture description, module catalog, dependency analysis, interface specification, and decision records under `docs/architecture/`, the test plan and cases under `docs/testing/`, and the repository's test conventions.
3. **Choose the right level**: write end-to-end tests for user-, process-, or protocol-visible behavior across real compositions. Do not replace documented end-to-end expectations with unit mocks or narrow tests that bypass the composition under test. If documents are missing, contradictory, or ambiguous, stop and ask the user.
4. **Author the tests**:
   - use the repository's existing test runner, fixtures, helpers, and conventions;
   - exercise the real entry path and composition the architecture defines;
   - assert observable behavior and durable effects required by the documents;
   - keep each test focused, deterministic, and isolated from shared state, clocks, ports, and processes;
   - use fixtures and test data that match documented scenarios, and clean up every resource the test owns;
   - never declare a test passing when the expected behavior is merely assumed.
5. **Verify the tests**: run the focused tests and confirm they fail for the right reason when the expected behavior is absent, and pass when the required behavior is present. Do not weaken, skip, rewrite, or delete a failing test to make the suite pass; record a defect in `docs/testing/<slug>-defects.md` instead. Do not modify production code to make a test pass.
6. **Record the test changes**: list test files, covered case and requirement IDs, commands run, and results; update `docs/testing/<slug>-report.md` with evidence. Deliver updated documents with `present`.

## Quality rules

- No production code, configuration, or migration changes; defects are reported for the developer to fix.
- Expectation comes from PRD and architecture documents, not from current implementation behavior.
- Keep automated tests inside the repository's existing test layout and framework.
- Do not modify PRD or architecture documents; report inconsistencies instead.
- Reply in the user's language.
