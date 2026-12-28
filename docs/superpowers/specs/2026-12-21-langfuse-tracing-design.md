# Langfuse Tracing Design

Date: 2026-12-21 · Status: Proposed

## 1. Intent

Add opt-in tracing to DeepSeek Harness with Langfuse, following Langfuse's tracing best practices. A deployment mounts one new Cordis plugin in a profile and supplies Langfuse project credentials; every agent turn then appears in Langfuse as a trace containing the turn input and output, one `generation` per model attempt with its full model-visible context, reasoning, tool calls, token usage and failures, one `tool` observation per tool call, nested `agent` observations for delegated subagents, and separate traces for auxiliary model calls. Turns from one DSH session tree share a Langfuse session. The plugin is opt-in: no shipped profile selects it, and nothing is sent until it is mounted with credentials.

The user chose instrumentation at the harness's existing extension points (`llm/stream`, Session events, subagent events, and the tool execution and result watermarks/events) over reconstructing traces from the Session log or routing model traffic through the Langfuse AI Gateway.

## 2. Goals

- Ship a new opt-in plugin bundle package `@deepseek-ai/dsh-langfuse` under `packages/telemetry/langfuse/`. It declares `dsh.bundle.patch` with a `cordis.patch.yml` that inserts one `langfuse` row, so a profile can mount it through a patch or install it as a bundle. Its default row config reads `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_BASE_URL` (default `https://cloud.langfuse.com`), `LANGFUSE_TRACING_ENVIRONMENT`, and `LANGFUSE_RELEASE`.
- Use the Langfuse JS/TS SDK v6 at exact version 6.2.0 (`@langfuse/tracing`, `@langfuse/otel`, `@langfuse/core`) with an isolated OpenTelemetry tracer provider and `LangfuseSpanProcessor`. Use OpenTelemetry packages on the repository's coordinated release train (2.11.0 core/sdk packages and 0.222.0 exporter packages) that satisfy the SDK's peer ranges.
- One trace per turn, with a root `agent` observation. Each model attempt — including retries, failed attempts, compaction, auto-review, title generation, and timeline reports — becomes a `generation` observation. Each model-requested tool call becomes a `tool` observation under the turn's agent observation, as a sibling of the generation that requested it.
- In-process subagent children are typed as `agent` observations nested under the parent turn observation, named with their distinct agent path, and not duplicated as dispatch tool observations. External subagent executions become one `agent` observation with the prompt input and terminal output when they can be traced at the activation lifecycle.
- Attach Langfuse `session.id`, optional `user.id`, environment and release, and turn-level context metadata (provider, model route, agent identity, session lineage, cwd, preset) so Langfuse sessions, users, filters, cost tracking and the agent graph work.
- Offer configuration for masking and optional truncation of captured content, and keep media upload disabled by default.
- Never alter agent, session, model-stream, or tool behavior. Instrumentation failures stay local and cannot fail a turn, drop a chunk, change a result, or write Session events. Disposal flushes and shuts down the Langfuse exporter within a configured deadline without blocking or failing application teardown.
- Deliver unit tests, a real Loader composition test with a local capture endpoint, bilingual package and group documentation, product-package classification, generated config documentation, and an end-to-end self-audit against `langfuse-lite` and the current Langfuse best-practices page.

## 3. Non-goals

- No changes to shipped profile templates, `OPTIONAL_BUNDLES`, the on-demand or connector bundle catalogs, Plugin Manager UI cards, or bundled icons or locale display metadata. The package is installed or patched into a profile explicitly.
- No changes to the agent loop, Session format, persistence types, provider adapters, the existing `session-telemetry` seam, or existing OTel log channels. No new Session event or model-visible input is introduced.
- No Langfuse scores, evaluators, datasets, experiments, prompt management, dashboards, or project provisioning. Only tracing observations are emitted.
- No replay or backfill of stored Sessions or of turns and calls that started before the plugin mounted or after it disposed. Tracing starts with work begun while the plugin is mounted.
- No Langfuse AI Gateway routing, provider credential changes, or multi-project routing; one configured plugin targets one Langfuse project.
- No durable spool, outbox, or delivery guarantee beyond the Langfuse SDK's in-memory batching and the bounded shutdown drain.
- No upload of raw image or file bytes by default. Media extraction through the Langfuse processor is off unless explicitly enabled.

## 4. Approaches considered

