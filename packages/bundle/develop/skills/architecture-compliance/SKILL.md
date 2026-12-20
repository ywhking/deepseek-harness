---
name: architecture-compliance
description: Compare an implementation against the documented architecture module decomposition, dependency rules, interfaces, and decision records, reporting violations with evidence and concrete fixes.
whenToUse: Use when checking whether code follows the architecture design, after implementing a module, when reviewing dependency direction or interface conformance, or when the user asks for an architecture compliance report.
---

# Architecture compliance

Verify that the implementation matches the documented architecture: module boundaries, dependency directions, interface contracts, data ownership, error model, and decision records. Every finding must cite actual files, manifests, imports, or commands; never certify compliance for code you did not inspect.

## Workflow

1. **Check the project environment** before auditing: confirm the project working path is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Ask for missing or unusable resources. Durable reports stay under `docs/development/`.
2. **Collect the expected architecture**: read `docs/architecture/` descriptions, module catalogs, dependency analyses, interface specifications, and decision records under `docs/architecture/adr/`, plus the implementation plan and traceability documents under `docs/development/`.
3. **Inspect the actual implementation**: examine directory and package layout, imports and dependency manifests, exported interfaces, module entry points, data ownership, error types, and tests. Use the available file, search, and shell tools; state any area that could not be inspected.
4. **Compare expected with actual** across:
   - module decomposition, responsibilities, and boundaries;
   - allowed and forbidden dependency directions, layering, and cycles;
   - public interfaces, parameter and return data, events, errors, and compatibility rules;
   - data ownership, lifecycle, and cross-cutting constraints from the architecture documents and decisions.
5. **Report findings** by severity (critical, major, minor): location, expected contract, observed implementation, evidence, impact, and a concrete fix consistent with the documents.
6. **If asked to fix**, apply minimal changes through the `code-implementation` skill, re-run the relevant checks, and re-audit the affected areas. Do not edit `docs/architecture/` silently; if the documented architecture itself needs to change, stop and ask the user.
7. **Write the report** at `docs/development/<slug>-compliance.md`, deliver it with `present`, and summarize violations, evidence, and remediation in the closing response.

## Quality rules

- Distinguish confirmed violations from assumptions and unverified areas.
- Cite exact paths, symbols, and commands for every finding.
- Do not invent architecture rules; base every expectation on the source documents or report its absence as a gap.
- Reply in the user's language.
