---
name: adr-writing
description: Write an architecture decision record capturing context, options considered, decision, consequences, status, and follow-up actions.
whenToUse: Use when the user makes or asks to document an architectural decision, technology choice, or trade-off that should remain reviewable over time.
---

# Architecture decision record

Record one significant decision with enough context that a future reader understands why it was made and what it costs. Use the fixed project layout and keep existing records immutable.

## Workflow

1. **Check the project environment** before writing: confirm the project working path or session workspace is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Ask the user to provide any missing or unusable resource instead of guessing. ADRs live under `docs/architecture/adr/`.
2. **Check existing records** in `docs/architecture/adr/` first: avoid duplicating an accepted decision, link related or superseded records, choose the next four-digit sequence number (`0001`, `0002`, ...), and never renumber or rewrite accepted records. A changed decision gets a new ADR that supersedes the old one.
3. **Confirm one decision**: the problem, the constraints, the options that were genuinely considered, and whether the decision is proposed, accepted, deprecated, or superseded. Ask only questions whose answers change the decision or consequences.
4. **Write the ADR** at `docs/architecture/adr/<nnnn>-<slug>.md` with:
   - **Title and status**: decision name, status, date, and supersedes or superseded-by links.
   - **Context**: forces at play, requirements, constraints, and evidence that motivate the decision.
   - **Decision**: the chosen option in present tense, with the exact boundaries and affected modules.
   - **Options considered**: each viable alternative with its strengths, weaknesses, and why it was not chosen.
   - **Consequences**: positive outcomes, negative trade-offs, risks, follow-up work, and migration or compatibility impact.
   - **References**: architecture description sections, interfaces, issues, and related ADRs.
5. **Update references**: link the ADR from the decisions section of the main architecture description when one exists, and update affected module or interface documents when the decision changes them.
6. **Save and deliver**: write the ADR, deliver it with `present`, and summarize the decision, main trade-offs, and follow-up actions in the closing response.

## Quality rules

- One ADR holds one decision.
- Record rejected options honestly; do not turn an ADR into a sales pitch for the chosen option.
- Keep the record concise and factual; link details instead of copying them.
- Reply in the user's language.
