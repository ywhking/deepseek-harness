---
description: "Add opt-in Langfuse tracing to a profile: agent turns, model generations, tool calls, subagents, and auxiliary requests as nested traces."
kind: "package-bundle"
---

# @deepseek-ai/dsh-langfuse

English | [中文](README.zh.md)

## Summary

Add opt-in Langfuse tracing to a DeepSeek Harness profile. Once mounted with Langfuse project credentials, the plugin sends each agent turn as one trace containing model generations, tool calls, subagent executions, and auxiliary model requests, grouped by DSH Session. No shipped profile selects it and nothing is sent until you install or mount it.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

### Install into a profile

Install the package as a profile bundle from this source checkout:

```sh
pnpm dsh plugin --profile web add ./packages/telemetry/langfuse
```

The CLI adds this package as a profile bundle and applies its `cordis.patch.yml`. The patch inserts one `langfuse` row whose config reads the standard Langfuse environment variables:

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

Remove it with `pnpm dsh plugin --profile web remove @deepseek-ai/dsh-langfuse`. A profile patch can also insert the same `langfuse` row directly with explicit config values.

### Configuration

| Field | Default | Meaning |
|---|---|---|
| `publicKey`, `secretKey` | required, non-empty | Langfuse project API keys |
| `baseUrl` | `https://cloud.langfuse.com` | Langfuse or self-hosted v4 base URL; HTTP(S) only |
| `environment` | omitted | Langfuse environment label |
| `release` | omitted | Langfuse release label |
| `userId` | omitted | Value attached as Langfuse `user.id` on observations |
| `flushAt` | `512` | Maximum spans per export batch |
| `flushIntervalSeconds` | `5` | Delay before exporting a partial batch |
| `requestTimeoutSeconds` | `5` | Exporter HTTP timeout |
| `shutdownTimeoutMillis` | `5000` | Outer deadline for draining queued spans during disposal |
| `maskPatterns` | `[]` | Regular-expression sources applied to strings in captured input, output, and metadata |
| `maskReplacement` | `[REDACTED]` | Replacement text for mask matches |
| `maxChars` | omitted | Optional per-string length limit on captured content |
| `mediaUploadEnabled` | `false` | Whether the Langfuse processor may extract and upload base64 media |

Missing keys, a non-HTTP(S) `baseUrl`, non-positive batch or timeout settings, a blank identity label, and a non-compiling mask pattern fail plugin load with an error naming the field. Disabling the row or not mounting the plugin turns tracing off.

### Trace structure

One trace covers one agent turn. The root `agent` observation is named `agent-turn` for ordinary and side Sessions and `subagent-turn:<agentPath>` for subagent children. Each model request or retry is a `generation` named `generate-response` (or `generate-<purpose>` for auxiliary calls), child of the turn root. Each model-requested tool call is a `tool` observation named after the tool, a sibling of the generation that requested it. In-process subagent children appear as nested `agent` observations under the parent turn; external subagent activations appear once as `subagent-run:<agentPath>` agent observations. Auxiliary requests without an open turn create standalone traces named after the generation. Observations carry `session.id` equal to the root DSH Session id, `user.id` when `userId` is configured, and metadata for the turn, step, attempt, provider, Session lineage, and subagent run.

### Privacy and masking

Tracing sends prompts, system instructions, model output and reasoning, tool schemas, tool arguments, and tool results to the configured Langfuse URL. Mounting the plugin is the operator's disclosure decision. Configure `maskPatterns` and `maskReplacement` to redact matching strings before export, and `maxChars` to limit long strings; invalid patterns fail at load. Non-text content blocks are captured as placeholders, raw image and file bytes are never captured, and media upload remains off unless `mediaUploadEnabled` is enabled. Credentials stay in memory and never enter observations or logs.

### Local development

Use `langfuse-lite` as a local emulator with placeholder keys:

```sh
npx -y langfuse-lite serve
```

```sh
export LANGFUSE_PUBLIC_KEY=pk-lf-local
export LANGFUSE_SECRET_KEY=sk-lf-local
export LANGFUSE_BASE_URL=http://localhost:3000
```

Then run the profile normally. Traces appear in the emulator viewer at `http://localhost:3000` and can be inspected with `npx -y langfuse-lite observations` and `npx -y langfuse-lite tree <traceId>`.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

The plugin owns an isolated OpenTelemetry `NodeTracerProvider` and `LangfuseSpanProcessor`; `setLangfuseTracerProvider` selects that provider for Langfuse observations without installing a global OTel provider. Observations use explicit parent span contexts and direct Langfuse OTel attributes. Disposal closes open observations, drains the processor within `shutdownTimeoutMillis`, and clears the isolated provider. Every listener is contained so tracing failures never change model streams, tool results, or Session events.

### Source map

| File | Role |
|---|---|
| [`src/config.ts`](src/config.ts) | Schemastery config schema, normalization, and mask-pattern compilation |
| [`src/format.ts`](src/format.ts) | Message, content-block, attachment placeholder, and thinking/tool-call conversion |
| [`src/mapping.ts`](src/mapping.ts) | Turn-end, finish-reason, subagent stop, throwable, and token-usage mapping |
| [`src/mask.ts`](src/mask.ts) | Masking and truncation hook for JSON and decoded metadata values |
| [`src/backend.ts`](src/backend.ts) | Isolated Langfuse provider, observation handles, attributes, and bounded shutdown |
| [`src/lineage.ts`](src/lineage.ts) | Session root grouping, subagent paths, catalog names, and turn names |
| [`src/controller.ts`](src/controller.ts) | Trace state machine for turns, generations, tools, inner tools, and subagents |
| [`src/wiring.ts`](src/wiring.ts) | Cordis listeners for Session, LLM, tool, and subagent extension points |
| [`src/index.ts`](src/index.ts) | Service entry owning the backend and controller lifecycle |

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [Design document](../../../docs/superpowers/specs/2026-12-21-langfuse-tracing-design.md) — trace mapping, privacy decisions, and verification plan.
- [Langfuse best practices](https://langfuse.com/docs/observability/best-practices) — guidance the trace structure follows.
- [Telemetry group](../README.md) — shared reporting packages in this group.
- [OTel subsystem](../../../docs/subsystems/otel.md) — independent OTLP reporting channels owned by the shared OTel service.

-----

<a id="model-experience"></a>
## Model Experience

None, as the plugin observes existing model requests and Session activity and exports traces without contributing model context.

#### KV Cache effect

None; the plugin does not modify model requests or retained Session history.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **Best-effort delivery** — the Langfuse batch processor owns retries and transport; a full queue, network failure, or process termination can lose queued observations.
- **No history replay** — stored Sessions and turns or calls that began before the plugin mounted are not reconstructed; tracing starts with work begun while mounted.
- **External subagent internals** — out-of-process subagent providers expose only activation input and terminal output; their internal tool calls are not traced.
- **Non-text media** — image and file attachment bytes are represented by identity placeholders and never uploaded unless media upload is enabled.
- **Operator-owned redaction** — captured content is sent as-is unless `maskPatterns`, `maxChars`, or external Langfuse masking rules remove sensitive data.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
