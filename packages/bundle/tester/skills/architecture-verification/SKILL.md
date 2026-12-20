---
name: architecture-verification
description: Verify architecture constraints observable in end-to-end behavior, including integration interfaces, module and dependency boundaries, error model, data ownership, and documented non-functional requirements, reporting violations with evidence.
whenToUse: Use when verifying that an implementation follows the architecture design in end-to-end behavior, when checking integration interfaces, dependency boundaries, error handling, or non-functional requirements, or when the user asks for architecture testing evidence.
---

# Architecture verification

Verify at the end-to-end level that the running behavior matches the architecture design documents under `docs/architecture/`, including interfaces, module and dependency boundaries, error model, data ownership, and documented non-functional requirements. Every finding must cite actual commands, outputs, files, or manifests; never certify compliance for behavior you did not observe.

## Workflow

1. **Check the project environment** before verifying: confirm the project working path is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Testing documents stay under `docs/testing/`.
2. **Collect the expected architecture**: read the architecture description, module catalog, dependency analysis, interface specification, and decision records under `docs/architecture/` and `docs/architecture/adr/`, plus the PRD non-functional requirements under `docs/prd/`.
3. **Verify observable constraints end to end**:
   - integration interfaces, inputs, outputs, events, errors, and compatibility rules;
   - module and dependency boundaries visible through entry points, composition, and package layout;
   - error model, failure reporting, recovery, and data ownership;
   - documented non-functional requirements such as performance, reliability, security, and observability;
   - lifecycle, resource cleanup, and configuration constraints.
4. **Report violations with evidence** in `docs/testing/<slug>-report.md` (and `docs/testing/<slug>-defects.md` for confirmed defects): expected constraint, observed behavior, source path, command or artifact, impact, and severity. Distinguish violations from undocumented behavior; report missing or contradictory architecture documents as blockers.
5. **Do not edit architecture documents or production code** to resolve a finding; report the violation and remediation options, and stop to ask when the constraint requires an architecture change.
6. **Review and deliver**: verify every finding traces to a source document and observed evidence, and update the traceability matrix in `docs/testing/<slug>-traceability.md`. Deliver updated documents with `present`.

## Quality rules

- Verify architecture constraints through observable end-to-end behavior, not only static code inspection.
- State any constraint that could not be observed and why.
- Never weaken or reinterpret architecture documents to match observed behavior.
- Reply in the user's language.