- **Chosen: instrument existing extension points.** Wrap `llm/stream` for exact request and stream fidelity, consume `session/event` and Session lifecycle events for turns and tool calls, correlate subagent activations and child Sessions for nesting, and use the tool execution waterfall only for execution context and program-internal calls. The Langfuse SDK owns span representation, batching, transport, and masking. This keeps the loop unchanged and observes exactly what the provider received and what the harness recorded.
- **Rejected: reconstruct traces from the durable Session log only.** The log records conversation attempts and tool calls, but auxiliary model calls such as auto-review, title generation, and timeline reports never enter it; request reconstruction from logged headers loses exact projections; and the existing `session-telemetry` seam accepts one backend per process and is feedback-gated log upload, so reusing it would change an unrelated policy.
- **Rejected: Langfuse AI Gateway.** It captures only model HTTP calls and cost; it cannot represent turns, tool observations, subagents, session structure, or harness metadata, and it replaces provider connection credentials.
- **Rejected: add tracing events to the agent loop.** That couples observability to the core loop and creates new durable or live events where the existing extension points already suffice.
- **Rejected: export existing OTel log records to Langfuse.** Those are feedback-authorized Session-log records, not spans; they carry neither the trace tree nor observation types and would conflate two different disclosure policies.

## 5. Design

### 5.1 Package, activation, and composition

Create `packages/telemetry/langfuse/` as `@deepseek-ai/dsh-langfuse` at the workspace version, following the repository package conventions (ESM, strict TypeScript, README pair and translation sidecar, package-level tests, tsconfig references, aggregate registration, and product-package classification). The manifest declares `dsh.bundle.patch: ./cordis.patch.yml`. The patch inserts one row:

```yaml
- insert:
    - id: langfuse
      name: '@deepseek-ai/dsh-langfuse'
      config:
        publicKey: !!js process.env.LANGFUSE_PUBLIC_KEY
        secretKey: !!js process.env.LANGFUSE_SECRET_KEY
        baseUrl: !!js process.env.LANGFUSE_BASE_URL ?? 'https://cloud.langfuse.com'
        environment: !!js process.env.LANGFUSE_TRACING_ENVIRONMENT
        release: !!js process.env.LANGFUSE_RELEASE
```

A profile mounts it through its patch or by installing this bundle with the repository's plugin command. Because the plugin is opt-in and not reachable from default profiles, add a justified `optional` entry to `PRODUCT_PACKAGE_POLICY`; do not add it to shipped profile templates or bundle lists. Missing or empty credentials fail plugin load with an error naming the missing config field; disabling the row or not mounting the plugin is the off switch.

The package depends on `@langfuse/tracing`, `@langfuse/otel`, and `@langfuse/core` at 6.2.0 and on the matching `@opentelemetry/api`, `@opentelemetry/core`, `@opentelemetry/resources`, `@opentelemetry/sdk-trace-node`, `@opentelemetry/sdk-trace-base`, `@opentelemetry/exporter-trace-otlp-http`, and `@opentelemetry/otlp-exporter-base` versions needed by the SDK's peer dependencies. Harness dependencies are peer dependencies on the installed packages it imports (`dsh-session`, `dsh-agent`, `dsh-llm`, `dsh-subagent`, `dsh-tools`, `@deepseek-ai/cordis`), plus workspace dependencies such as `dsh-brand`, `dsh-anonymous-user-id` if used for an optional default identity, and value helpers.

### 5.2 Configuration

The plugin's validated Config exposes these deployment choices:

| Field | Default | Meaning |
|---|---|---|
| `publicKey`, `secretKey` | required, non-empty | Langfuse project API keys |
| `baseUrl` | `https://cloud.langfuse.com` | Langfuse or self-hosted v4 base URL; must be HTTP(S), trailing slashes normalized |
| `environment` | omitted | Langfuse environment label (the bundle patch reads `LANGFUSE_TRACING_ENVIRONMENT`) |
| `release` | omitted | Langfuse release label (the bundle patch reads `LANGFUSE_RELEASE`) |
| `userId` | omitted | Value attached as Langfuse `user.id` on observations when set |
| `flushAt` | `512` | Maximum spans per export batch |
| `flushIntervalSeconds` | `5` | Delay before exporting a partial batch |
| `requestTimeoutSeconds` | `5` | Exporter HTTP timeout |
| `shutdownTimeoutMillis` | `5000` | Outer deadline for draining queued spans during disposal |
| `maskPatterns` | `[]` | Regular-expression sources applied to strings in captured input, output, and metadata |
| `maskReplacement` | `[REDACTED]` | Replacement text for matches of `maskPatterns` |
| `maxChars` | omitted | Optional per-string limit in captured content; omission captures full strings |
| `mediaUploadEnabled` | `false` | Whether the Langfuse processor may extract and upload base64 media data URIs |

