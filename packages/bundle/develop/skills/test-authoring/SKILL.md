---
name: test-authoring
description: Write unit, integration, end-to-end, and snapshot tests that verify PRD acceptance criteria and architecture interfaces, including edge, failure, and boundary cases.
whenToUse: Use when adding or updating tests for an implementation, covering acceptance criteria, reproducing a defect, or asking for a test plan or test suite.
---

# Test authoring

Derive tests from the PRD acceptance criteria and the documented architecture interfaces. Tests must prove observable behavior required by the documents, not merely exercise lines of code.

## Workflow

1. **Check the project environment** before adding tests: confirm the project working path is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Ask for missing or unusable resources. Durable test plans or verification notes stay under `docs/development/`.
2. **Collect the test basis**: requirement IDs and acceptance criteria from `docs/prd/`, interface contracts and error rules from `docs/architecture/`, the implementation plan under `docs/development/`, and existing test conventions and commands in the repository.
3. **Design the tests** by layer:
   - unit tests for pure logic, validation, and error mapping;
   - integration tests for composition, lifecycle, persistence, and boundaries between modules;
   - end-to-end or composition tests for user-visible or process-visible behavior;
   - snapshot tests when the repository records model-visible or persisted output.
   Cover the main path, edge and boundary values, invalid input, failure and recovery behavior, permissions, and documented exception paths for each acceptance criterion.
4. **Write the tests** using the repository's existing tools, fixtures, and helpers. Keep each test focused, deterministic, isolated from shared state, clocks, ports, and processes, and free of network or credential dependencies unless the repository declares an e2e tier for them.
5. **Run the focused tests first**, then the relevant package or project suite. Verify tests fail for the right reason when they expose a real defect and pass after the implementation satisfies the requirement. If a test depends on behavior not specified by the documents, stop and ask rather than inventing it.
6. **Record the test evidence**: list test files, covered requirement IDs, commands run, and results. Update the verification document under `docs/development/` when one is produced, and deliver it with `present`.

## Quality rules

- Test behavior required by the documents, not implementation details.
- Do not hide failures by loosening assertions or updating expected outputs without an approved behavior change.
- Do not change PRD or architecture documents to fit tests; report conflicts instead.
- Reply in the user's language.
