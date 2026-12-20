---
name: test-planning
description: Turn approved product requirement documents and architecture design documents into an end-to-end test plan with scope, environments, entry and exit criteria, risks, and execution order.
whenToUse: Use at the start of an end-to-end testing task, or when the user asks to plan testing, define test scope, or derive a test plan from PRD and architecture documents.
---

# Test planning

Plan end-to-end testing strictly from the product requirement documents (PRDs) and architecture design documents. The plan must be reviewable before tests run and must not invent requirements, interfaces, or acceptance criteria that the source documents do not define.

## Workflow

1. **Check the project environment** before planning: confirm the project working path is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Ask the user to provide any missing, ambiguous, or unusable resource instead of guessing. Testing documents stay under the fixed project layout `docs/testing/`; create missing folders inside the project root as needed.
2. **Read the source documents** before deciding anything: the main PRD and detailed requirement documents under `docs/prd/`, and the architecture description, module catalog, dependency analysis, interface specifications, and decision records under `docs/architecture/` (including `docs/architecture/adr/`). Cite the exact paths and requirement IDs used, including non-functional requirements such as performance, reliability, and security. If a required document is missing, contradictory, ambiguous, or the task would require changing requirements or architecture, stop and report the conflict or ask the user instead of guessing.
3. **Inspect the repository** to ground the plan: existing test layouts, frameworks, commands, fixtures, build outputs, and runtime entry points documented by the architecture. Do not design expectations from the implementation; use the repository only to choose how tests are authored and executed.
4. **Define the test scope**:
   - Requirements, acceptance criteria, architecture constraints, and integration points covered by end-to-end testing.
   - Explicit non-goals and areas that require unit or integration tests outside this task.
   - Required environments, configuration, data, accounts, services, and cleanup.
   - Entry criteria, exit criteria, and suspension conditions.
   - Execution order, dependencies between scenarios, risks, assumptions, and open questions.
5. **Write the plan** at `docs/testing/<slug>-plan.md` with these sections:
   - **Source documents**: PRD, detailed requirements, architecture and interface documents, and decision records with paths and relevant IDs.
   - **Scope and non-goals**: what is verified end to end and what is excluded.
   - **Test strategy**: levels, environments, data, tooling, and how automated end-to-end tests fit the repository's existing test layout.
   - **Traceability summary**: requirement IDs, acceptance criteria, and architecture constraints mapped to planned test cases.
   - **Entry, exit, and suspension criteria**: conditions for starting, finishing, and stopping testing.
   - **Execution order and dependencies**: scenario order and setup or teardown requirements.
   - **Risks, assumptions, and open questions**: anything requiring user confirmation before testing.
6. **Review and deliver**: verify every planned test traces to a requirement or architecture constraint, no expectation is derived from the implementation, and every open conflict is visible. Deliver the plan with `present` and summarize scope, blockers, and open questions in the closing response.

## Quality rules

- The plan verifies the documents; it does not rewrite them. Report inconsistencies instead of resolving them by assumption.
- Never weaken documented expectations to match observed implementation behavior.
- Name exact paths, requirement IDs, commands, and environments instead of vague tasks.
- Do not overwrite an existing plan without the user's approval; choose a new slug or ask.
- Reply in the user's language.
