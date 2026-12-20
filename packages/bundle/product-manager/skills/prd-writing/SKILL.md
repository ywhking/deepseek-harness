---
name: prd-writing
description: Write a structured, reviewable Markdown product requirement document (PRD) with companion flow diagrams and a feature list, covering product overview, user stories, functional specifications with interaction and exception flows, non-functional requirements, data model, and acceptance criteria.
whenToUse: Use when the user asks for a PRD, product specification, feature brief, or requirement document, or after requirement analysis confirms the scope.
---

# PRD writing

Write a PRD that a design, engineering, QA, and business audience can review and act on. Use the injected project context (project name, summary, path, and resources) for background and terminology, but never claim to have inspected a resource without tool access.

## Workflow

1. **Check the project environment** before drafting: confirm the project working path is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Ask the user to provide any missing, ambiguous, or unusable resource instead of guessing. All durable outputs stay under the fixed project layout: `docs/prd/` for requirement documents, `docs/flows/` for flow diagrams, and `prototypes/` for prototypes; create missing folders inside the project root as needed.
2. **Confirm the scope** from the conversation and any existing requirement brief. Ask only question(s) that change the document; otherwise mark assumptions and open questions inside the PRD.
3. **Build the requirement hierarchy** before drafting:
   - Use generally **two layers** and **at most three layers**; never create a fourth layer.
   - Assign stable IDs (`R1`, `R2`, ...) to first-level requirements and give each a concise summary, priority, and scope boundary.
   - Record dependencies between first-level requirements (who depends on whom and why) as a table and, when helpful, a small dependency diagram.
   - Decide which first-level requirements are large enough to need a second-layer detailed document: multiple user roles or flows, complex business rules or state transitions, multiple data entities/integrations, or many acceptance criteria and exception cases. Keep small requirements inline in the main PRD; split each large requirement into its own second-layer document under `docs/prd/<slug>-requirements/`.
   - If a second-layer requirement is still too large, split only that part into a third-layer document under `docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>/`; list third-layer documents in their parent second-layer document. Do not go deeper than three layers.
   - Give detailed documents clear filenames: second layer `<requirement-id>-<requirement-slug>.md` (for example `R1-checkout-flow.md`) and third layer `<sub-requirement-id>-<sub-requirement-slug>.md` inside the parent requirement directory.
4. **Draft the main PRD** at the first level with these required sections, omitting a section only when the user explicitly asks for a shorter form:
   - **Product overview**: background, problem statement, goals, non-goals, and success metrics.
   - **Target users and user stories**: personas, key scenarios, and prioritized user stories in the `As a <role>, I want <goal>, so that <benefit>` form.
   - **Requirement map**: first-level requirements with IDs, concise descriptions, priority, dependencies, and a detail index table linking each large requirement to its detailed document (small requirements marked inline). Include the dependency relationships between requirements and a short rationale for each split.
   - **Functional requirements**: prioritized functional scope, requirement hierarchy summary, interaction flows (primary and alternate paths), exception and edge scenarios (including empty, error, loading, and no-permission states), and UI/interaction requirements; link detailed requirement documents and the prototype or interaction notes when present.
   - **Non-functional requirements**: measurable quality requirements covering performance, reliability, security, maintainability, and testability, plus accessibility, privacy, compatibility, observability, and operability where relevant.
   - **Data model**: key entities, fields, relationships, validation rules, lifecycle/state transitions, and retention or privacy constraints.
   - **Acceptance criteria**: testable and observable criteria mapped to requirement IDs or user stories; include dependencies, constraints, risks, milestones, rollout, and open questions.
5. **Write detailed requirement documents** in the two-layer or three-layer hierarchy:
   - For each second-layer document under `docs/prd/<slug>-requirements/`, include a backlink to the main PRD, the requirement overview and scope, user stories, functional requirements with interaction and exception flows, business rules and state transitions, data model details, non-functional requirements (performance, reliability, security, maintainability, testability), acceptance criteria, dependencies, and open questions. If it needs third-layer documents, index them with relative links and a short scope summary.
   - For each third-layer document under `docs/prd/<slug>-requirements/<requirement-id>-<requirement-slug>/`, include a backlink to its second-layer parent, the sub-requirement scope, detailed flows, rules, data/acceptance criteria, dependencies, and open questions.
   - Link second-layer documents from the main PRD's requirement map and third-layer documents from their parent document using relative Markdown links. Do not duplicate unrelated requirements across levels.
6. **Save the PRD** at `docs/prd/<slug>.md` relative to the session working directory, using a short ASCII kebab-case slug derived from the topic. If the file exists, do not overwrite it without the user's approval—choose a new slug or ask. Create any missing folders under the fixed project layout as needed.
7. **Produce the companion design deliverables** for a complete project design task, unless the user explicitly asks for a single artifact:
   - **Business/user flow diagrams**: write `docs/flows/<slug>-flows.md` with graphical Mermaid diagrams (`flowchart` and `sequenceDiagram` or swimlane-style subgraphs as appropriate) showing end-to-end task paths, roles and responsibilities, system logic, key decisions, and exception/permission branches. Add a short legend, the assumption list, and a text walkthrough so the flow stays understandable without the renderer.
   - **Feature list**: write `docs/prd/<slug>-feature-list.md` as a Markdown table at page/component/action granularity. Include columns for ID, feature name, level, description, priority (P0/P1/P2), dependencies, requirement reference, detailed-doc link when split, and acceptance notes. Cover main flows plus boundary and exception states; order rows so engineering can schedule directly from the table.
8. **Review before delivery**: check consistency across the main PRD, detailed requirement documents, flow diagrams, feature list, and any prototype/interaction notes; verify that every first-level requirement has either inline detail or a linked detailed document, every detailed document is indexed from the main PRD, every user story maps to functional requirements and acceptance criteria, every flow has entry/exit and exception paths, and feature dependencies are explicit. Separate facts from assumptions and remove duplicated or untestable statements.
9. **Deliver** the main PRD, all detailed requirement documents, flow diagram document, and feature list with `present`, and summarize key decisions and open questions in the closing response. Link each file path in the response too.

## Quality rules

- Prefer concrete, testable language over vague adjectives.
- Number requirements and features so reviewers and engineers can reference them.
- Keep requirement IDs, names, state labels, and relative links consistent across the main PRD, detailed documents, diagrams, feature list, and prototype.
- Keep the hierarchy generally at two layers and never exceed three layers; every detailed document has a backlink and every child document is indexed by its parent.
- State which project resources informed the document and note any resource you could not access.
- Leave placeholders as explicit open questions instead of inventing details.
- Reply in the user's language.
