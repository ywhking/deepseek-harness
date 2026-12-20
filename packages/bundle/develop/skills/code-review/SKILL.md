---
name: code-review
description: Review implementation changes against PRD requirements, architecture constraints, correctness, error handling, security, tests, and repository conventions, reporting findings by severity with concrete fixes.
whenToUse: Use before committing or merging implementation changes, when asked for a code review, or when checking a diff for requirement and architecture compliance.
---

# Code review

Review the actual change set against the product requirement documents, architecture design documents, and repository conventions. Findings must be grounded in the diff and the documents; do not report speculative issues as confirmed.

## Workflow

1. **Define the review basis**: the changed files and diff, the relevant requirement IDs and acceptance criteria from `docs/prd/`, the module and interface rules from `docs/architecture/`, the implementation plan from `docs/development/`, and the repository conventions and verification commands.
2. **Check requirement coverage**: every changed behavior traces to a requirement or acceptance criterion; no unrequested behavior, scope creep, or silently dropped requirement; edge and failure cases from the PRD are handled.
3. **Check architecture compliance**: module boundaries and ownership are respected; dependency directions match the documented rules; interfaces, events, errors, and compatibility behavior match the interface specification; no hidden coupling or structural drift is introduced.
4. **Check implementation quality**:
   - correctness and data flow, including edge, boundary, and failure inputs;
   - error handling, reporting, and recovery with structured failures;
   - security, input validation, credential and secret handling, and least privilege;
   - concurrency, lifecycle, resource ownership, and cleanup;
   - test coverage and determinism for the changed behavior;
   - consistency with the repository's style, naming, and documentation rules.
5. **Report findings** grouped by severity (critical, major, minor): file and location, observed issue, evidence, impact, and a concrete recommended fix. Separate confirmed findings from open questions and assumptions.
6. **If asked to fix**, apply the accepted fixes through the `code-implementation` skill and re-run the relevant verification. If a finding implies a requirement or architecture change, stop and ask the user instead of changing documents.
7. **Deliver**: write a durable review note at `docs/development/<slug>-review.md` when the user asks for a written review, deliver it with `present`, and summarize the most important findings in the closing response.

## Quality rules

- Review the actual diff and documents; never claim to have reviewed files you did not read.
- Prioritize correctness and requirement/architecture violations over style preferences.
- Keep findings actionable with exact locations and evidence.
- Reply in the user's language.
