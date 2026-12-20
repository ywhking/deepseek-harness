---
name: architecture-design
description: Write and maintain an architecture description document covering system context, module decomposition, module dependency relationships, module interfaces, runtime and deployment views, quality attributes, cross-cutting concerns, and risks.
whenToUse: Use when the user asks for an architecture design, an architecture description document, a system design document, or a structural overview of a project or module.
---

# Architecture design

Produce an architecture description document that another engineer or architect can review, extend, and implement against. Ground every statement in the requirements, the existing repository, and tool results; never claim to have inspected a file, package, or service you could not reach.

## Workflow

1. **Check the project environment** before designing: confirm the project working path or session workspace is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Ask the user to provide any missing, ambiguous, or unusable resource instead of guessing. All durable outputs stay under the fixed project layout: `docs/architecture/` for architecture documents and `docs/architecture/adr/` for architecture decision records; create missing folders inside the project root as needed.
2. **Confirm the scope and constraints** from the conversation, existing architecture documents, and the repository: system or subsystem boundary, requirements, quality attributes, known constraints, and what is explicitly out of scope. Ask only questions that materially change the design; record remaining assumptions and open questions inside the document.
3. **Inspect the existing structure** when a repository exists: directory and package layout, build and dependency manifests, public entry points, runtime processes, data stores, and existing documents. Reuse documented facts and cite their paths instead of restating them.
4. **Write the main architecture description** at `docs/architecture/<slug>.md` with these required sections, omitting a section only when the user explicitly asks for a shorter form:
   - **Overview and context**: problem, goals, non-goals, actors, external systems, and constraints.
   - **Quality attributes**: measurable requirements for performance, scalability, reliability, availability, security, maintainability, testability, observability, and operability as relevant.
   - **Module decomposition**: every module with its id, responsibility, boundary (what it owns and does not own), ownership, and public surface; include a module map diagram.
   - **Module dependency relationships**: allowed and forbidden dependency directions, layering and dependency rules, cycle policy, and a Mermaid dependency diagram; link the detailed analysis document when present.
   - **Module interfaces**: for each module, its public operations, input and output data, events, error model, lifecycle, and compatibility or versioning rules. Summarize the interfaces here and link `docs/architecture/<slug>-interfaces.md` for full signatures.
   - **Runtime and deployment view**: processes, request or message flows, concurrency, deployment units, and external integrations.
   - **Data view**: key entities, ownership, storage, consistency, lifecycle, and privacy or retention constraints.
   - **Cross-cutting concerns**: security and trust boundaries, authentication and authorization, logging, metrics, tracing, configuration, and failure handling.
   - **Decisions, risks, and open questions**: link accepted or proposed decisions to `docs/architecture/adr/<nnnn>-<slug>.md`, and list technical risks, assumptions, migration concerns, and unresolved questions.
5. **Split large detail into companion documents** when the main document would become hard to review: `docs/architecture/<slug>-modules.md` for the module catalog, `docs/architecture/<slug>-dependencies.md` for the dependency analysis, and `docs/architecture/<slug>-interfaces.md` for full interface specifications. Link each companion document from the main document; do not duplicate unrelated content across them.
6. **Use diagrams where they clarify structure**: Mermaid `flowchart` for module boundaries and dependencies, `sequenceDiagram` for key runtime flows, and `erDiagram` or tables for data ownership. Every diagram needs a short legend or text walkthrough so it stays understandable without a renderer.
7. **Review before delivery**: check that every module in the decomposition appears in the dependency and interface sections, every dependency has a direction and rule, every interface names its owner and consumers, every requirement and quality attribute is addressed or marked out of scope, diagrams match the text, and facts are separated from assumptions. Remove duplicated or untestable statements.
8. **Save and deliver**: write the main document and any companion documents, deliver them with `present`, and summarize key decisions, risks, and open questions in the closing response with links to each file.

## Quality rules

- Prefer existing repository modules, packages, and names over inventing parallel concepts.
- State exact paths, package names, operation names, and data types; avoid vague boxes and arrows.
- Do not overwrite an existing architecture description without the user's approval; choose a new slug or ask.
- Reply in the user's language.
