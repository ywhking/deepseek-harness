---
name: architecture-conformance
description: Check whether the codebase conforms to the documented architecture and dependency rules, list drift and violations with evidence, and recommend concrete remediation.
whenToUse: Use when the user asks whether the code matches the architecture, for a conformance check, drift audit, boundary violation report, or dependency-rule enforcement.
---

# Architecture conformance

Compare the documented architecture with the actual repository and report the difference. Conformance findings must cite files, manifests, or commands; never invent a violation or certify conformance for areas you could not inspect.

## Workflow

1. **Check the project environment** before auditing: confirm the project working path or session workspace is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Ask the user to provide any missing or unusable resource instead of guessing. Durable reports stay under `docs/architecture/`.
2. **Collect the expected state** from the architecture description, module catalog, dependency rules, and interface specifications, including the documented allowed and forbidden edges.
3. **Collect the actual state** from the repository: directory and package layout, import graph, package and workspace dependency manifests, service registration and injection, public exports, and existing automated checks or generated graphs. Record the commands and files used and any gaps in coverage.
4. **Compare expected and actual**:
   - Missing or unexpected modules and packages.
   - Dependency-rule violations: forbidden edges, wrong direction, layering breaches, and cycles.
   - Interface drift: implemented operations, events, types, or errors that differ from the documented contracts.
   - Documentation drift: architecture statements that no longer match the code, or accepted practices missing from the architecture documents.
5. **Report a conformance matrix**: one row per module or rule with expected, actual, status (conforms, violation, unknown, or not applicable), and evidence. Summarize counts and list each violation with location, impact, and remediation option by priority.
6. **Recommend remediation** with minimal behavior-preserving options: fix the code through `code-structure-maintenance`, or update the architecture documents and record an ADR when the documented design is stale or intentionally changed. Do not blur the two: state whether the code or the document is wrong.
7. **Save and deliver**: write `docs/architecture/<slug>-conformance.md`, deliver it with `present`, and summarize the most important drift and recommended next steps in the closing response.

## Quality rules

- Every verdict cites concrete evidence or explicitly marks the area as unknown.
- Distinguish real violations from accepted exceptions recorded in the architecture documents.
- Reply in the user's language.
