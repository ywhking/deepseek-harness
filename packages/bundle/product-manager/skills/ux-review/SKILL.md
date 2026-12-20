---
name: ux-review
description: Review a prototype, screen flow, or PRD interaction design with usability heuristics and state/accessibility/responsive checks, reporting issues by severity and concrete fixes.
whenToUse: Use when the user asks for a UX review, usability critique, heuristic evaluation, or feedback on an interface prototype or flow.
---

# UX review

Evaluate an interface or flow against user goals and usability heuristics. Inspect the prototype files or description in context; do not claim to have reviewed screens you could not read.

## Workflow

1. **State the review basis**: what screens/flow were reviewed, target user and task, and any missing context.
2. **Walk the primary task** and key secondary paths. Check:
   - Information architecture and navigation clarity
   - Feedback, affordance, error prevention, and recovery
   - Empty, loading, success, error, disabled, and edge states
   - Form labels, validation, and required-field behavior
   - Accessibility basics: semantic structure, labels, focus order, keyboard use, contrast, touch targets
   - Responsive behavior and content overflow in narrow panes
   - Consistency with the product's visual language and terminology
3. **Report findings** grouped by severity (critical, major, minor) with location, observed issue, user impact, and a concrete recommendation. Do not inflate counts with speculative issues.
4. **Highlight strengths** worth keeping and list open questions or further validation needed.
5. **If asked to fix** the prototype, apply the fixes, keep the prototype self-contained per the `prototype` skill, and re-check changed states.

## Output

- Answer directly or write `docs/prd/<slug>-ux-review.md` and deliver with `present`.
- Cite screen/file locations so the team can act on each finding.
- Reply in the user's language.
