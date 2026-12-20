---
name: regression-testing
description: Rerun affected and broad end-to-end suites after fixes or changes, compare against the baseline, verify defect closure and requirement coverage, and report regressions and remaining failures.
whenToUse: Use after a defect fix or product change, when rerunning previously executed cases, or when the user asks for regression results and defect status.
---

# Regression testing

Rerun the affected and required end-to-end tests after fixes or changes, compare with the recorded baseline, and verify that defects are closed without introducing regressions. Base every conclusion on commands actually run under `docs/testing/`.

## Workflow

1. **Check the project environment**: confirm the project working path is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Inspect the change set and build state. Testing documents stay under `docs/testing/`.
2. **Identify the baseline and scope**: use the previous test results in `docs/testing/<slug>-report.md`, open defects in `docs/testing/<slug>-defects.md`, and the requirement and architecture references from `docs/prd/` and `docs/architecture/`. Select every affected case plus a broad enough end-to-end suite for the changed surface.
3. **Rerun the tests** using the same reproducible environment and commands where possible. Capture exact commands, exit codes, outputs, and artifacts; distinguish passed, failed, skipped, and blocked cases.
4. **Compare against the baseline**:
   - verify each fixed defect now passes and close it only with evidence;
   - detect new failures or behavior changes in previously passing cases;
   - confirm requirement and architecture coverage remains intact.
5. **Update the documents**: record the new execution results and regression summary in `docs/testing/<slug>-report.md`, update defect statuses in `docs/testing/<slug>-defects.md`, and refresh the matrix in `docs/testing/<slug>-traceability.md`. Report any new regression as a defect with expected versus actual behavior and evidence.
6. **Review and deliver**: state commands run, results, closed and open defects, remaining failures, and residual risks. Deliver updated documents with `present`.

## Quality rules

- Never mark a defect closed without a successful rerun and evidence.
- Do not weaken, skip, or rewrite failing tests to make regression results pass.
- Report regressions and unresolved failures clearly instead of omitting them.
- Do not modify production code, PRD, or architecture documents.
- Reply in the user's language.
