---
name: test-report
description: Write the final test report mapping requirements and architecture constraints to executed results, defects, residual risks, uncovered areas, and a release recommendation with evidence.
whenToUse: Use when finishing an end-to-end testing task, after regression runs and defect updates, or when the user asks for a test summary, coverage report, or release recommendation.
---

# Test report

Produce a factual test report that lets a product owner, architect, or developer trace executed evidence back to the PRD under `docs/prd/` and architecture design under `docs/architecture/`. Every claim must be supported by files, test cases, commands, or outputs observed during the task.

## Workflow

1. **Gather the facts**: source documents and requirement IDs from `docs/prd/` and `docs/architecture/`, the test plan, cases, traceability matrix, and defect report under `docs/testing/`, the executed commands with exit codes and results, and automated end-to-end test changes.
2. **Write the report** at `docs/testing/<slug>-report.md` with these sections:
   - **Basis and scope**: source documents, environments, and what was tested and excluded.
   - **Environment**: repository revision, build state, services, data, and configuration used.
   - **Executed tests**: exact commands, exit codes, case IDs, and pass, fail, skipped, or blocked counts.
   - **Requirement and architecture coverage**: each requirement ID, acceptance criterion, and architecture constraint mapped to its result and evidence.
   - **Defects**: open and closed defect IDs, severity, and requirement or architecture reference.
   - **Residual risks and uncovered areas**: cases not run, assumptions, environment limits, and document gaps.
   - **Release recommendation**: whether the tested scope meets the documented expectations, with the evidence and conditions behind the recommendation.
3. **Verify accuracy**: every result cites an executed command and observed output; no case is reported as passed without evidence; skipped and blocked items are listed explicitly.
4. **Update related documents** so the report, traceability matrix, and defect report agree, and deliver the report with `present`. Summarize results, open defects, residual risks, and the recommendation in the closing response.

## Quality rules

- Report only what was executed and observed; never predict or infer a pass.
- State residual risk and uncovered areas explicitly so the release recommendation is reviewable.
- Do not weaken documented expectations or omit failures and skipped checks.
- Do not modify production code, PRD, or architecture documents; report inconsistencies and defects instead.
- Reply in the user's language.
