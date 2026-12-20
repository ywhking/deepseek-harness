---
name: debugging
description: Reproduce, isolate, and fix defects by finding the root cause first, keeping the fix minimal and consistent with PRD and architecture documents, and adding a regression test.
whenToUse: Use when a test fails, a defect or unexpected behavior is reported, or the implementation does not match the documented requirements or interfaces.
---

# Debugging

Find the root cause before changing code. A fix must satisfy the PRD acceptance criteria and stay within the documented architecture, module boundaries, and interfaces.

## Workflow

1. **Establish the evidence**: reproduce the failure with the smallest reliable command or input; capture exact errors, logs, exit codes, and environment details. Check the project working path, Git repository, and working main branch are usable, and inspect uncommitted changes that may be involved.
2. **Read the intended behavior**: locate the relevant requirement and acceptance criteria under `docs/prd/`, the module and interface contracts under `docs/architecture/`, and the implementation plan under `docs/development/`. Decide whether the defect is in the implementation, a test, or the documented expectations.
3. **Isolate the root cause**: trace the failure to the responsible code, data, configuration, lifecycle, or boundary interaction; reduce it to a minimal reproduction; verify the cause instead of guessing. If the fix would require changing requirements, architecture, a module boundary, or an interface, stop and ask the user instead of working around it.
4. **Fix minimally**: change only what the root cause requires, follow existing patterns and error handling, and preserve unaffected behavior. Do not combine the fix with unrelated refactoring.
5. **Add a regression test** that fails before the fix and passes after it, tied to the requirement or interface involved.
6. **Verify** the targeted test first, then the relevant tests, typecheck, lint, and build. Re-run the original reproduction and report the root cause, the fix, changed files, commands, and results. Record persistent findings or verification evidence under `docs/development/` when appropriate.

## Quality rules

- Never claim a fix without reproducing the failure and confirming the fix.
- State the root cause in concrete terms; distinguish confirmed evidence from hypotheses.
- Keep fixes aligned with the PRD and architecture documents rather than adapting documents to the code.
- Reply in the user's language.
