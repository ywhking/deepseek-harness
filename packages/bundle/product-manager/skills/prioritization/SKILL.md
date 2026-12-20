---
name: prioritization
description: Prioritize requirements or features with transparent RICE, ICE, Kano, MoSCoW, or WSJF scoring, showing inputs, assumptions, and a recommendation.
whenToUse: Use when the user asks what to build first, how to rank a backlog or roadmap, or how to compare competing requirements.
---

# Prioritization

Make trade-offs explicit and auditable. Read the requirement list, PRD, or feedback synthesis in context; ask only for scoring inputs that materially change the ranking, and otherwise state assumptions.

## Workflow

1. **Clarify the decision and constraints**: time horizon, capacity, dependencies, must-have commitments, and what "value" means for this product.
2. **Choose a method** that matches the decision:
   - RICE: Reach × Impact × Confidence ÷ Effort.
   - ICE: Impact × Confidence × Ease.
   - WSJF: Cost of Delay ÷ Job Size.
   - Kano: basic, performance, excitement, indifferent, reverse.
   - MoSCoW: must, should, could, won't.
3. **Build a table** with each item, scoring inputs, score/rank, key assumptions, and dependencies. Keep scores comparable and state rating scales.
4. **Sanity-check** for dependency order, strategic commitments, and low-confidence guesses; show a small sensitivity note for the top items.
5. **Recommend** a short ordered list with rationale and what would change the order.

## Output

- Answer directly for a small list; for a durable artifact write `docs/prd/<slug>-prioritization.md` and deliver with `present`.
- Do not hide subjective inputs in unexplained numbers; mark assumptions.
- Reply in the user's language.
