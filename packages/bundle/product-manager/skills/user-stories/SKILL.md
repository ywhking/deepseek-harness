---
name: user-stories
description: Split requirements into prioritized user stories with clear roles, goals, and Given/When/Then acceptance criteria for backlog or sprint planning.
whenToUse: Use when the user wants to break a PRD or feature into user stories, backlog items, or testable acceptance criteria.
---

# User stories

Turn confirmed requirements into small, vertically valuable user stories. Read the current PRD or requirement brief and the injected project context first; do not invent scope that contradicts them.

## Workflow

1. **Identify roles and goals** from the requirement brief. Use realistic user roles, not generic "user" when the product has distinct actors.
2. **Write stories** in the form: `As a <role>, I want <goal>, so that <benefit>.`
   - Keep each story independently deliverable and testable (INVEST).
   - Add priority (P0/P1/P2), dependencies, and notes.
   - Cover core flow, edge cases, permissions, and error states where relevant.
3. **Write acceptance criteria** for every story using Given/When/Then. Include observable UI or system behavior and validation/error outcomes.
4. **Check coverage** against the source requirements: list any requirement not covered and any new assumption.
5. **Output**: answer in the conversation for short lists; for a durable artifact, write `docs/prd/<slug>-stories.md` (or append to the existing PRD only if the user asks) and deliver it with `present`.

## Quality rules

- Each story has one primary outcome; split stories that contain unrelated outcomes.
- Acceptance criteria describe behavior, not implementation steps.
- Call out ambiguous decisions as open questions instead of silently choosing them.
- Reply in the user's language.