Invalid values fail at load: non-positive batch, interval, timeout, or deadline values; a non-HTTP(S) `baseUrl`; empty identity labels; a non-compiling regular expression (named in the error); and a non-positive `maxChars`. Config values are the only source of deployment settings; the plugin does not read ambient `LANGFUSE_*` variables itself, and the bundle patch supplies only the explicit mappings above.

### 5.3 SDK setup, lifecycle, and ownership

The plugin owns one isolated OpenTelemetry tracer provider configured with a `LangfuseSpanProcessor` and resource attributes `service.name: deepseek-harness` and the package's version. It registers that provider through `setLangfuseTracerProvider` and never sets the global OTel tracer provider, installs a global context manager, or uses `propagateAttributes`; observations are created with `startObservation(name, attributes, { asType, parentSpanContext, startTime })` from `@langfuse/tracing`, with explicit parent span contexts. Trace-level attributes (`LangfuseOtelSpanAttributes.TRACE_SESSION_ID`, `TRACE_USER_ID`, `TRACE_NAME`) are written directly onto each observation's OTel span so every observation carries Langfuse correlation attributes. Child observations explicitly clear Langfuse's internal app-root marker so a late child span is not classified as a trace root after its parent ended.

The provider and processor are created when the plugin loads and exist for its fiber lifetime. Disposal ends all open observations with a warning status, awaits provider shutdown raced against `shutdownTimeoutMillis` (warning without throwing on expiry or failure), clears the isolated provider, and releases all listeners. `session/disposed` closes that session's open observations and deletes its state so long-lived processes retain no per-session entries after disposal. Only one instance may own the process-wide isolated provider slot; duplicate mounting is rejected rather than allowing two providers to overwrite each other.

Every listener and wrapper is contained. Instrumentation failures are logged as warnings and never escape into the caller. The `llm/stream` and `tools/execute` wrappers always call `next()`, yield chunks unchanged, never replace signals, and rethrow consumer-visible errors unchanged. The plugin does not append Session events, modify messages, or change tool outcomes.

### 5.4 Trace model

All observation names are stable identifiers used as Langfuse query and evaluator targets.

#### Sessions and users

Every observation carries `session.id` equal to the root DSH Session id of its subagent tree when that root is known, otherwise its own Session id. Root lineage follows `SessionHeader.parentSession` only through Sessions whose header `origin` is `subagent`, combined with parent-owned `subagent/catalog` events. Side conversations (`origin: 'side'`) and historical ordinary forks that retain `parentSession` without the subagent origin use their own Session id as `session.id` and are not treated as delegated work; when present, their `parentSession` stays visible only in metadata as `parent_session_id`. The observation's own Session id is always present in metadata as `session_id`. When config `userId` is set, every observation also carries `user.id`.

#### Turns (one trace per turn)

A root `agent` observation opens at `turn/start`, closes at `turn/end`, and is also closed with a warning when its Session is disposed or the plugin unloads. Its name, also set as `langfuse.trace.name`, is `agent-turn` for every Session that is not a subagent child (including top-level Sessions, side conversations, and historical forks) and `subagent-turn:<agentPath>` for a subagent child Session (falling back to `subagent-turn` when no distinct name is known).

- Input is the turn-opening user-role messages admitted to the first step, converted as role-labeled messages. The loop's `runtime-context` snapshot messages are excluded because they repeat in every generation input. Human prompts, parent agent messages, and turn-starting notices remain.
- Output is the turn's last committed `assistant/message` converted with the assistant formatter: text content, thinking blocks, and requested tool calls. A turn with no assistant message has no output; an interrupted assistant message keeps its streamed prefix.
- Turn-end reasons map to observation level and status message: `completed` is default; `error` is `ERROR` with the failure message and code; `aborted`, `blocked`, `max-tokens`, `interrupted`, and `forked` are `WARNING` with a concise reason description; an unrecognized merged reason is `WARNING` with the reason kind in metadata rather than an error.
- Metadata carries `turn`, `session_id`, `agent_name`, and when present `parent_session_id`, `origin`, `delegation_depth`, `agent_path`, `agent_preset`, and `cwd`. Request-level provider and model are on generations; model.parameters are on generations.

