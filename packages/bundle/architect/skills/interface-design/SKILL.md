---
name: interface-design
description: Specify module interfaces and contracts covering public operations, input and output data, events, errors, lifecycle, and compatibility rules.
whenToUse: Use when the user asks to define module APIs, inter-module contracts, events, error models, or versioning and compatibility rules.
---

# Interface design

Make each module boundary precise enough that providers and consumers can work independently. Read the architecture description and existing types or code first; do not invent a contract that contradicts the implementation without labelling it as a proposed change.

## Workflow

1. **Check the project environment** before designing: confirm the project working path or session workspace is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Ask the user to provide any missing or unusable resource instead of guessing. Durable outputs stay under `docs/architecture/`.
2. **Identify the interface**: owning module, name, purpose, consumers, provider, and whether it is a synchronous operation, asynchronous message or event, data contract, or configuration surface.
3. **Specify the behavior** for each interface:
   - **Operations**: signature, parameters, return value, preconditions, postconditions, idempotency, ordering, concurrency, timeout, and cancellation behavior.
   - **Data**: input and output types, units, optionality, validation rules at untrusted boundaries, and lifecycle or ownership of mutable data.
   - **Errors**: failure modes, error types or codes, retryability, partial-failure semantics, and what callers must handle.
   - **Events and messages**: name, payload, ordering, delivery guarantees, duplicate handling, and versioning.
   - **State and lifecycle**: initialization, readiness, shutdown, resource ownership, and cleanup responsibilities.
   - **Compatibility**: versioning scheme, additive versus breaking changes, deprecation policy, and supported migration path.
4. **Respect module boundaries**: expose only what consumers need; keep internal types and implementation details private; do not make consumers depend on another module's storage or internal state. Prefer the repository's existing type and error conventions.
5. **Provide concrete definitions** where they remove ambiguity: TypeScript type declarations, schema fields, or request and response examples. Link the source files and type names that own the definitions.
6. **Review with consumers**: check every operation has a caller or an intended use, every error path has an expected handling rule, and every consumer listed in the architecture document is covered. Record unresolved decisions as open questions or propose an ADR.
7. **Save and deliver**: write `docs/architecture/<slug>-interfaces.md`, update the interface section of the main architecture description when one exists, deliver the file with `present`, and summarize the most important contracts and compatibility risks in the closing response.

## Quality rules

- Name owning modules and consumers explicitly for every interface.
- State failure, validation, timing, and compatibility behavior, not just the happy path.
- Do not claim to have inspected code you could not read with the available tools.
- Reply in the user's language.
