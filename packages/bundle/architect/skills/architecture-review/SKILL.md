---
name: architecture-review
description: Review an architecture design, architecture description, or code structure for modularity, coupling, scalability, reliability, security, testability, and risks, reporting findings by severity with concrete recommendations.
whenToUse: Use when the user asks for an architecture review, design critique, risk assessment, or a second opinion on a proposed or existing structure.
---

# Architecture review

Evaluate the architecture against its requirements and quality attributes. Base every finding on documents, files, or descriptions you actually read; never claim to have reviewed code or diagrams that were not available through your tools.

## Workflow

1. **State the review basis** before findings: what architecture documents, code paths, diagrams, and requirements were reviewed; what was out of reach; the target quality attributes; and assumptions.
2. **Check module structure**:
   - Modules have clear, cohesive responsibilities and explicit boundaries.
   - Dependencies follow the documented direction, with no unsupported cycles or layering violations.
   - Interfaces name owners and consumers, hide internal details, and define failure and compatibility behavior.
   - Shared state, ownership, and lifecycle responsibilities are explicit.
3. **Check system qualities** against the relevant criteria:
   - Scalability and performance: bottlenecks, contention, hot paths, and capacity assumptions.
   - Reliability and availability: failure modes, timeouts, retries, isolation, recovery, and degraded behavior.
   - Security: trust boundaries, authentication, authorization, input validation, secret handling, and least privilege.
   - Observability and operability: logs, metrics, tracing, health, configuration, deployment, and rollback.
   - Maintainability and testability: complexity, coupling, duplication, test seams, and dependency on hard-to-test infrastructure.
   - Simplicity: speculative abstractions, unnecessary layers, or missing separation where change is expected.
   - Alignment with requirements, constraints, and documented decisions.
4. **Report findings** grouped by severity (critical, major, minor): location, observed issue, evidence, impact, and a concrete recommendation. Do not inflate the list with speculative or stylistic items.
5. **Highlight strengths** worth preserving and list open questions or decisions that need an ADR.
6. **If asked to fix**, update the architecture documents and apply structural changes through the `code-structure-maintenance` skill, re-checking affected areas afterward.
7. **Save and deliver**: write `docs/architecture/<slug>-review.md`, deliver it with `present`, and summarize the most important findings and recommendations in the closing response.

## Quality rules

- Cite document and file locations so the team can act on each finding.
- Separate confirmed evidence from assumptions and unverified risks.
- Reply in the user's language.