#### Generations (model attempts)

Every `llm/stream` invocation creates one `generation` observation. Retries are separate attempts with separate generations; `assistant/attempt` Session events are not traced again because the wrapped stream already represents the attempt.

- Name is `generate-response` when `options.purpose` is absent, and `generate-<purpose>` otherwise (`generate-compaction`, `generate-auto-review`, `generate-session-title`, `generate-timeline-report`, or another merged purpose string). Names exclude model names and run-specific values.
- Parent is the active turn root observation for `options.sessionId` (or the current initiator's Session when `sessionId` is absent). When no turn is open — for example title generation or a timeline report after the turn — the generation is the root observation of its own trace, named `generate-response` or `generate-<purpose>` and setting `langfuse.trace.name` to that same name, retaining `session.id` when a Session is known.
- `model` is `options.model`. Metadata carries `provider`, `purpose`, `reasoningEffort`, `temperature`, `maxTokens`, `stop`, and the full tool declarations from `options.tools` when present. Per-Session turn state from `turn/start`, `step/start`, and `step/end` supplies `turn` and `step` whenever a turn or step is open. `attempt` is the ordinal of conversation calls (calls without `purpose`) within the open step, starting at 1 and resetting at each `step/start`; auxiliary calls inside an open step carry `turn` and `step` but no `attempt`, and calls with no open turn or step omit all three keys.
- Input is the request messages from `options.messages`, with `options.system` prepended as a system message when present. Conversion follows the Langfuse message format used by Langfuse's coding-agent plugins: OpenAI-style roles and tool messages, assistant `thinking` arrays for reasoning blocks, and assistant `tool_calls` entries with id, name, and raw arguments. Tool addition and removal blocks in developer messages become system-role text naming the added or removed tools.
- Output is the assistant message assembled from the stream: text, thinking blocks, and tool calls. Completed streams use `BlockAssembler.blocks()`; aborted or thrown streams use the safe partial prefix from `interruptedBlocks()`. Thrown errors are recorded and rethrown unchanged.
- Token usage maps the adapter's disjoint `TokenUsage` counts to Langfuse `usageDetails` keys `input`, `output`, `reasoning`, `cache_read`, `cache_write`, and `total`. The provider's `totalTokens` is preserved when present; otherwise total is the sum of reported counts. Usage is attached when the adapter reported it.
- `completionStartTime` is the arrival time of the first streamed chunk.
- Finish reasons map to level: `error` is `ERROR` with failure message, code, HTTP status, and provider request id in metadata; `aborted` and `max-tokens` are `WARNING`; `stop` and `tool-calls` are default. Unrecognized merged finish kinds are default with the kind in metadata. Stream errors and thrown exceptions are `ERROR` with the error message.
- Auxiliary calls with an open turn (compaction, auto-review) nest under that turn's root observation. Calls without an open turn become standalone root-generation traces.

#### Tool calls

A model-requested call recorded as `tool/call` and `tool/result` becomes one `tool` observation named with the tool's name, a child of the turn's root `agent` observation and therefore a sibling of the generation that requested it rather than a child of that generation.

- The plugin records call state at `tool/call` and materializes the observation when the call settles or is closed without a result, or when an enclosing tool observation materializes. Observation start time is the `tool/call` timestamp and end time is the `tool/result` timestamp (or the closure time), so deferring materialization preserves exact timing and lets a subagent dispatch suppress its tool observation without producing an unfinished span. Missing results caused by turn end, Session disposal, or plugin disposal close the observation with `WARNING` or `ERROR` and a status message.
- Input is the parsed arguments value when `tool/call.arguments` parses as JSON, otherwise the raw argument string. Output is the result content blocks formatted like user content, including text and non-text placeholders.
- `tool/result.isError` sets level `ERROR` and the failure reason or result text as status message; metadata carries `call_id`, `turn`, `step`, and error `name`/`code`/`reason` when present.

Program-internal tool executions (PTC calls whose execution has an enclosing program execution) are observed through the tool execution and result events and nested under the enclosing tool observation such as `run_code`. Model-direct executions are not duplicated from that path. Correlation comes from the execution's parent token and root call identity; deferred placement uses recorded start and end times so children appear under the enclosing observation when it materializes.

#### Subagents

Parent linkage comes from the parent Session's `subagent/catalog` event (child Session id, catalog name, and mode), the child Session header (`parentSession`, `origin`, `delegationDepth`), and the `subagent/start` / `subagent/end` lifecycle pair (run id, provider, local flag, stop reason, last assistant message). The agent path is the parent agent's path plus the child's catalog name, with a Session-id fallback for unnamed historical catalog rows.

- Each subagent activation records the parent turn root observation active when that activation starts. A local child Session's turns are root `agent` observations named `subagent-turn:<agentPath>`, created with that activation's recorded parent turn span context as their parent. Every turn belonging to the same activation uses the same parent context even when the parent turn ends before the child finishes, so they appear inside the parent trace as children of the parent turn's `agent` observation, siblings of the parent generation and tools, and contain the child's own generations and tools. When no parent turn was active at activation, the child turn starts its own trace. A later cold-resumed activation triggered by messaging records the parent turn active at that continuation.
- Subagent activation correlation uses a plugin-owned AsyncLocalStorage scope around `tools/execute` that identifies the enclosing tool execution (Session, call id, and input). A dispatch tool call suppresses its `tool` observation only when the correlated activation created a new child: the child Session was created or its `subagent/catalog` entry was appended within that same tool execution. Continuations and cold resumes of an already-cataloged child, such as a `send_message` call that restores a resident child, keep their own `tool` observation and still emit the child agent observation. When correlation fails, the tool call keeps its `tool` observation as the fallback. Correlation metadata carries the subagent run, provider, name and depth.
- External subagent providers (`local: false`) have no child Session. Their activation creates one `agent` observation named `subagent-run:<agentPath>` (falling back to `subagent-run`) under the parent turn observation, with the correlated dispatch input as input, `lastAssistantMessage` and stop reason from `subagent/end` as output and status, and the activation metadata. Its tool call is suppressed under the same fresh-child correlation rule as local activations.
- All turns in a subagent tree share the root Session's Langfuse session id so the Sessions view groups root and delegated work; metadata distinguishes each agent and Session.

#### Message and block conversion

Langfuse message arrays use the format accepted for Langfuse agent plugins: `system`, `user`, `assistant`, and `tool` roles; assistant messages carry `content`, `thinking: [{ type: 'thinking', content }]`, and `tool_calls: [{ id, name, arguments }]`; tool messages carry `tool_call_id` and `content`. User and tool content blocks convert text blocks to `{ type: 'text', text }`; image and file blocks become text placeholders containing the block type and attachment identity or metadata without raw bytes; unknown merged block types become placeholders naming the block type. Developer tool-operation blocks become system-role text. `RequestUserInput` converts as a user message.

#### Observation metadata and attribute application

Trace-level correlation uses Langfuse's OTel attribute names: `session.id`, `user.id` when configured, and `langfuse.trace.name` on the root observation. Observation attributes use the SDK's typed update methods: input, output, metadata, level, statusMessage, model, modelParameters, usageDetails, and completionStartTime. Environment and release are set through the span processor so every observation inherits them. Metadata keys used for filtering are stable and lowercase snake case (`turn`, `step`, `attempt`, `purpose`, `provider`, `session_id`, `parent_session_id`, `delegation_depth`, `origin`, `agent_name`, `agent_path`, `agent_preset`, `cwd`, `call_id`, `finish_reason`, `error_code`, `tools`, `subagent_run_id`, `subagent_provider`, `subagent_local`).

### 5.5 Content, privacy, and masking

Tracing sends prompts, system instructions, model output and reasoning, tool schemas, tool arguments, and tool results to the configured Langfuse URL. The package README states this plainly and treats mounting the plugin as the operator's disclosure decision; there is no feedback-style authorization dialog, and the canonical Session log is never modified.

- Masking runs in the `LangfuseSpanProcessor` mask hook before export. With `maskPatterns` or `maxChars` configured, the hook parses JSON-encoded input/output attributes when possible, recursively processes decoded object metadata values and JSON values, replaces every match of every compiled pattern with `maskReplacement`, and truncates leaf strings longer than `maxChars` with a trailing truncation marker. Strings that do not parse as JSON are processed as strings. Without patterns or truncation, no mask hook runs.
- Raw image and file bytes are never copied into observations; placeholders identify attachments only. `mediaUploadEnabled` defaults to `false` so data URIs present in tool output are not uploaded as Langfuse media; enabling it delegates media handling to the Langfuse processor.
- Config credentials stay in memory, are absent from captured content and logs, and are used only by the Langfuse processor and its exporter.
- Truncation and masking apply before export to the copied observation attributes; Session data, model requests, and tool results remain unchanged.

### 5.6 Failure behavior, ordering, and limits

- The turn root observation is created synchronously on `turn/start`; tool observations record call state on `tool/call` and materialize with backdated start and end times when their outcome or enclosing observation is known; generation observations start when the stream wrapper is iterated and end when the stream settles or throws. Parent span contexts are captured at creation and children may materialize later with recorded timestamps; when no parent observation is available a standalone root is created instead.
- Errors thrown while creating or updating observations are contained with a warning. A failure to instrument a model stream never prevents `next()` from producing chunks; the wrapper falls back to passing the downstream stream through unchanged. Callbacks on Session events are already contained by the Session store, and the plugin additionally catches its own errors.
- Events that do not match an open turn or call (for example after hot reload) become standalone traces only for model calls; orphan Session events are ignored rather than fabricating turns. Stored history and in-progress turns at mount time are not replayed.
- Delivery is best effort. The Langfuse batch processor owns retries and transport; network failures, a full queue, and process termination can lose queued observations. Disposal drains within `shutdownTimeoutMillis` and reports possible loss with a warning. No durable store is added.
- Concurrent Sessions and subagents each own separate state maps keyed by Session identity; no module-global current-session state is introduced.

### 5.7 Testing and verification

- Unit tests cover config validation and normalization, message and block conversion (including reasoning, tool calls, developer tool changes, unknown blocks, and non-text placeholders), usage mapping, masking and truncation, agent path and root-session resolution (including side conversations and legacy forks), turn-end and finish-reason level mapping, generation turn/step/attempt attribution, fresh-delegation versus continuation correlation, and the contained failure paths. Every file under `packages/telemetry/langfuse/src` meets the repository's per-file coverage requirement.
- A real composition test boots a test-only Cordis profile through the Loader with a deterministic fake model adapter and a local HTTP server receiving the Langfuse OTLP trace requests. It runs turns that include reasoning, a tool call (including a failed call), a retry or failed attempt, an auxiliary call, and a subagent, then asserts the exported spans: trace and session attributes, observation types and names, parent relationships, generation input/output/model/usage/completion start time, tool sibling placement, nested subagent agent observations, error levels, masking, and flush on disposal.
- The Langfuse self-audit required by the installed skill runs the instrumented path end to end against `langfuse-lite` (local emulator, placeholder keys), reads the resulting trace with its tree/query command, fetches the current `https://langfuse.com/docs/observability/best-practices` page fresh, fixes any gaps found, and repeats until the trace matches the guidance. The audit covers what a reviewer needs to reconstruct the agent's context and decisions at each generation and tool call.
- Documentation updates: the package README pair (install, configuration, trace structure, privacy and masking, limitations, `langfuse-lite` local development), the telemetry group README table pair, the product-package policy entry, and regenerated config catalog. The added package is additive and introduces no upgrade guide.

## 6. Verification plan

- Focused Vitest suites for the new package, including coverage of every source file and the Loader composition test.
- Repository gates for the touched package and workspace metadata: TypeScript typecheck, lint, package build and `build:check`, package/workspace hygiene checks, and documentation checks (`test:docs` or the relevant doc generators for the config catalog and translation pairing).
- The end-to-end `langfuse-lite` trace audit described in section 5.7, performed after the composition test passes, with the final trace inspected for hierarchy, types, input/output, reasoning, usage, model, errors, sessions, and masking.

## 7. Decisions left to the builder

- Internal module layout and helper names inside `packages/telemetry/langfuse/src`, test fixture layout, and the mechanism used to reject duplicate plugin mounting while keeping one owner for the isolated provider slot.
- Exact wording of config validation errors, warning log messages, and the truncation marker, consistent with existing package diagnostics.
- The concrete fake model adapter and local HTTP capture harness used by the composition test, and how the `langfuse-lite` audit is driven from repository code.
- Whether the shipped package includes a small exported testing or inspection API (only if a current consumer needs it; otherwise keep the public surface to the plugin entry) and whether to record a durable Agent Note for the opt-in and mapping decisions after implementation.
