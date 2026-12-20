---
name: dependency-analysis
description: Map module dependencies from code and build metadata, detect cycles and layering violations, define allowed dependency rules, and visualize the dependency graph.
whenToUse: Use when the user asks for a dependency graph, module dependency rules, cycle detection, layering, coupling analysis, or which modules depend on which.
---

# Dependency analysis

Derive dependencies from actual sources and manifests, then turn them into explicit, reviewable rules. Do not guess an import graph: inspect the repository, manifests, and configuration with the available tools, and state any area you could not inspect.

## Workflow

1. **Check the project environment** before analyzing: confirm the project working path or session workspace is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Ask the user to provide any missing or unusable resource instead of guessing. Durable outputs stay under `docs/architecture/`.
2. **Gather dependency evidence** from the actual repository: source imports, package or workspace dependency manifests, build and bundler configuration, module registration, service injection, and runtime calls. Record the files or commands used as evidence and any gaps.
3. **Normalize the graph**:
   - Group edges by module or package, and label each edge by kind: runtime, build-time, test-only, development-only, or external.
   - Distinguish direct from transitive dependencies and note fan-in and fan-out for key modules.
   - Keep generated or vendored code separate from owned modules.
4. **Analyze the graph** for problems: dependency cycles, layering or direction violations, unstable dependencies where a lower module depends on a higher one, reach-ins into another module's internals, shared mutable state, and high-coupling hubs. Report each with evidence.
5. **Define dependency rules** as a table: source module or layer, target module or layer, allowed or forbidden, and rationale. State the intended direction, cycle policy, and any sanctioned exceptions with an expiry or owner.
6. **Visualize** the result: a Mermaid `flowchart` for module dependencies; show direction clearly and avoid a single unreadable hairball when the graph is large by grouping modules or splitting by level. Include a short legend and a summary of counts and cycles.
7. **Recommend remediations** where violations exist: invert or extract an interface, move shared code to a lower module, split a module, or formally record an exception. Link affected architecture documents and ADRs.
8. **Save and deliver**: write `docs/architecture/<slug>-dependencies.md`, update the dependency section of the main architecture description when one exists, deliver the file with `present`, and summarize cycles, violations, and rules in the closing response.

## Quality rules

- Every edge in the report references real evidence from the repository or configuration.
- Rules are concrete and checkable: name the modules and the direction, not general advice.
- Never claim a clean graph when parts of the repository could not be inspected.
- Reply in the user's language.
