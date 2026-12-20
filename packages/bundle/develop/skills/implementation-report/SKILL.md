---
name: implementation-report
description: Write a final implementation report mapping PRD requirements and acceptance criteria to changed code and tests, with verification evidence, deviations, blockers, and delivery status.
whenToUse: Use when finishing a development task, after verification passes, or when the user asks for an implementation summary or delivery report.
---

# Implementation report

Produce a factual delivery report that lets a product owner, architect, or reviewer trace the implementation back to the PRD and architecture documents. Every claim must be supported by files, tests, or command output observed during the task.

## Workflow

1. **Gather the facts**: source documents and requirement IDs from `docs/prd/` and `docs/architecture/`, the implementation plan and traceability documents under `docs/development/`, the changed files and diff, the tests added or updated, and the verification commands with their results.
2. **Write the report** at `docs/development/<slug>-report.md` with these sections:
   - **Source documents**: PRD, architecture, interface, and decision documents used, with exact paths.
   - **Implementation summary**: what was implemented and which modules, interfaces, files, and configuration changed.
   - **Requirement traceability**: each requirement ID and acceptance criterion mapped to the implementation and tests that satisfy it, noting any uncovered or partial items.
   - **Architecture compliance**: confirmation against module boundaries, dependency rules, interfaces, and decisions, or the violations and remediation.
   - **Verification**: exact commands run, results, skipped or unrun checks, and residual risks.
   - **Deviations and blockers**: any approved deviation from the original plan, unresolved issues, conflicts in source documents, or blockers requiring user decisions.
   - **Delivery status**: branch name, commit state, merge and push status when the Git workflow has reached those steps.
3. **Check the report for accuracy**: every requirement row must match the traceability matrix; every verification claim must match the recorded output; no unverified success or invented evidence.
4. **Deliver** the report with `present` and summarize the scope, verification results, and any blockers or open questions in the closing response.

## Quality rules

- Do not claim completion for work that failed or was not verified; state what remains.
- Keep requirement IDs, file paths, test names, and commands consistent with the source documents and verification record.
- Do not modify PRD or architecture documents in the report; list inconsistencies as open questions or blockers.
- Reply in the user's language.
