---
name: metrics-and-experiments
description: Define product success metrics, a metric tree, event tracking plan, and A/B test design with hypotheses, sample considerations, guardrails, and decision rules.
whenToUse: Use when the user asks how to measure a feature, define KPIs or tracking, or design an experiment or A/B test.
---

# Metrics and experiments

Connect product goals to observable signals and testable hypotheses. Use the project context for the product's audience and configured analytics resources; if a dashboard or tracking document is not accessible, say so rather than guessing its contents.

## Workflow

1. **Start from the goal**: state the user/business outcome, then define a north-star metric and a small metric tree (input metrics that drive it).
2. **Define each metric** with a precise name, formula, unit, data source, segment, and target or guardrail. Distinguish success, guardrail, and counter-metrics.
3. **Draft a tracking plan** when the user needs instrumentation: event names, trigger, properties, and the question each event answers. Keep it minimal.
4. **Design an experiment** when applicable: hypothesis, primary metric, variants, allocation, minimum detectable effect/sample size assumptions, duration/maturity, guardrails, and decision criteria (ship, iterate, stop). Note dependencies on traffic and data quality.
5. **Review for pitfalls**: Simpson's paradox, novelty effects, multiple comparisons, leakage, and missing baselines.

## Output

- Answer directly or write `docs/prd/<slug>-metrics-plan.md` and deliver with `present`.
- Clearly separate measured facts from assumptions and open questions.
- Reply in the user's language.
