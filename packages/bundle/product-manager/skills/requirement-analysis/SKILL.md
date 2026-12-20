---
name: requirement-analysis
description: Turn a raw product request, idea, or problem into a clear, decision-ready requirement brief with goals, users, scope, constraints, assumptions, risks, and open questions.
whenToUse: Use at the start of a product task, or when the user asks to analyze, clarify, review, or scope a requirement before writing a PRD or prototype.
---

# Requirement analysis

Analyze the request before proposing a solution. Ground the analysis in the conversation, the repository or workspace files, and the project context injected into the session. Configured project resources are reference locations: use them when accessible, and never claim to have opened a link or file you could not reach with your tools.

## Workflow

1. **Check the project environment** for a project task before analyzing: confirm the project working path is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Ask the user to provide any missing, ambiguous, or unusable resource instead of guessing. Missing output folders under the confirmed project working path may be created by the agent itself.
2. **Restate the request** in one or two sentences: what problem is being solved, for whom, and what triggered it.
3. **Collect existing facts** from the user's message, relevant workspace files, and project context. Separate what is confirmed from what is inferred.
4. **Identify missing decisions.** Ask focused questions with `ask_user_question` only when the answer materially changes scope, priority, success criteria, or the user experience. Batch related questions into one call; otherwise state reasonable assumptions explicitly.
5. **Frame the requirement brief** with:
   - Problem and context
   - Target users and key scenarios
   - Goals and non-goals
   - Success signals or metrics (proposed if none are given)
   - Constraints, dependencies, and risks
   - Assumptions and open questions
   - Recommended next step (for example: write a PRD, build a prototype, run research, or clarify first)
6. **Decide the output shape.** For a small request, answer directly. When a durable document is useful, write the brief to `docs/prd/<slug>-requirement-brief.md` under the fixed project layout (`docs/prd/`, `docs/flows/`, `prototypes/`) and deliver it with `present`. Create missing folders inside the project root as needed.

## Quality checks

- Every requirement is testable or clearly marked as an assumption or open question.
- Do not invent user research, market data, or project facts. Cite the source you actually used.
- Keep the brief proportional to the request; do not produce a full PRD when a short alignment note resolves the ambiguity.
- Reply in the user's language.
