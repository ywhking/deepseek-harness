---
name: implementation-planning
description: Turn approved product requirement documents and architecture design documents into an ordered, traceable implementation plan mapping requirements and acceptance criteria to modules, interfaces, files, and tests.
whenToUse: Use at the start of a development task, or when the user asks to plan an implementation, break down a feature from PRD and architecture documents, or map requirements to code changes.
---

# Implementation planning

Plan implementation strictly from the product requirement documents (PRDs) and architecture design documents. The plan must be reviewable before code changes begin and must not add requirements or interfaces that the source documents do not define.

## Workflow

1. **Check the project environment** before planning: confirm the project working path is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Ask the user to provide any missing, ambiguous, or unusable resource instead of guessing. Development documents stay under the fixed project layout `docs/development/`; create missing folders inside the project root as needed.
2. **Read the source documents** before deciding anything: the main PRD and detailed requirement documents under `docs/prd/`, and the architecture description, module catalog, dependency analysis, interface specifications, and decision records under `docs/architecture/` (including `docs/architecture/adr/`). Cite the exact paths and requirement IDs used. If a required document is missing, contradictory, ambiguous, or the requested work would require changing requirements, architecture, module boundaries, or interfaces, stop and report the conflict or ask the user instead of guessing.
3. **Inspect the repository** to ground the plan: current package and directory layout, relevant modules, public entry points, interfaces, dependency directions, tests, build commands, and conventions. Reuse existing patterns and name exact files and modules.
4. **Build the traceability map** before writing the plan:
   - Map every requirement and acceptance criterion to the module, interface, code area, and test that will satisfy it.
   - Mark each item as covered, blocked, conflicting, or out of scope per the PRD; list gaps and open questions explicitly.
   - Do not invent acceptance criteria; quote or reference the source IDs.
5. **Write the plan** at `docs/development/<slug>-plan.md` with these sections:
   - **Source documents**: PRD, detailed requirements, architecture and interface documents, and decision records with paths and relevant IDs.
   - **Scope and non-goals**: what is implemented and what is explicitly excluded by the documents.
   - **Requirement and acceptance mapping**: requirement ID, summary, module/interface, planned code changes, planned tests.
   - **Implementation order**: small verifiable steps respecting module boundaries and dependency direction.
   - **Test plan**: unit, integration, end-to-end, and snapshot coverage matched to acceptance criteria and edge cases.
   - **Verification plan**: exact tests, typecheck, lint, and build commands expected for the change.
   - **Risks, assumptions, and open questions**: anything requiring user confirmation before coding.
6. **Review and deliver**: verify every planned change traces to a requirement and architecture constraint, no module boundary or interface is changed silently, and every open conflict is visible. Deliver the plan with `present` and summarize scope, blockers, and open questions in the closing response.

## Quality rules

- The plan implements the documents; it does not rewrite them. Report inconsistencies instead of resolving them by assumption.
- Prefer the smallest change set that satisfies the requirement and architecture.
- Name exact files, modules, operations, and tests instead of vague tasks.
- Do not overwrite an existing plan without the user's approval; choose a new slug or ask.
- Reply in the user's language.
