# Langfuse Tracing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an opt-in `@deepseek-ai/dsh-langfuse` Cordis plugin that sends agent turns, model generations, tool calls, auxiliary calls, and delegated subagents to Langfuse as correctly nested, typed traces following Langfuse best practices.

**Architecture:** A profile-mounted Cordis `Service` owns an isolated OpenTelemetry tracer provider (`NodeTracerProvider` + Langfuse `LangfuseSpanProcessor` through `setLangfuseTracerProvider`) and a `TraceController` that consumes `session/*`, `llm/stream`, `tools/execute`, `tools/result`, and `subagent/*` extension points. Pure modules convert harness messages/blocks, map statuses and token usage, resolve Session/subagent lineage and names, and mask or truncate captured content. Tool observations and subagent correlation are deferred until outcomes are known so dispatch calls can be suppressed without unfinished spans.

**Tech Stack:** TypeScript (strict ESM), Cordis, Schemastery, Langfuse JS/TS SDK v6 (`@langfuse/core`, `@langfuse/otel`, `@langfuse/tracing` 6.2.0), OpenTelemetry JS `@opentelemetry/sdk-trace-node` 2.11.0 with `exporter-trace-otlp-http` 0.222.0, Vitest, repository Loader smoke harness, `langfuse-lite` for the self-audit.

**Spec:** [docs/superpowers/specs/2026-12-21-langfuse-tracing-design.md](../specs/2026-12-21-langfuse-tracing-design.md)

## Global Constraints

- The spec is authoritative. Read it with every task. Any behavior not restated here follows the spec.
- Package directory `packages/telemetry/langfuse/`, name `@deepseek-ai/dsh-langfuse`, workspace version `0.2.3-alpha.3`, ESM, public package with `publishConfig.access: "public"`, `dsh.bundle.patch: "./cordis.patch.yml"`.
- Exact Langfuse SDK versions: `@langfuse/core`, `@langfuse/otel`, `@langfuse/tracing` all `6.2.0`. OpenTelemetry packages use the repository coordinated release: `@opentelemetry/core` `2.11.0`, `@opentelemetry/resources` `2.11.0`, `@opentelemetry/sdk-trace-base` `2.11.0`, `@opentelemetry/sdk-trace-node` `2.11.0`, `@opentelemetry/exporter-trace-otlp-http` `0.222.0`, `@opentelemetry/otlp-exporter-base` `0.222.0`; `@opentelemetry/api` `^1.9.1`.
- Opt-in only: do not add the package to `PROFILE_TEMPLATES`, `OPTIONAL_BUNDLES`, `ON_DEMAND_BUNDLES`, `CONNECTOR_BUNDLES`, `apps/cli` dependencies, or any shipped profile patch. Only `PRODUCT_PACKAGE_POLICY` gets an `optional` entry.
- Do not change the agent loop, Session format, persistence types, provider adapters, `session-telemetry`, or existing OTel log packages. The plugin never appends Session events and never changes model/tool results, chunks, signals, or errors.
- Never register a global OTel tracer provider or context manager. Observations use explicit `parentSpanContext` and Langfuse SDK `startObservation`; the isolated provider is registered with `setLangfuseTracerProvider` and cleared on disposal.
- Stable names: root Observation name `agent-turn` for non-subagent Sessions and `subagent-turn:<agentPath>` for subagent children; external subagent activation `subagent-run:<agentPath>` (fallback `subagent-run`); generations `generate-response` or `generate-<purpose>`; tool observations use the tool name.
- Metadata keys: `turn`, `step`, `attempt`, `purpose`, `provider`, `session_id`, `parent_session_id`, `delegation_depth`, `origin`, `agent_name`, `agent_path`, `agent_preset`, `cwd`, `call_id`, `finish_reason`, `error_code`, `tools`, `subagent_run_id`, `subagent_provider`, `subagent_local`, plus `turn_end_reason` on turn end.
- Privacy defaults: `mediaUploadEnabled: false`, no masking unless `maskPatterns` or `maxChars` is configured, non-text blocks are placeholders, raw bytes never captured, credentials never logged or captured.
- Every new `packages/telemetry/langfuse/src/*.ts` file meets the per-file 100% coverage gate. Every exported declaration has concise JSDoc with `@param`/`@returns` where applicable. No `as unknown`/`<unknown>` casts. Comments state local contracts only.
- Existing uncommitted working-tree changes (app-boot, agent-preset-registry, upgrade guide) are unrelated; do not revert them and touch only files named by a task. Do not create git commits or push unless the user explicitly asks.

## Review Focus

- **Fresh subagent creation vs continuation correlation:** a `subagent` dispatch that creates a child suppresses its dispatch `tool` observation, while a `send_message` cold resume keeps its `tool` observation; a wrong guess drops a real tool call or duplicates a subagent node. Covered in Task 10.
- **Deferred tool observation settlement:** `tool/call` without a matching `tool/result` at turn end, Session disposal, or plugin disposal must close exactly once with a warning/error status, never twice and never left open. Covered in Task 9.
- **Stream wrapper containment:** instrumentation failures, stream errors, and early consumer cancellation must preserve chunk bytes, values, error identity, and the single `next()` call while ending the generation observation. Covered in Task 8.
- **Masking/truncation fidelity:** JSON-encoded input/output attributes and decoded metadata values keep valid JSON and primitive types after masking/truncation; invalid regex fails at load. Covered in Tasks 1 and 4.
- **Side conversations, legacy forks, and standalone auxiliary calls:** only `origin: 'subagent'` Sessions join a parent Session and use `subagent-turn:*`; side/legacy forks stay own-session `agent-turn`; auxiliary calls without an open turn become standalone traces and do not invent `turn`/`step`/`attempt` metadata. Covered in Tasks 3, 6, and 8.

---

### Task 1: Package scaffold, configuration, locale metadata, and registration

**Files:**
- Create: `packages/telemetry/langfuse/package.json`
- Create: `packages/telemetry/langfuse/tsconfig.json`
- Create: `packages/telemetry/langfuse/cordis.patch.yml`
- Create: `packages/telemetry/langfuse/src/config.ts`
- Create: `packages/telemetry/langfuse/src/index.ts` (plugin shell; tracing wiring arrives in Task 12)
- Create: `packages/telemetry/langfuse/locale/{en,zh,ja,es,fr,de,ru,pt}.json`
- Create: `packages/telemetry/langfuse/tests/config.spec.ts`
- Modify: `tsconfig.host.json` (add `{ "path": "./packages/telemetry/langfuse" }` next to the `packages/telemetry/otel` reference)
- Modify: `tsconfig.base.json` via `pnpm run gen-tsconfig-paths` (do not hand-edit the generated region)
- Modify: `scripts/product-package-policy.ts` (add optional entry)

**Interfaces:**
- Produces from `src/config.ts`:
  - `export interface Config { publicKey: string; secretKey: string; baseUrl?: string; environment?: string; release?: string; userId?: string; flushAt?: number; flushIntervalSeconds?: number; requestTimeoutSeconds?: number; shutdownTimeoutMillis?: number; maskPatterns?: string[]; maskReplacement?: string; maxChars?: number; mediaUploadEnabled?: boolean }`
  - `export interface ResolvedConfig { publicKey: string; secretKey: string; baseUrl: string; environment?: string; release?: string; userId?: string; flushAt: number; flushIntervalSeconds: number; requestTimeoutSeconds: number; shutdownTimeoutMillis: number; maskPatterns: readonly RegExp[]; maskReplacement: string; maxChars?: number; mediaUploadEnabled: boolean }`
  - `export const ConfigSchema: z<Partial<Config>, Config>`
  - `export function resolveLangfuseConfig(config: Config): ResolvedConfig`
- Produces from `src/index.ts`: default-exported Cordis `Service` class `LangfuseTracing` registered under `ctx.langfuseTracing` with `static Config = ConfigSchema`; the only other entry export is `export type { Config } from './config.ts'` (runtime exports beyond the default class are forbidden by `verify-plugin-entry-exports`).
- Consumes: repository package template (`packages/telemetry/otel` manifest/tsconfig style), `@deepseek-ai/schemastery`.

- [ ] **Step 1: Write failing config and plugin-shell tests in `packages/telemetry/langfuse/tests/config.spec.ts`**

Assertions to include (import `resolveLangfuseConfig`, `ConfigSchema` from `../src/config.ts`; `Context` from `@deepseek-ai/cordis`; `LangfuseTracing` default from `../src/index.ts`):

```ts ignore-check
it('resolves defaults and normalizes trailing slashes on baseUrl', () => {
  expect(resolveLangfuseConfig({ publicKey: 'pk-lf-1', secretKey: 'sk-lf-1', baseUrl: 'https://cloud.langfuse.com/' }))
    .toEqual({
      publicKey: 'pk-lf-1', secretKey: 'sk-lf-1', baseUrl: 'https://cloud.langfuse.com',
      flushAt: 512, flushIntervalSeconds: 5, requestTimeoutSeconds: 5, shutdownTimeoutMillis: 5000,
      maskPatterns: [], maskReplacement: '[REDACTED]', mediaUploadEnabled: false,
    })
})

it('compiles mask patterns and rejects invalid configuration', () => {
  const resolved = resolveLangfuseConfig({
    publicKey: 'pk', secretKey: 'sk', maskPatterns: ['sk-[a-z0-9]+'], maxChars: 100,
    environment: 'staging', release: 'v1', userId: 'user-1',
  })
  expect(resolved.maskPatterns[0]!.test('sk-abc')).toBe(true)
  expect(resolved.maxChars).toBe(100)
  expect(() => resolveLangfuseConfig({ publicKey: ' ', secretKey: 'sk' })).toThrow(/publicKey/)
  expect(() => resolveLangfuseConfig({ publicKey: 'pk', secretKey: '' })).toThrow(/secretKey/)
  expect(() => resolveLangfuseConfig({ publicKey: 'pk', secretKey: 'sk', baseUrl: 'ftp://host' })).toThrow(/baseUrl/)
  expect(() => resolveLangfuseConfig({ publicKey: 'pk', secretKey: 'sk', flushAt: 0 })).toThrow(/flushAt/)
  expect(() => resolveLangfuseConfig({ publicKey: 'pk', secretKey: 'sk', maxChars: 0 })).toThrow(/maxChars/)
  expect(() => resolveLangfuseConfig({ publicKey: 'pk', secretKey: 'sk', maskPatterns: ['('] })).toThrow(/mask pattern/)
})

it('mounts as service langfuseTracing and rejects a duplicate mount', async () => {
  const ctx = new Context()
  await ctx.plugin(LangfuseTracing, { publicKey: 'pk', secretKey: 'sk' })
  expect(ctx.langfuseTracing).toBeInstanceOf(LangfuseTracing)
  await expect(ctx.plugin(LangfuseTracing, { publicKey: 'pk', secretKey: 'sk' }))
    .rejects.toThrow(/langfuseTracing/)
  await ctx.fiber.dispose()
})
```

Also assert `ConfigSchema` validation rejects a missing `publicKey`/`secretKey` and accepts an omitted `environment`/`release`/`userId`/`maxChars`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/config.spec.ts`

Expected: FAIL — package/source files do not exist.

- [ ] **Step 3: Create the package scaffold and config module**

Create `package.json` from the `packages/telemetry/otel` template with:
- `name: "@deepseek-ai/dsh-langfuse"`, `description: "Opt-in Langfuse tracing for agent turns, generations, tool calls, and subagents"`, `version: "0.2.3-alpha.3"`, `publishConfig.access: "public"`, repository directory `packages/telemetry/langfuse`, `type: "module"`, `main: "lib/index.js"`, `types: "lib/types/index.d.ts"`.
- exports: `.` (`types`/`default`), `./src/*`, `./package.json`, `./locale/*.json`, `./cordis.patch.yml`.
- `files`: `["locale/*.json", "cordis.patch.yml", "lib/index.js", "lib/types/**/*.d.ts", "lib/types/**/*.d.ts.map", "lib/**/*.js.map", "src"]` (adjust to the exact order `pnpm run constraints` reports).
- `dsh: { "bundle": { "patch": "./cordis.patch.yml" } }`.
- dependencies: `@deepseek-ai/schemastery: workspace:~`, `@langfuse/core: 6.2.0`, `@langfuse/otel: 6.2.0`, `@langfuse/tracing: 6.2.0`, `@opentelemetry/api: ^1.9.1`, `@opentelemetry/core: 2.11.0`, `@opentelemetry/exporter-trace-otlp-http: 0.222.0`, `@opentelemetry/otlp-exporter-base: 0.222.0`, `@opentelemetry/resources: 2.11.0`, `@opentelemetry/sdk-trace-base: 2.11.0`, `@opentelemetry/sdk-trace-node: 2.11.0`.
- peerDependencies: `@deepseek-ai/cordis: workspace:~`, `@deepseek-ai/dsh-agent: workspace:*`, `@deepseek-ai/dsh-llm: workspace:*`, `@deepseek-ai/dsh-session: workspace:*`, `@deepseek-ai/dsh-subagent: workspace:*`, `@deepseek-ai/dsh-tools: workspace:*`; mirror them in devDependencies and add test-only workspace devDependencies (`@deepseek-ai/dsh-agent-loop`, `@deepseek-ai/dsh-agent-loop-testkit`, `@deepseek-ai/dsh-app-boot`, `@deepseek-ai/dsh-brand`, `@deepseek-ai/dsh-loader-smoke`, `@deepseek-ai/dsh-session-projection`, `@deepseek-ai/dsh-system-prompt`, `@deepseek-ai/dsh-tool-registry-native`, `@deepseek-ai/dsh-fs-local`, `@deepseek-ai/dsh-working-directory`, `@deepseek-ai/cordis-plugin-loader`, `@deepseek-ai/cordis-plugin-logger-console`). Let `pnpm run verify-package-dependencies` settle exact sections after implementation.

Create `tsconfig.json` extending `../../../tsconfig.base.json`, `rootDir: src`, `outDir: lib/types`, `include: ["src"]`, references for `vendor/cordis`, `vendor/cosmokit`, `vendor/schemastery`, `core/session`, `core/agent`, `core/tools`, `llm/llm`, `subagent/subagent`.

Create `cordis.patch.yml` exactly as in spec section 5.1 (row id `langfuse`, name `@deepseek-ai/dsh-langfuse`, config mapping `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_BASE_URL` default, `LANGFUSE_TRACING_ENVIRONMENT`, `LANGFUSE_RELEASE`).

Implement `src/config.ts`:
- JSDoc every `Config` field with its default/meaning; Schemastery schema `z.object({...})` using the fields and defaults in the spec table (`publicKey`/`secretKey` `.min(1).required()`, `baseUrl` `.default('https://cloud.langfuse.com')`, numeric `.min(1).step(1)` where integer, `maskPatterns: z.array(z.string()).default([])`, `maskReplacement: z.string().default('[REDACTED]')`, `mediaUploadEnabled: z.boolean().default(false)`).
- `resolveLangfuseConfig` validates non-blank keys and identity labels, parses `baseUrl` with `new URL` requiring `http:`/`https:` and strips trailing `/` characters, checks positive finite numeric bounds and integer constraints with messages naming the field, compiles each mask source with `new RegExp(source, 'g')` throwing `langfuse tracing: invalid mask pattern "<source>": <message>`, and returns a `ResolvedConfig`. `maskPatterns` in `ResolvedConfig` is `readonly RegExp[]`; optional fields are absent when omitted.

Create `src/index.ts` shell:

```ts ignore-check
declare module '@deepseek-ai/cordis' {
  interface Context { langfuseTracing: LangfuseTracing }
}

export type { Config } from './config.ts'

export default class LangfuseTracing extends Service {
  static Config = ConfigSchema
  constructor(ctx: Context, config: Config) {
    super(ctx, 'langfuseTracing')
    resolveLangfuseConfig(config)
  }
}
```

Create `locale/en.json` with `{"meta":{"title":"Langfuse tracing","description":"Send agent turns, model generations, tool calls, and subagent work to Langfuse as traces."}}` and matching `zh.json`, `ja.json`, `es.json`, `fr.json`, `de.json`, `ru.json`, `pt.json` with translated title/description (sentence punctuation preserved). Add the policy entry to `scripts/product-package-policy.ts`:

```ts ignore-check
'packages/telemetry/langfuse': { category: 'optional', reason: 'Separately installed tracing plugin requiring a Langfuse project and API keys.' },
```

Run `pnpm run gen-tsconfig-paths` and add the `tsconfig.host.json` reference.

- [ ] **Step 4: Run tests and package gates**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/config.spec.ts`

Expected: PASS.

Run: `pnpm install && pnpm run constraints && pnpm run verify-product-use && pnpm run verify-locale-metadata`

Expected: PASS (install registers the workspace).

---

### Task 2: Langfuse message and block conversion (`format.ts`)

**Files:**
- Create: `packages/telemetry/langfuse/src/format.ts`
- Create: `packages/telemetry/langfuse/tests/format.spec.ts`

**Interfaces:**
- Produces:
  - `export interface LangfuseTextPart { type: 'text'; text: string }`
  - `export interface LangfuseToolCall { id: string; name: string; arguments: string }`
  - `export interface LangfuseThinking { type: 'thinking'; content: string }`
  - `export interface LangfuseAssistantMessage { role: 'assistant'; content?: string; thinking?: LangfuseThinking[]; tool_calls?: LangfuseToolCall[] }`
  - `export type LangfuseMessage = { role: 'system'; content: string } | { role: 'user'; content: LangfuseTextPart[] } | LangfuseAssistantMessage | { role: 'tool'; tool_call_id: string; content: string }`
  - `export function formatUserContent(blocks: readonly ContentBlock[]): LangfuseTextPart[]`
  - `export function formatAssistantMessage(blocks: readonly ContentBlock[]): LangfuseAssistantMessage | undefined`
  - `export function formatToolResultContent(blocks: readonly ContentBlock[]): string`
  - `export function formatUserMessage(message: Pick<UserMessage, 'content'>): Extract<LangfuseMessage, { role: 'user' }>`
  - `export function formatRequestMessages(options: Pick<GenerateOptions, 'messages' | 'system'>): LangfuseMessage[]`
- Consumes: `@deepseek-ai/dsh-llm` types/values (`ContentBlock`, `Message`, `RequestMessage`, `GenerateOptions`, `UserMessage`, `AssistantMessage`, `SystemMessage`, `DeveloperMessage`, `ToolResultMessage`).

- [ ] **Step 1: Write failing conversion tests in `packages/telemetry/langfuse/tests/format.spec.ts`**

Use `createUserMessage`, `createAssistantMessage`, `createToolResultMessage` from `@deepseek-ai/dsh-llm` and plain `RequestUserInput` objects. Pin these behaviors:
- `formatUserContent` maps text to `{type:'text', text}`; image placeholder `[image "shot.png" id=att-1 image/png 10x20 30 bytes]` (omit `"name"` when unnamed); file placeholder `[file "a.txt" id=att-2 12 bytes]`; unknown block type placeholder `[unsupported content block: custom]`.
- `formatAssistantMessage` concatenates text blocks into `content`, maps reasoning blocks to `thinking: [{type:'thinking', content}]` (skipping empty reasoning), maps tool-call blocks to `tool_calls: [{ id, name, arguments }]` with raw argument strings and keeps input order; returns `undefined` for empty/non-visible blocks; unknown blocks add placeholder text to `content`.
- `formatToolResultContent` concatenates every block's text/placeholder with `''`.
- `formatUserMessage` returns `{ role:'user', content: formatUserContent(...) }`.
- `formatRequestMessages` prepends `{role:'system', content: options.system}` when `system` is present; maps system messages by concatenating text; maps developer messages' `tool-addition`/`tool-removal` blocks to `Tool added: <name>` / `Tool removed: <name>` lines joined with `\n` (text blocks stay text); maps assistant messages with `formatAssistantMessage(...) ?? { role: 'assistant' }`; maps tool results to `{role:'tool', tool_call_id, content}` using `formatToolResultContent`; maps `RequestUserInput` as a user message.
- Assert one combined conversion equals the exact array of Langfuse messages.

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/format.spec.ts`

Expected: FAIL — `../src/format.ts` does not exist.

- [ ] **Step 3: Implement `src/format.ts`**

Implement the exported functions with a local `blockText(block)` helper for user/tool content. Handle `ContentBlock` with a switch on `block.type`: `text`, `reasoning` (returns text), `image`/`file` (placeholder strings above), and a default branch returning `[unsupported content block: ${(block as { type: string }).type}]` for merge-extended block types. Use attachment ref fields `name`, `attachmentId`, `mediaType`, `width`, `height`, `bytes`. Developer tool blocks use the two exact lines above. Add module and export JSDoc; no runtime validation beyond fallback placeholders.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/format.spec.ts`

Expected: PASS.

---

### Task 3: Status, failure, and token-usage mapping (`mapping.ts`)

**Files:**
- Create: `packages/telemetry/langfuse/src/mapping.ts`
- Create: `packages/telemetry/langfuse/tests/mapping.spec.ts`

**Interfaces:**
- Produces:
  - `export interface StatusDescriptor { readonly level: ObservationLevel; readonly statusMessage?: string; readonly reasonKind: string }`
  - `export function describeTurnEnd(reason: TurnEndReason): StatusDescriptor`
  - `export function describeFinish(finish: FinishReason): StatusDescriptor`
  - `export function describeSubagentStop(stopReason: SubagentStopReason): StatusDescriptor`
  - `export function toUsageDetails(usage: TokenUsage): Record<string, number>`
  - `export function describeThrownError(error: unknown): string`
- Consumes: `ObservationLevel` type from `@langfuse/tracing`; `TurnEndReason` from `@deepseek-ai/dsh-session`; `FinishReason`, `TokenUsage` from `@deepseek-ai/dsh-llm`; `SubagentStopReason` from `@deepseek-ai/dsh-subagent`.

- [ ] **Step 1: Write failing mapping tests in `packages/telemetry/langfuse/tests/mapping.spec.ts`**

Test-local declaration merging adds unknown variants for the merge-extensible maps (for example `declare module '@deepseek-ai/dsh-llm/types' { interface FinishReasonMap { 'custom-finish': { kind: 'custom-finish' } } }` and the Session and subagent equivalents). Pin exact outputs:
- `describeTurnEnd`: `completed` → `{level:'DEFAULT', reasonKind:'completed'}`; `error` with `{message:'boom', code:'SERVER'}` → `{level:'ERROR', statusMessage:'boom (SERVER)', reasonKind:'error'}`; `aborted` with user/parent/disposed → `WARNING` and status `aborted by user`/`aborted by parent`/`aborted by disposal`; `aborted` hook `{reason:'scope'}` → `aborted by hook: scope`; `aborted` legacy → `aborted`; `blocked` → `WARNING`, `blocked`; `max-tokens` → `WARNING`, `reached max tokens`; `interrupted` → `WARNING`, `interrupted`; `forked` → `WARNING`, `closed by fork`; unknown `{kind:'custom-turn'}` → `WARNING`, `turn ended: custom-turn`, reasonKind `custom-turn`.
- `describeFinish`: `stop` and `tool-calls` → `DEFAULT`, no status; `max-tokens` → `WARNING`, `reached max tokens`; `aborted` with failure message `cancelled` → `WARNING`, `cancelled`, reasonKind `aborted`; `error` with failure message `boom` → `ERROR`, `boom`, reasonKind `error`; unknown `{kind:'custom-finish'}` → `DEFAULT`, no status, reasonKind `custom-finish`.
- `describeSubagentStop`: `completed` → `DEFAULT`, no status; `aborted`/`max-tokens`/`refusal` → `WARNING` with status `subagent ended: <reason>`; `error` → `ERROR`, `subagent ended: error`; unknown merged value → `WARNING`, `subagent ended: <value>`.
- `toUsageDetails`: `{inputTokens:10, outputTokens:5}` → `{input:10, output:5, total:15}`; with cache/reasoning and `totalTokens:99` → `{input:10, output:5, reasoning:3, cache_read:2, cache_write:1, total:99}`; without `totalTokens` sums all reported counts including reasoning.
- `describeThrownError`: `new Error('boom')` → `boom`; non-Error string → its string; object → `String(value)`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/mapping.spec.ts`

Expected: FAIL — module missing.

- [ ] **Step 3: Implement `src/mapping.ts`**

Implement switches on `reason.kind` / `finish.kind` / `stopReason` with explicit default branches for unrecognized merged variants using the exact outputs above. `toUsageDetails` adds optional keys only when defined and computes `total` from `totalTokens ?? inputTokens + outputTokens + (cacheReadTokens ?? 0) + (cacheWriteTokens ?? 0) + (reasoningTokens ?? 0)`. Add JSDoc.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/mapping.spec.ts`

Expected: PASS.

---

### Task 4: Masking and truncation (`mask.ts`)

**Files:**
- Create: `packages/telemetry/langfuse/src/mask.ts`
- Create: `packages/telemetry/langfuse/tests/mask.spec.ts`

**Interfaces:**
- Produces:
  - `export interface RedactionOptions { readonly patterns: readonly RegExp[]; readonly replacement: string; readonly maxChars?: number }`
  - `export function createMaskFunction(options: RedactionOptions): MaskFunction | undefined` (import type `MaskFunction` from `@langfuse/otel`)
- Consumes: `@langfuse/otel` `MaskFunction` type only.

- [ ] **Step 1: Write failing tests in `packages/telemetry/langfuse/tests/mask.spec.ts`**

Pin these behaviors:
- `createMaskFunction({patterns: [], replacement: '[REDACTED]'})` returns `undefined`; setting only `maxChars: 5` returns a function; empty patterns with maxChars still masks/truncates.
- A plain string has every pattern match replaced with the replacement and strings longer than `maxChars` become `value.slice(0, maxChars) + '...[truncated]'`.
- A JSON-encoded array/object string (as Langfuse stores input/output attributes) is parsed, every leaf string is processed, and the result is a JSON string with the same structure and primitive types (numbers/booleans/null unchanged).
- Decoded metadata objects/arrays passed directly are recursively processed leaf-by-leaf without mutation of the input object (returns a new value); non-string leaves keep their types.
- Strings that do not parse as JSON are processed as plain strings; numbers, booleans, null, and undefined pass through unchanged.
- Multiple patterns apply sequentially and global replacement replaces every occurrence.

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/mask.spec.ts`

Expected: FAIL — module missing.

- [ ] **Step 3: Implement `src/mask.ts`**

Implement `processString(value)` (replace with each compiled `RegExp` using `String.prototype.replace`, then truncate when configured), `processValue(value)` recursively cloning arrays and plain objects and mapping strings, and the returned `MaskFunction` `({ data }) => ...`: strings starting with `{`, `[`, or `"` attempt `JSON.parse`; on success return `JSON.stringify(processValue(parsed))`, otherwise return `processString(data)`; non-string values return `processValue(data)`. Return `undefined` when no patterns and no `maxChars`. Add JSDoc explaining the JSON-attribute and metadata cases.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/mask.spec.ts`

Expected: PASS.

---

### Task 5: Isolated Langfuse SDK backend (`backend.ts`)

**Files:**
- Create: `packages/telemetry/langfuse/src/backend.ts`
- Create: `packages/telemetry/langfuse/tests/backend.spec.ts`

**Interfaces:**
- Produces:
  - `export interface TraceIdentity { readonly sessionId?: string; readonly userId?: string; readonly traceName: string }`
  - `export interface ObservationHandle { readonly id: string; readonly traceId: string; readonly spanContext: SpanContext; update(attributes: LangfuseObservationAttributes): void; end(endTime?: Date): void }`
  - `export type TracedObservationType = 'agent' | 'generation' | 'tool'`
  - `export interface StartObservationRequest { readonly name: string; readonly asType: TracedObservationType; readonly attributes?: LangfuseObservationAttributes; readonly parentSpanContext?: SpanContext; readonly startTime?: Date; readonly identity: TraceIdentity; readonly isRoot: boolean }`
  - `export interface TracingBackend { start(request: StartObservationRequest): ObservationHandle; shutdown(deadlineMillis: number): Promise<void> }`
  - `export class LangfuseBackend implements TracingBackend { constructor(config: ResolvedConfig, logger: { warn(message: string): void }) }`
- Consumes: `ResolvedConfig` (Task 1); `createMaskFunction` (Task 4); `@langfuse/tracing` `startObservation`, `setLangfuseTracerProvider`, types `LangfuseObservationAttributes`, `LangfuseObservationType`; `LangfuseOtelSpanAttributes` from `@langfuse/tracing` (or `@langfuse/core`); `LangfuseSpanProcessor` from `@langfuse/otel`; `NodeTracerProvider` from `@opentelemetry/sdk-trace-node`; `resourceFromAttributes` from `@opentelemetry/resources`; `SpanContext` from `@opentelemetry/api`; `APP_IDENTITY` from `@deepseek-ai/dsh-llm`.

- [ ] **Step 1: Write failing backend tests in `packages/telemetry/langfuse/tests/backend.spec.ts`**

Create a `node:http` collector helper like `packages/session/session-telemetry-otel/tests/otel.spec.ts` (collects gzip-decoded JSON bodies and headers on `/api/public/otel/v1/traces`, responds `200 {}`). Capture OTLP `resourceSpans[].scopeSpans[].spans[]` with `traceId`, `spanId`, `parentSpanId`, `name`, `attributes`.

Tests:
1. **Trace tree, attributes, headers, resource:** start `LangfuseBackend` with `{ publicKey:'pk-test', secretKey:'sk-test', baseUrl: collectorUrl, environment:'test', release:'r1', userId:'user-7', flushAt: 1, flushIntervalSeconds: 60, requestTimeoutSeconds: 2, shutdownTimeoutMillis: 2000 }`; start root `agent` observation `agent-turn` with `isRoot: true`, identity `{sessionId:'root-session', userId:'user-7', traceName:'agent-turn'}`, input text; start child `generation` with `parentSpanContext: root.spanContext`, identity same, `isRoot: false`, attributes `{ model:'mock-model', input:[{role:'user',content:[{type:'text',text:'hi'}]}], output:[{role:'assistant', content:'hello'}], usageDetails:{input:1,output:2,total:3} }`; end child, update root output, end root; `await backend.shutdown(2000)`.

   Assert: collector received requests with `authorization` `Basic base64(pk-test:sk-test)`, `x-langfuse-public-key: pk-test`, `content-encoding: gzip`; resource attributes `service.name: deepseek-harness` and `service.version: APP_IDENTITY.version`; exactly one trace with same `traceId` for both spans; child `parentSpanId` equals root `spanId`; root attributes include `langfuse.observation.type: agent`, `session.id: root-session`, `user.id: user-7`, `langfuse.trace.name: agent-turn`, `langfuse.environment: test`, `langfuse.release: r1`, `langfuse.internal.is_app_root: true`; child includes `langfuse.observation.type: generation`, `langfuse.observation.model.name: mock-model`, usage details JSON with the three keys, and `langfuse.internal.is_app_root: false`.
2. **Masking and truncation pass through the real processor:** config `maskPatterns:['sk-[a-z0-9]+']`, `maskReplacement:'[MASKED]'`, `maxChars: 8`; emit an observation whose input/output/metadata contain `sk-abc123` and a long string; assert the captured JSON contains `[MASKED]`, contains `...[truncated]`, and does not contain `sk-abc123`; output/metadata remain parseable JSON.
3. **Shutdown deadline:** collector holds the response open; `await backend.shutdown(50)` resolves in under 1 second and calls the logger warning naming shutdown; then close the server and allow the request to settle; assert no unhandled rejection (attach handlers in backend).
4. **Sequential backends:** after shutting down one backend, constructing and shutting down a second backend against a fresh collector exports its spans (provider slot was cleared), and a second backend can be created while no first backend exists.

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/backend.spec.ts`

Expected: FAIL — module missing.

- [ ] **Step 3: Implement `src/backend.ts`**

- Constructor builds `LangfuseSpanProcessor({ publicKey, secretKey, baseUrl, flushAt, flushInterval: flushIntervalSeconds, timeout: requestTimeoutSeconds, compression: 'gzip', mediaUploadEnabled, ...(environment !== undefined ? { environment } : {}), ...(release !== undefined ? { release } : {}), ...(mask !== undefined ? { mask } : {}) })`.
- Builds `new NodeTracerProvider({ resource: resourceFromAttributes({ 'service.name': APP_IDENTITY.product, 'service.version': APP_IDENTITY.version }), spanProcessors: [processor] })`, calls `setLangfuseTracerProvider(provider)`. If construction throws after setting the provider, clear it with `setLangfuseTracerProvider(null)` before rethrowing.
- `start(request)`: switch on `request.asType` and call `startObservation(request.name, request.attributes ?? {}, { asType, parentSpanContext: request.parentSpanContext, startTime: request.startTime })` with the matching literal overload. After creation, set raw attributes on `observation.otelSpan` using `LangfuseOtelSpanAttributes`: `TRACE_SESSION_ID` when `identity.sessionId` defined, `TRACE_USER_ID` when defined, `TRACE_NAME` from `identity.traceName`, and when `!request.isRoot` set `IS_APP_ROOT` to `false`. Return an `ObservationHandle` with `id`, `traceId`, `spanContext: observation.otelSpan.spanContext()`, `update(attrs)` and `end(endTime?)`.
- `shutdown(deadlineMillis)`: call `provider.shutdown()` and race it against a `setTimeout` deadline promise; swallow the shutdown rejection with a catch that logs through the injected logger; on timeout log a warning naming the deadline and attach a catch to the still-running promise; in `finally` clear the timer and call `setLangfuseTracerProvider(null)`. It never throws.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/backend.spec.ts`

Expected: PASS.

---

### Task 6: Session lineage, agent paths, and stable names (`lineage.ts`)

**Files:**
- Create: `packages/telemetry/langfuse/src/lineage.ts`
- Create: `packages/telemetry/langfuse/tests/lineage.spec.ts`

**Interfaces:**
- Produces:
  - `export interface SessionLineage { readonly sessionId: SessionId; readonly origin: SessionOrigin | undefined; readonly parentSessionId: SessionId | undefined; readonly delegationDepth: number | undefined; readonly agentName: string; readonly agentPath: string | undefined; readonly langfuseSessionId: string; readonly turnName: string }`
  - `export class LineageTracker { registerSession(header: SessionHeader): void; registerCatalogChild(parentSessionId: SessionId, childId: SessionId, name: string | undefined): void; removeSession(sessionId: SessionId): void; childPath(parentSessionId: SessionId, childId: SessionId): string | undefined; resolve(sessionId: SessionId): SessionLineage }`
- Consumes: `SessionHeader`, `SessionId`, `SessionOrigin` from `@deepseek-ai/dsh-session`.

- [ ] **Step 1: Write failing lineage tests in `packages/telemetry/langfuse/tests/lineage.spec.ts`**

Use header fixtures with `version: SESSION_FORMAT_VERSION`, `createdAt`, `isSeeded: false` (and `id` branded with `brandString<SessionId>`). Pin:
- Ordinary root header resolves to `{ origin: undefined, parentSessionId: undefined, delegationDepth: undefined, agentName: 'lead', agentPath: undefined, langfuseSessionId: String(id), turnName: 'agent-turn' }`.
- Side conversation `{ origin:'side', parentSession: rootId }` keeps `agentName:'lead'`, `agentPath:undefined`, `langfuseSessionId:String(sideId)`, `turnName:'agent-turn'`, while `parentSessionId` reports `rootId`.
- Subagent child `{ origin:'subagent', parentSession: rootId, delegationDepth: 1 }` with catalog name `reviewer` resolves to `agentName:'reviewer'`, `agentPath:'reviewer'`, `langfuseSessionId:String(rootId)`, `turnName:'subagent-turn:reviewer'`.
- Grandchild `{ origin:'subagent', parentSession: childId, delegationDepth: 2 }` with catalog name `checker` gives `agentName:'checker'`, `agentPath:'reviewer/checker'`, `turnName:'subagent-turn:reviewer/checker'`, root session id inherited.
- Catalog registration before or after `registerSession(childHeader)` both resolve the name; unnamed/historical child (no catalog name) uses `String(childId)` for `agentName`/`agentPath` and `subagent-turn:<childId>`.
- Subagent child of a side conversation inherits the side conversation's id as `langfuseSessionId` and has `agentPath` equal to the child's name (no parent path prefix).
- `childPath(parentId, childId)` returns parent path + catalog name (or child id fallback) for external children without a Session header.
- `removeSession(rootId)` removes its header; resolving the still-registered child falls back to its own Session id as `langfuseSessionId` while retaining `parentSessionId` metadata.

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/lineage.spec.ts`

Expected: FAIL — module missing.

- [ ] **Step 3: Implement `src/lineage.ts`**

Track headers in a `Map<SessionId, SessionHeader>` and catalog entries in a `Map<SessionId, { parentSessionId: SessionId; name?: string }>`. Resolve recursively with a `visited` set to stop cycles: subagent origin determines delegation (`header.origin === 'subagent'`); parent id is `header.parentSession ?? catalog.parentSessionId`; parent lineage contributes `langfuseSessionId` and `agentPath` when it resolves; child `agentPath` is parent `agentPath` present ? `parentPath/name` : `name`; `name` is catalog name or `String(sessionId)`. Non-subagent Sessions never follow `parentSession` for grouping or naming. `removeSession` deletes only the header entry (keep catalog names). Add JSDoc.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/lineage.spec.ts`

Expected: PASS.

---

### Task 7: Trace controller core — Sessions and turns (`controller.ts`)

**Files:**
- Create: `packages/telemetry/langfuse/src/controller.ts`
- Create: `packages/telemetry/langfuse/tests/fake-backend.ts`
- Create: `packages/telemetry/langfuse/tests/controller-turns.spec.ts`

**Interfaces:**
- Produces from `src/controller.ts`:
  - `export interface TraceControllerOptions { readonly backend: TracingBackend; readonly userId?: string; readonly log: (message: string) => void; readonly currentSession?: () => SessionId | undefined }`
  - `export class TraceController` with methods added across this task and Tasks 8–11. This task provides:
    - `constructor(options: TraceControllerOptions)`
    - `onSessionCreated(session: Session): void`
    - `onSessionEvent(session: Session, event: SessionEvent): void`
    - `onSessionDisposed(session: Session): void`
    - `dispose(): void`
  - Internal state this task establishes for later tasks: per-Session state holding cached lineage identity, active turn state `{ turn, root: ObservationHandle, identity: TraceIdentity, traceName, firstStep?: number, step?: { step: number; conversationAttempts: number }, pendingTools: Map<ToolCallId, PendingToolCall>, inputMessages: UserMessage[], lastAssistant?: AssistantMessage }`, plus a `LineageTracker`.
- Produces from `tests/fake-backend.ts`:
  - `export interface RecordedObservation { readonly request: StartObservationRequest; readonly handle: ObservationHandle; readonly updates: LangfuseObservationAttributes[]; endTime?: Date; ended: boolean }`
  - `export class FakeTracingBackend implements TracingBackend { readonly observations: RecordedObservation[]; readonly shutdownCalls: number[]; start(request): ObservationHandle; shutdown(deadlineMillis): Promise<void>; started(name: string): RecordedObservation[]; find(name: string, type?): RecordedObservation }`
  - Handles use deterministic ids `obs-<n>`, traceId inherited from a parent handle when `parentSpanContext` matches a prior handle else `trace-<n>`, `spanContext = { traceId, spanId: id, traceFlags: 1 }`.
- Consumes: `TracingBackend`, `ObservationHandle`, `TraceIdentity` (Task 5); `LineageTracker` (Task 6); `formatUserMessage`, `formatAssistantMessage` (Task 2); `describeTurnEnd` (Task 3); Session/Agent types.

- [ ] **Step 1: Write failing turn tests in `packages/telemetry/langfuse/tests/controller-turns.spec.ts`**

Use real `Session.create` or `SessionStore` sessions (from `@deepseek-ai/dsh-session`) and append real events; feed each appended event to `controller.onSessionEvent(session, event)`. Declare a test-local `MessageSourceMap` augmentation for `runtime-context` (or import the agent-loop type) to construct a runtime-context message.

Pin:
1. **Turn root, input filtering, output, status, metadata:** create ordinary root session (`cwd:'/work'`, `agentPreset:'standard'`) and register it via `onSessionCreated`. Emit `turn/start {turn:1}`, `step/start {turn:1, step:1}`, `user/message` with source `{kind:'user'}` text `do it`, `user/message` with source `{kind:'runtime-context'}` text `ctx`, `assistant/message` (empty/tool-call or text `done`), `step/end`, `turn/end {turn:1, reason:{kind:'completed'}}`.

   Assert exactly one observation started: name `agent-turn`, asType `agent`, isRoot true, identity `{sessionId:String(session.id), userId: undefined, traceName:'agent-turn'}`, startTime = turn/start event time, metadata includes `turn:1`, `session_id:String(session.id)`, `agent_name:'lead'`, `agent_preset:'standard'`, `cwd:'/work'`, and omits `origin`/`agent_path`/`parent_session_id`/`delegation_depth`; updates include input `[formatUserMessage(human)]` (runtime-context excluded) and output `[formatAssistantMessage([{type:'text',text:'done'}])]`; final update includes level `DEFAULT` and metadata `turn_end_reason:'completed'`; observation ended at turn/end time.
2. **Turn failure and abort statuses:** second/third turns end with `error {error:{message:'boom',code:'SERVER'}}` and `aborted {reason:{kind:'user'}}`; assert level `ERROR`/status `boom (SERVER)`/metadata `error_code:'SERVER'` and level `WARNING`/status `aborted by user`.
3. **Subagent naming and session grouping:** register root header and subagent child header with catalog name `reviewer`; child turn root has name `subagent-turn:reviewer`, identity sessionId = root session id, metadata `agent_name:'reviewer'`, `agent_path:'reviewer'`, `parent_session_id:String(rootId)`, `delegation_depth:1`, `origin:'subagent'`. A side conversation (`origin:'side'`, `parentSession:rootId`) keeps name `agent-turn`, identity sessionId = side id, metadata `parent_session_id` and `origin:'side'`.
4. **Session disposal and controller disposal:** open turn then call `onSessionDisposed(session)` → open root ended with `WARNING` and status `session disposed`, state removed; calling `onSessionEvent` for that disposed session ignores events. Opening a turn on another session then `controller.dispose()` ends it `WARNING` with status `tracing disposed`; further events on that session are ignored.
5. **Containment:** a backend whose `start` throws on the next call logs a warning through `log` and does not throw from `onSessionCreated`/`onSessionEvent`; a throwing `update`/`end` likewise logs and leaves no uncaught error.

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/controller-turns.spec.ts`

Expected: FAIL — modules missing.

- [ ] **Step 3: Implement `fake-backend.ts` and the turn portion of `src/controller.ts`**

`FakeTracingBackend` implements `TracingBackend`, records every `start` request plus handle/update/end activity, inherits `traceId` from a known parent `spanContext`, and records shutdown deadlines.

`TraceController`:
- Owns `LineageTracker`, `sessions: Map<SessionId, SessionState>`, and helper `contained(label, action)` that catches any thrown instrumentation error and calls `options.log('langfuse tracing: <label>: <message>')`. Wrap each public method body in it.
- `onSessionCreated`: register header in lineage and create Session state with identity base `{ sessionId: lineage.langfuseSessionId, userId, traceName: lineage.turnName }` (recompute lineage on turn start so late catalog names apply).
- `onSessionEvent`: ignore unknown session ids; for `subagent/catalog` call `lineage.registerCatalogChild(session.id, event.data.childId, 'name' in event.data ? event.data.name : undefined)` and return. For `turn/start`: resolve lineage, start root `agent` observation with `isRoot: true` (Task 10 will add activation parent lookup), `startTime: new Date(event.time)`, attributes `{ metadata: turnMetadata }` (omit optional keys when absent; include `turn`, `session_id`, `agent_name`, optional `parent_session_id`, `origin`, `delegation_depth`, `agent_path`, `agent_preset`, `cwd`); store turn state. For `step/start`: set turn `step = { step, conversationAttempts: 0 }` and record `firstStep ??= step`. For `user/message`: when active turn, current step equals `firstStep`, and `event.data.source.kind !== 'runtime-context'`, push message and update root `{ input: inputMessages.map(formatUserMessage) }`. For `assistant/message`: remember `lastAssistant`; if `formatAssistantMessage(message.content)` defined, update root `{ output: [formatted] }`. For `step/end`: clear `step` when matching. For `turn/end`: describe status via `describeTurnEnd`, update root `{ level, statusMessage (when defined), metadata: { turn_end_reason: descriptor.reasonKind, ...(error ? { error_code: error.code } : {}) } }`, end root at event time, delete turn state. Close any pending tools (Task 9 adds pending support; in this task keep no-op unless present).
- `onSessionDisposed`: if active turn, update root `WARNING` + status `session disposed`, end at `new Date()`, clear; close pending tools; delete session state; call `lineage.removeSession(session.id)`.
- `dispose()`: for every remaining session, close open turn root with `WARNING` + status `tracing disposed`, clear; clear session map and lineage tracker.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/controller-turns.spec.ts`

Expected: PASS.

---

### Task 8: Generation tracing through `llm/stream` (`controller.ts`)

**Files:**
- Modify: `packages/telemetry/langfuse/src/controller.ts`
- Create: `packages/telemetry/langfuse/tests/controller-generations.spec.ts`

**Interfaces:**
- Produces: `TraceController.observeStream(options: GenerateOptions, next: () => AsyncIterable<StreamChunk>): AsyncIterable<StreamChunk>`.
- Consumes: `BlockAssembler` (from `@deepseek-ai/dsh-llm`), `formatRequestMessages`, `formatAssistantMessage` (Task 2), `describeFinish`, `describeThrownError`, `toUsageDetails` (Task 3), `currentSession` option, turn/step state from Task 7.

- [ ] **Step 1: Write failing generation tests in `packages/telemetry/langfuse/tests/controller-generations.spec.ts`**

Use a helper `chunksToIterable(chunks)` and collect the wrapper's output with `for await`. Pin:
1. **Conversation generation in an open turn:** feed `turn/start`, `step/start {step:1}`; call `observeStream({provider:'mock', model:'mock-model', messages:[system,user], tools:[schema], temperature:0.2, maxTokens:50, reasoningEffort:'high', sessionId: session.id}, () => stream)` where stream yields `block-start`/`reasoning-delta`/`block-end(reasoning)`, `block-start`/`tool-call-delta`/`block-end(tool-call)`, `usage {inputTokens:11,outputTokens:3,cacheReadTokens:2}`, `finish {kind:'tool-calls'}`. Assert chunks yielded unchanged and equal input array; observation: name `generate-response`, asType `generation`, `isRoot:false`, `parentSpanContext` = turn root spanContext, identity = turn identity, startTime set, initial input = `formatRequestMessages(...)`, `model:'mock-model'`, `modelParameters` includes `temperature:0.2`, `maxTokens:50`, `reasoningEffort:'high'`; metadata `{ provider:'mock', turn:1, step:1, attempt:1, session_id:String(session.id), temperature:0.2, maxTokens:50, reasoningEffort:'high', tools:[schema] }`; finish update output `[formatAssistantMessage(blocks)]` with thinking + tool_calls, `usageDetails {input:11,output:3,cache_read:2,total:16}`, `completionStartTime` set to first chunk time, `level:'DEFAULT'`, metadata `finish_reason:'tool-calls'`; observation ended.
2. **Retry attempts:** call twice in same step with first stream yielding partial text delta then `finish {kind:'error', failure:{message:'boom', code:'SERVER', status:503, requestId:'req-1'}}` (no block-end), second yielding text block + `finish {kind:'stop'}`. Assert first generation metadata attempt 1, level `ERROR`, status `boom`, output partial text from interrupted blocks, metadata includes `finish_reason:'error'`, `error_code:'SERVER'`, `http_status:503`, `request_id:'req-1'`; second generation attempt 2, level `DEFAULT`, output text. Assert `assistant/attempt` events are not listened to (no duplicate observations).
3. **Auxiliary call inside step:** same open step, call with `purpose:'auto-review'`. Assert name `generate-auto-review`, metadata includes `purpose:'auto-review'`, `turn:1`, `step:1`, `session_id`, and NO `attempt`; a following conversation call still has `attempt:1` (auxiliary did not increment). Compaction purpose similarly names `generate-compaction`.
4. **Standalone auxiliary call:** session exists but no turn open; call with `purpose:'session-title'` and `sessionId`. Assert one generation observation with `isRoot:true`, no `parentSpanContext`, identity `{sessionId: lineage.langfuseSessionId, userId, traceName:'generate-session-title'}`, name `generate-session-title`, metadata omits `turn`/`step`/`attempt` but includes `purpose` and `session_id`. With `sessionId` absent and `currentSession` returning undefined, identity omits `sessionId` and trace still starts as root `generate-response`.
5. **Thrown stream error:** downstream async generator throws `new Error('stream crashed')` after yielding one text delta; assert the same error instance rejects/propagates from the wrapper, chunks before the error were yielded, observation level `ERROR`, status `stream crashed`, output partial text, ended once.
6. **Containment:** fake backend `start` throws → `observeStream` still yields every downstream chunk unchanged and logs; backend `update`/`end` throws → chunks unchanged, no throw; consumer breaks out of the `for await` early after one chunk → observation is ended with `WARNING`, status `stream ended early`, no double end.
7. **`completionStartTime`:** first chunk timestamp is before end; a stream with no chunks still ends with default finish and no completionStartTime.

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/controller-generations.spec.ts`

Expected: FAIL — `observeStream` missing.

- [ ] **Step 3: Implement `observeStream` in `src/controller.ts`**

Implement an async generator returned by `observeStream`:
- Before iteration, compute session state (`options.sessionId ?? currentSession?.()`), open turn state, and generation parent/identity/name/metadata/attempt as specified. Wrap all instrumentation setup in `contained`; if it fails, keep skipping instrumentation.
- Always call `next()` exactly once and iterate it inside `try`. For each chunk, feed a `BlockAssembler` inside containment, record the first chunk time, and `yield chunk` unconditionally. After normal completion, compute finish/usage/blocks (use `interruptedBlocks()` when finish kind is `error` or `aborted`, otherwise `blocks()`), build the final update (`output` when formatter returns a message, `usageDetails`, `completionStartTime`, `level`/`statusMessage` from `describeFinish`, metadata `finish_reason` and failure facts `error_code`/`http_status`/`request_id` when present), and end. On thrown error, apply `ERROR` + `describeThrownError(error)`, partial output from `interruptedBlocks()`, metadata `finish_reason:'thrown'` plus `error_code` when the error has a non-empty string `code`, end, and rethrow the exact error value. In a `finally`, if the observation is still un-settled (consumer closed early), end it with `WARNING` and status `stream ended early`. Every instrumentation action after setup goes through containment so no SDK error replaces chunks or errors.
- Attempt rule: on conversation calls (`purpose` absent/empty) with an open `step`, increment `step.conversationAttempts` and set metadata `attempt`; calls with a purpose never increment or set `attempt`. Include `turn`/`step` metadata only while the corresponding state is open. Standalone calls use `isRoot:true`, `parentSpanContext: undefined`, identity `{ sessionId: lineageRootId or undefined, userId, traceName: name }`, and no `turn`/`step`/`attempt` metadata.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/controller-generations.spec.ts`

Expected: PASS.

---

### Task 9: Model-requested tool observations (`controller.ts`)

**Files:**
- Modify: `packages/telemetry/langfuse/src/controller.ts`
- Create: `packages/telemetry/langfuse/tests/controller-tools.spec.ts`

**Interfaces:**
- Produces (internal record extended across Tasks 10–11): `PendingToolCall` `{ callId: ToolCallId; name: string; arguments: string; turn: number; step: number; startTime: number; parentRoot: ObservationHandle; identity: TraceIdentity; sessionId: SessionId; suppressed: boolean; subagent?: SubagentCorrelation }`.
- Consumes: `formatToolResultContent` (Task 2), `describeThrownError` (Task 3), session `tool/call` and `tool/result` events.

- [ ] **Step 1: Write failing tool tests in `packages/telemetry/langfuse/tests/controller-tools.spec.ts`**

Pin:
1. **Deferred materialization and timing:** open turn/step, emit `tool/call {turn, step, callId:'call-1', name:'read', arguments:'{"path":"a.txt"}'}` at time `t1`; assert no tool observation started yet. Emit `tool/result` with text content `file body` at time `t2` (valid `sourceEventSeqs`). Assert one `tool` observation: name `read`, asType `tool`, `isRoot:false`, `parentSpanContext` = turn root spanContext, identity = turn identity, startTime `new Date(t1)`, end `new Date(t2)`, input parsed object `{path:'a.txt'}`, output `file body`, level `DEFAULT`, metadata `{ call_id:'call-1', session_id, turn:1, step:1 }`.
2. **Invalid JSON arguments:** `arguments:'not json'` becomes input string `'not json'`.
3. **Failed tool result:** `isError:true`, error `{name:'ReadFileError', code:'ENOENT', reason:'missing'}` and result text `tool failed`; assert level `ERROR`, statusMessage `missing`, metadata includes `error_name:'ReadFileError'`, `error_code:'ENOENT'`, `error_reason:'missing'`; without `reason` statusMessage falls back to result text.
4. **Multiple pending calls in a step:** two `tool/call`s resolve independently in reverse order; both become children of the same turn root with their own bounds; call ids map correctly.
5. **Missing result closure:** open call then `turn/end` without result → observation materialized with level `ERROR`, status `tool result missing (turn ended)`, startTime call time, endTime turn end time. Repeat assertions for `session/disposed` (status `tool result missing (session disposed)`) and `controller.dispose()` (status `tool result missing (tracing disposed)`); each pending call closes once.
6. **Suppressed pending call:** if a pending record has `suppressed: true` set (test sets it via internal behavior in Task 10; in this task assert through a public path only if already exposed—otherwise defer this assertion to Task 10).
7. **Orphan tool events:** `tool/result` with no matching pending call or `tool/call` without an open matching turn is ignored (no observation, no throw).

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/controller-tools.spec.ts`

Expected: FAIL — no tool observations.

- [ ] **Step 3: Implement tool handling in `src/controller.ts`**

- On `tool/call` with an active turn whose `turn` matches `event.data.turn`, store a `PendingToolCall` in the turn's pending map; do not start an observation.
- On `tool/result`, look up by `callId`; remove it; if absent or `suppressed` return. Otherwise materialize via one helper `materializeTool(sessionState, turnState, pending, outcome)` that starts a `tool` observation (`isRoot:false`, parent = `pending.parentRoot.spanContext`, identity `pending.identity`, startTime `new Date(pending.startTime)`) with input (parsed JSON value when `JSON.parse(arguments)` succeeds, otherwise the raw string), output `formatToolResultContent(message.content)`, level/status/metadata per spec, then ends at `new Date(event.time)`.
- Missing results: shared `closePendingTools(sessionState, turnState, status, time)` materializes every unsuppressed pending call with that `ERROR` status and end time, then clears the map. Call from `turn/end`, `onSessionDisposed`, and `dispose`. Ensure a call removed on result cannot close twice.
- Suppression flag exists on the record; when true, materialization and closure create no observation (Task 10 sets it).

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/controller-tools.spec.ts`

Expected: PASS.

---

### Task 10: Subagent lineage, nesting, and tool-execution correlation (`controller.ts`)

**Files:**
- Modify: `packages/telemetry/langfuse/src/controller.ts`
- Modify: `packages/telemetry/langfuse/src/mapping.ts` (only if `describeSubagentStop` needs adjusting; it is already implemented in Task 3)
- Create: `packages/telemetry/langfuse/tests/controller-subagents.spec.ts`

**Interfaces:**
- Produces:
  - `TraceController.runTool(exec: ToolDispatchExecution, next: () => Promise<ToolExecutionResult>): Promise<ToolExecutionResult>`
  - `TraceController.onSubagentStart(info: SubagentRunInfo): void`
  - `TraceController.onSubagentEnd(info: SubagentRunEndInfo): void`
  - `SubagentCorrelation` `{ readonly runId: SubagentRunId; readonly provider: string; readonly local: boolean; readonly fresh: boolean }` stored on pending calls/activation state.
  - Activation state keyed by child Session id: `{ readonly runId; readonly provider; readonly local; readonly parentSessionId; readonly parentTurn?: { root: ObservationHandle; identity: TraceIdentity }; startedAt; fresh: boolean }`; external activation observations keyed by run id.
- Consumes: `AsyncLocalStorage` from `node:async_hooks`; `ToolDispatchExecution`, `ToolExecutionResult` from `@deepseek-ai/dsh-tools`; `SubagentRunInfo`, `SubagentRunEndInfo`, `SubagentRunId` from `@deepseek-ai/dsh-subagent`; `ToolExecutionToken` type from `@deepseek-ai/dsh-tools`; `describeSubagentStop` and `formatAssistantMessage`; lineage.

- [ ] **Step 1: Write failing subagent tests in `packages/telemetry/langfuse/tests/controller-subagents.spec.ts`**

Build minimal `ToolDispatchExecution` fixtures with a branded symbol token, `callId`, `rootCallId`, `name`, `arguments`, `agent` (real agent or fake with `session`), and `signal`. Tests:
1. **Fresh local spawn suppresses dispatch tool and nests child:** create parent root session and parent turn/step/tool call `subagent` pending (`tool/call` event). Run `controller.runTool(exec, async () => { controller.onSubagentStart({runId,provider:'spawn',parentSessionId:parentId,id:childId,local:true}); controller.onSessionEvent(parent, catalogEvent(childId,'worker')); return result })` (call `onSessionCreated` for child header `{origin:'subagent', parentSession:parentId, delegationDepth:1}` either before or inside; order that matches production is child created before `subagent/start`, catalog appended after). Then emit parent `tool/result` for the dispatch call: assert NO `tool` observation named `subagent` was materialized. Emit child `turn/start`/`step/start`/`user/message`/`assistant/message`/`turn/end`: assert child turn root `agent` observation named `subagent-turn:worker`, `isRoot:false`, `parentSpanContext` = parent turn root spanContext, identity `{sessionId: parent langfuse root, userId, traceName:'agent-turn'}` (same trace as parent), metadata includes `agent_name:'worker'`, `agent_path:'worker'`, `parent_session_id:String(parentId)`, `delegation_depth:1`, `origin:'subagent'`, `subagent_run_id:String(runId)`, `subagent_provider:'spawn'`, `subagent_local:true`. A second child turn while activation is still active uses the same recorded parent turn root spanContext (even if parent turn ended in between).
2. **Cold resume keeps `send_message` tool observation:** run a second `runTool` for a `send_message` call while `onSubagentStart` fires for the existing child but NO `subagent/catalog` event occurs in that execution. Assert the `send_message` tool observation IS materialized after its `tool/result`. Child turn created by this activation nests under the parent turn active during that `send_message` execution. Metadata carries `subagent_*` fields.
3. **External subagent activation:** run `runTool` for dispatch call; inside `next`, call `onSubagentStart({local:false, provider:'acp', ...})` then emit catalog event naming child `external-worker`. Assert no dispatch `tool` observation after its `tool/result`; one `agent` observation named `subagent-run:external-worker` created under parent turn root (`isRoot:false`, parent span context = parent turn root), input from the correlated exec arguments, metadata with `subagent_local:false` etc.; after `onSubagentEnd({..., stopReason:'completed', lastAssistantMessage:[{type:'text',text:'external answer'}]})` observation updated with output `[formatAssistantMessage(...)]`, level from `describeSubagentStop`, and ended. Test `stopReason:'error'` sets level `ERROR` status `subagent ended: error`; unnamed external fallback name `subagent-run`.
4. **Activation outside any open parent turn:** `onSubagentStart` with no active parent turn then child `turn/start` → child root is standalone (`isRoot:true`, no parentSpanContext) with `subagent-turn:<name>` identity traceName same; metadata includes subagent fields.
5. **Non-fresh continuation does not suppress:** an activation with no catalog event and no fresh marker leaves the tool observation intact (covered by test 2); an activation whose child had an earlier catalog entry from a previous turn also keeps the new tool observation (catalog event must occur inside the same `runTool` execution).
6. **`runTool` transparency:** when no agent/session is present or instrumentation throws, `next()` runs once and its resolved value, rejection, and signal are unchanged; finally the ALS store is cleared.

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/controller-subagents.spec.ts`

Expected: FAIL — methods missing.

- [ ] **Step 3: Implement subagent/correlation support in `src/controller.ts`**

- Add `private readonly toolContext = new AsyncLocalStorage<ToolExecutionContext>()` and `runTool`: if `exec.agent === undefined`, return `next()`; build a store `{ sessionId: exec.agent.session.id, callId: exec.callId, rootCallId: exec.rootCallId ?? exec.callId, name: exec.name, arguments: exec.arguments, token: exec.token, parent: exec.parent, freshChildren: new Set<SessionId>(), catalogedChildren: new Set<SessionId>(), activations: new Map<SessionId, { runId; pendingCallId }>() }`; create it inside containment; run `next()` inside `toolContext.run(store, next)` (or call `next()` directly if store creation failed); return/throw transparently.
- On `session/event` for `subagent/catalog`: after lineage registration, look up `toolContext.getStore()`; if store exists and `session.id === store.sessionId` (catalog event on the executing parent Session), add `event.data.childId` to `store.catalogedChildren`; if an activation for that child recorded in the store exists, mark the activation fresh and set `suppressed = true` on the correlated pending parent tool call (look up by `store.callId` in active parent turn). Also mark fresh when `event.data.childId` is later observed in `onSubagentStart` with catalog already in store.
- `onSubagentStart(info)`: find parent session state/turn; read ALS store (if present and `store.sessionId === info.parentSessionId`); record activation state in `activationsByChild.set(info.id, {...})` with parent turn root snapshot (`{ root: parentTurn.root, identity: parentTurn.identity }`) when open, `fresh` false; record in `store.activations` when store exists; attach `subagent` correlation to the correlated pending tool call (find by `store.callId`) but do not suppress yet unless `store.catalogedChildren.has(info.id)` (catalog may have arrived after start—if so mark fresh/suppress now). For `local:false`, also create the external `agent` observation now: parent resolution = parent turn root if open else standalone; name from `lineage.childPath(parentId, info.id)` → `subagent-run:<path>` else `subagent-run`; input = correlated arguments (parsed/raw from the pending call or store arguments); metadata includes parent/session/subagent fields and agent name/path when known; identity = parent turn identity or standalone identity with traceName = observation name and sessionId = parent lineage root id when known; store handle by `runId`.
- `onSubagentEnd(info)`: if external activation handle exists, update with output (when `lastAssistantMessage` defined) `[formatAssistantMessage(...)]` (if formatter returns undefined use none), level/status from `describeSubagentStop(info.stopReason)`, metadata `{ subagent_stop_reason: info.stopReason }`, end at now; remove external handle. Remove activation state for `info.id` only when its `runId` matches (keep newer activation). Do not end local child turns here (they end on their own `turn/end`).
- `turn/start`: before starting root, look up `activationsByChild.get(session.id)`. If an activation exists and has `parentTurn`, start root with `isRoot:false`, `parentSpanContext = activation.parentTurn.root.spanContext`, identity = activation.parentTurn.identity (so same traceId and traceName), and add subagent metadata fields (`subagent_run_id`, `subagent_provider`, `subagent_local`) alongside normal metadata; otherwise `isRoot:true` as before. Include `agent_name`/`agent_path` from lineage.
- Add `error_name`/`error_code`/`error_reason` metadata for tool errors; keep existing Task 9 expectations.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/controller-subagents.spec.ts`

Expected: PASS. Also rerun Tasks 7–9 tests to confirm no regressions.

---

### Task 11: Program-internal tool executions (`controller.ts`)

**Files:**
- Modify: `packages/telemetry/langfuse/src/controller.ts`
- Create: `packages/telemetry/langfuse/tests/controller-inner-tools.spec.ts`

**Interfaces:**
- Produces: `TraceController.onToolResult(exec: Readonly<ToolExecution>, result: Readonly<ToolExecutionResult>): void`; program-call tracking keyed by `ToolExecutionToken` and root call id.
- Consumes: `ToolExecution`, `ToolExecutionResult`, `ToolExecutionToken` from `@deepseek-ai/dsh-tools`; existing pending tool materialization.

- [ ] **Step 1: Write failing inner-tool tests in `packages/telemetry/langfuse/tests/controller-inner-tools.spec.ts`**

Use fake `ToolExecution`/`ToolDispatchExecution` fixtures. Pin:
1. **Nested program call:** open parent turn/step and pending model-direct `run_code` call (`callId:'root-call'`, token `T0`). Inside `controller.runTool(rootExec, async () => { const innerExec = execWith({callId:'inner-1', rootCallId:'root-call', parent:T0, token:T1, name:'read', arguments:{path:'x'}}); await controller.runTool(innerExec, async () => result); controller.onToolResult(innerExec, { content:[{type:'text',text:'inner body'}], isError:false }); return rootDispatchResult })`. Then emit parent session `tool/result` for `root-call`. Assert:
   - Exactly one `tool` observation for the model-direct call named `run_code` (no duplicate from `runTool`).
   - One nested `tool` observation named `read` with `parentSpanContext` = the `run_code` observation's spanContext, isRoot false, input `{path:'x'}`, output `inner body`, metadata with `call_id:'inner-1'`, `session_id`, `turn`, `step`, started and ended with recorded execution times.
   - The inner observation is not created before the root observation materializes; after materialization it is ended.
2. **Deeper nesting:** inner call `T1` with child `T2` (`parent:T1`, name `bash`) becomes a child of the `read` observation, not a sibling of `run_code`.
3. **Failed inner call:** `isError:true` with error text/level `ERROR`; error metadata uses the final `tools/result` outcome. If `tools/result` never arrives for an inner call (only dispatch promise resolves), no inner observation is fabricated, or if recorded incomplete it is dropped cleanly—assert no unended observations.
4. **Root closure without result:** pending `run_code` closed at turn end/`dispose` still materializes completed inner calls under the closed root observation with the recorded times.
5. **Containment:** `onToolResult` with unknown execution ignores; a backend throwing while creating inner observations logs and never throws into the caller.

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/controller-inner-tools.spec.ts`

Expected: FAIL — `onToolResult` missing / no nested observations.

- [ ] **Step 3: Implement program-call tracking in `src/controller.ts`**

- In `runTool`, for model-direct executions (`exec.parent === undefined`) record `exec.token` → `{ sessionId, callId, rootCallId }` in a per-controller map so nested calls can resolve their enclosing root call. For program executions (`exec.parent !== undefined`), inside containment record a pending inner record `{ token, callId, rootCallId: exec.rootCallId ?? exec.callId, name, arguments: exec.arguments, startTime: Date.now(), parentToken: exec.parent, sessionId }` in per-session state; return `next()` transparently; on rejection remove the pending inner record (no observation).
- Add `onToolResult(exec, result)`: ignore when `exec.parent === undefined` (model-direct outcome is materialized from session events). For program executions, look up the pending inner record by `exec.token`; if absent ignore; move it to a completed list under its root call id with `{ ..., content: result.content, isError: result.isError, error: result.error, endTime: Date.now() }`. Clean up any controller maps for the token.
- Extend `materializeTool` and `closePendingTools` so after creating the root observation they also materialize completed inner records whose `rootCallId` equals the root call's `callId` (or empty when suppressed): sort by start time; build a map token → observation handle; for each record choose parent observation = token map for `parentToken` if present else the root observation, create a `tool` observation with `isRoot:false`, `parentSpanContext: parent.spanContext`, same identity as root turn, startTime record start, input record arguments (already parsed JSON), output `formatToolResultContent(result.content)`, level `ERROR` when `isError` with status from result error/result text, metadata `{ call_id, session_id, turn, step, ...(error_name/error_code/error_reason when available) }`, end at record end time. Clear completed records for that root after materialization so duplicate root closure cannot duplicate them.
- Ensure no runtime mutations of `exec`/`result` and all instrumentation is inside containment.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/controller-inner-tools.spec.ts`

Expected: PASS. Also rerun Tasks 7–10 tests.

---

### Task 12: Plugin wiring, service lifecycle, and real Loader composition

**Files:**
- Create: `packages/telemetry/langfuse/src/wiring.ts`
- Modify: `packages/telemetry/langfuse/src/index.ts`
- Create: `packages/telemetry/langfuse/tests/wiring.spec.ts`
- Create: `packages/telemetry/langfuse/tests/plugin.spec.ts`
- Create: `packages/telemetry/langfuse/tests/fixtures/langfuse-mock-llm.ts`
- Create: `packages/telemetry/langfuse/tests/fixtures/langfuse.patch.yml`
- Create: `packages/telemetry/langfuse/tests/fixtures/driver.ts`
- Create: `packages/telemetry/langfuse/tests/loader-composition.e2e.ts`

**Interfaces:**
- Produces from `src/wiring.ts`:
  - `export interface TracingHandlers { onSessionCreated(session: Session): void; onSessionEvent(session: Session, event: SessionEvent): void; onSessionDisposed(session: Session): void; onSubagentStart(info: SubagentRunInfo): void; onSubagentEnd(info: SubagentRunEndInfo): void; onToolResult(exec: Readonly<ToolExecution>, result: Readonly<ToolExecutionResult>): void; observeStream(options: GenerateOptions, next: () => AsyncIterable<StreamChunk>): AsyncIterable<StreamChunk>; runTool(exec: ToolDispatchExecution, next: () => Promise<ToolExecutionResult>): Promise<ToolExecutionResult> }`
  - `export function wireTracing(ctx: Context, handlers: TracingHandlers): void`
- Final `src/index.ts`: Service `LangfuseTracing` constructs resolved config, `LangfuseBackend`, `TraceController`, registers disposal effect (`controller.dispose()` then `await backend.shutdown(resolved.shutdownTimeoutMillis)`), and calls `wireTracing(ctx, controller)`. `currentSession` callback is `() => ctx.get('agents')?.currentInitiator()?.session.id`. Still exports only default class plus type `Config`.

- [ ] **Step 1: Write failing wiring/plugin tests**

`tests/wiring.spec.ts`: use a real `Context`, a recording `TracingHandlers` spy object, `wireTracing(ctx, handlers)`, and emit/dispatch each event:
- `ctx.emit('session/created', session)` / `session/event` / `session/disposed`; `ctx.emit('tools/result', exec, result)`; `ctx.emit('subagent/start', info)` / `subagent/end`; call `ctx.waterfall` for `llm/stream`? Easier: mount `LlmRuntime` + adapter and call `ctx.llm.stream(options)`; for `tools/execute`, mount `ToolRuntime` and invoke a registered tool through `ctx.tools.execute` or emit via pipeline; alternatively register handlers and directly verify the listener registration by dispatching through real services in plugin test. At minimum assert each handler method is called with the same arguments (use `ctx.emit` for emit events and `ctx.waterfall`/service for waterfalls) and that `wireTracing` uses global listeners.

`tests/plugin.spec.ts`: mount `LangfuseTracing` with a local mock collector URL (reuse a small helper or `node:http` server), assert `ctx.langfuseTracing` exists; emit a minimal Session turn/stream/tool path through real services or events; dispose the fiber and assert service removed (`ctx.get('langfuseTracing')` undefined), backend flushed (collector got spans if any), and duplicate mount rejects. Cover the listener callbacks via wiring spec and the constructor/disposal branch via plugin spec so `src/index.ts` and `src/wiring.ts` reach 100% coverage.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/wiring.spec.ts packages/telemetry/langfuse/tests/plugin.spec.ts`

Expected: FAIL — wiring/index not implemented.

- [ ] **Step 3: Implement `wiring.ts`, final `index.ts`, and fixtures**

`wireTracing` registers listeners on `ctx` with `{ global: true }`:
```ts ignore-check
ctx.on('session/created', session => handlers.onSessionCreated(session), { global: true })
ctx.on('session/event', (session, event) => handlers.onSessionEvent(session, event), { global: true })
ctx.on('session/disposed', session => handlers.onSessionDisposed(session), { global: true })
ctx.on('llm/stream', (options, next) => handlers.observeStream(options, next), { global: true })
ctx.on('tools/execute', (exec, next) => handlers.runTool(exec, next), { global: true })
ctx.on('tools/result', (exec, result) => handlers.onToolResult(exec, result), { global: true })
ctx.on('subagent/start', info => handlers.onSubagentStart(info), { global: true })
ctx.on('subagent/end', info => handlers.onSubagentEnd(info), { global: true })
```
Final `index.ts` imports `ConfigSchema`, `resolveLangfuseConfig`; creates `LangfuseBackend` and `TraceController`; registers an async disposal effect that calls `controller.dispose()` then awaits `backend.shutdown(resolved.shutdownTimeoutMillis)`; calls `wireTracing`. If listener wiring throws during construction, ensure backend shutdown/provider clearing is triggered (or construct after listeners and rely on Cordis rollback plus backend idempotent shutdown).

Create test fixtures for the real Loader composition:
- `langfuse.patch.yml`: modeled on `packages/session/session-telemetry-otel/tests/fixtures/telemetry.patch.yml` over the shipped `headless` profile. Disable `headless-startup` and `headless-runner`; configure `agent-loop` agent `main` provider/model `langfuse-mock`; isolate `session-persistence-jsonl` root `./.sessions` with `compression: none`; insert `logger-console`, the mock adapter fixture at relative path `../../../../test-support/loader-smoke/tests/fixtures/cli-mock-llm.ts`? Replace with our `./langfuse-mock-llm.ts` relative path `'./langfuse-mock-llm.ts'` (verify resolution convention against the telemetry fixture) and the Langfuse row:
  ```yaml
  - id: langfuse
    name: '../../src/index.ts'
    config:
      publicKey: pk-lf-e2e
      secretKey: sk-lf-e2e
      baseUrl: !!js process.env.LANGFUSE_E2E_URL
      shutdownTimeoutMillis: 3000
      flushIntervalSeconds: 60
  ```
  Also patch `sandbox-policy` mode from `DSH_PERMISSION_MODE ?? 'workspace-write'` with `workspaceRoot: !!js process.cwd()` like the telemetry fixture.
- `langfuse-mock-llm.ts`: `LlmAdapter` registered as `langfuse-mock` (copy `resolveModel` shape from `cli-mock-llm.ts`). Track root Session id as the first non-purpose Session seen and per-Session request counts. Behavior:
  - `purpose === 'session-title'` → text response `Session title`.
  - Child Session (any Session id other than the first) → text response `Child complete.` with usage `{inputTokens:3, outputTokens:2}` and finish `stop`.
  - Root request 1 → finish `{kind:'error', failure:{message:'simulated failure', code:'SERVER'}}` (no content; default retry policy retries after a short backoff).
  - Root request 2 → reasoning block + tool-call block for the platform shell tool (`bash` or `pwsh`) with arguments `{"command":"exit 1","description":"Fail a tool call"}` and finish `tool-calls`, usage `{inputTokens:5, outputTokens:2}`.
  - Root request 3 → tool-call block `subagent` with arguments `{"description":"delegate child work","name":"worker","prompt":"child task"}` and finish `tool-calls`.
  - Root request ≥4 → text response `Root complete.` with reasoning block and finish `stop`, usage `{inputTokens:4, outputTokens:2, cacheReadTokens:1}`.
- `driver.ts`: start a `node:http` collector unless `process.env.LANGFUSE_E2E_EXTERNAL_URL` is set (when set, use it as base URL and leave captures empty); otherwise set `process.env.LANGFUSE_E2E_URL = http://127.0.0.1:<port>` (base URL without `/api/...`). Boot the shipped `headless` profile via `bootProductionProfile` from `packages/test-support/loader-smoke/tests/fixtures/production-profile.ts` with `overlayPaths:[resolveConfigPath(configPath, undefined)]`; call `runFixtureTurn(ctx, {task:'trace this turn'})`; wait until a subagent Session exists and its log has `turn/end` and root agent is idle again (poll with small sleeps and deadline), then run one standalone auxiliary request through `ctx.llm.stream` with `{ provider:'langfuse-mock', model:'langfuse-mock', sessionId: rootAgent.session.id, purpose:'session-title', messages:[{role:'user', content:[{type:'text', text:'Name this session'}]}] }` and consume chunks; dispose `ctx.fiber` (which flushes the Langfuse backend); write captures JSON to `./otlp-captures.json` when a local collector ran; close the server. Declare any needed `LlmRequestPurposeMap` merge for `'session-title'` locally if the type is not already loaded.
- `loader-composition.e2e.ts`: use `runLoaderSmoke` and parse captures; assert:
  - Collector received spans under scope `langfuse-sdk` (or Langfuse tracer scope) with resource `service.name: deepseek-harness`.
  - At least one root trace `agent-turn` with a generation `generate-response` attempt 1 at level `ERROR` (`finish_reason:'error'`) followed by attempt 2/3/4 generations; a failed `tool` observation for the shell tool with `level:'ERROR'`; a root trace generation input containing the user task and output `Root complete.`.
  - A subagent `agent` observation `subagent-turn:worker` nested in the parent trace (`parentSpanId` = parent `agent-turn` spanId, same traceId), with its own `generate-response` child and metadata `agent_path:'worker'`, `subagent_provider:'spawn'`, `subagent_local:true`, and shared `session.id` equal to the root Session id; no `tool` observation named `subagent` exists for the fresh spawn.
  - A standalone trace named `generate-session-title` with root observation `generate-session-title` and `session.id` equal to the root session id, no `turn`/`step`/`attempt` metadata.
  - Tool observation `bash`/`pwsh` is a sibling of the generations under the parent `agent-turn` (same parentSpanId), with input parsed arguments and output containing the failure text.
  - All spans are captured even though `flushIntervalSeconds: 60` proves disposal flush.
  - stderr contains no `UNHANDLED`.

- [ ] **Step 4: Run unit tests and the e2e composition test**

Run: `pnpm exec vitest run packages/telemetry/langfuse/tests/wiring.spec.ts packages/telemetry/langfuse/tests/plugin.spec.ts`

Expected: PASS.

Run: `pnpm exec vitest run --config vitest.e2e.config.ts packages/telemetry/langfuse/tests/loader-composition.e2e.ts`

Expected: PASS (after `pnpm install` registers workspace links; if the overlay relative path or plugin resolution differs, mirror the telemetry fixture's relative-path convention).

---

### Task 13: Documentation, model-experience allowlist, config catalog, and package checks

**Files:**
- Create: `packages/telemetry/langfuse/README.md`, `README.zh.md`, `README.i18n.yaml`
- Modify: `packages/telemetry/README.md`, `README.zh.md`, `README.i18n.yaml`
- Modify: `scripts/verify-package-readme-model-experience.ts` (add sentence allowlist entry)
- Modify: `docs/config-catalog.md`, `docs/config-catalog.zh.md`, `docs/config-catalog.i18n.yaml` via `pnpm run gen-config-catalog`

**Interfaces:**
- Consumes: package behavior/config from Tasks 1–12; docs conventions in `docs/AGENTS.md`, `docs/cookbook/adding-a-package.md`, and `.agents/skills/dsh-doc-writing/`.

- [ ] **Step 1: Write the package README pair**

Create `README.md` with `kind: "package-bundle"` frontmatter, a ≤100-word Summary, and sections following the bundle template: Summary, Table of Contents, Use this package (install into a profile with `pnpm dsh plugin --profile web add ./packages/telemetry/langfuse` or add the `langfuse` row/profile patch with env-mapped config; configuration table covering every `Config` field; trace structure naming/structure summary; privacy and masking; local development with `langfuse-lite serve` and `LANGFUSE_*` env; viewing traces), Understand the implementation (source map: `config.ts`, `format.ts`, `mapping.ts`, `mask.ts`, `backend.ts`, `lineage.ts`, `controller.ts`, `wiring.ts`, `index.ts`), Further Exploration (spec, Langfuse trace best-practices link, OTel subsystem/telemetry group), Model Experience (`None, as the plugin observes existing model requests and Session activity and exports traces without contributing model context.` + `#### KV Cache effect` paragraph), Known Limitations and Deferred Work (best-effort delivery/no durable outbox, in-progress turns and stored history not replayed, external subagent internals not traced, non-text media represented as placeholders, masking/truncation only from configured patterns and limits), and Dev Note `None`. Create the structurally mirrored `README.zh.md` with the language switcher `[English](README.md) | 中文`, then run `pnpm run verify-translation-pairing --write packages/telemetry/langfuse/README.md`.

- [ ] **Step 2: Update telemetry group README and allowlists/catalog**

Add the `langfuse` row to `packages/telemetry/README.md` and `README.zh.md` package table with matching link/cell structure, re-record with `pnpm run verify-translation-pairing --write packages/telemetry/README.md`. Add to `SENTENCE_MODEL_EXPERIENCE`:

```ts ignore-check
'packages/telemetry/langfuse': { kind: 'none', reason: 'The plugin observes existing model requests and Session activity and sends traces outward without changing model context.' },
```

Run `pnpm run gen-config-catalog` to update both catalog pages and their pairing record.

- [ ] **Step 3: Run documentation and package gates**

Run:
```sh
pnpm run verify-md-wrap
pnpm run verify-md-links
pnpm run verify-package-readme-summaries
pnpm run verify-package-readme-model-experience
pnpm run verify-package-readme-limitations
pnpm run verify-translation-pairing packages/telemetry/langfuse/README.md packages/telemetry/README.md docs/config-catalog.md
pnpm run verify-config-catalog
pnpm run verify-package-meta
pnpm run verify-locale-metadata
pnpm run constraints
pnpm run verify-product-use
pnpm run verify-default-product-isolation
pnpm run verify-cordis-config
```
Expected: all PASS. Fix any reported drift (for example exact `files` order, locale punctuation, config catalog keys/JSDoc) in the owning file rather than suppressing checks.

---

### Task 14: End-to-end Langfuse self-audit with `langfuse-lite` and final verification

**Files:**
- No repository source changes required unless the audit finds a gap; any fix goes back into the owning module/tests from Tasks 2–12.
- Uses `packages/telemetry/langfuse/tests/fixtures/driver.ts` with `LANGFUSE_E2E_EXTERNAL_URL`.
- Temporary audit runner outside tracked files (for example under `.superpowers/langfuse-audit/`, which is ignored) that calls `runLoaderSmoke` with the driver and env `LANGFUSE_E2E_EXTERNAL_URL=http://127.0.0.1:3000`.

- [ ] **Step 1: Run the instrumented path against `langfuse-lite`**

Start the local emulator in the background: `npx -y langfuse-lite serve` (default `http://127.0.0.1:3000`, data in `./.langfuse/lite.db`; run it from a temporary directory so the repo stays clean). Set placeholder credentials `LANGFUSE_PUBLIC_KEY=pk-lf-local`, `LANGFUSE_SECRET_KEY=sk-lf-local`, `LANGFUSE_BASE_URL=http://127.0.0.1:3000`. Run the e2e driver through `runLoaderSmoke` with `LANGFUSE_E2E_EXTERNAL_URL=http://127.0.0.1:3000` (the driver skips its mock collector and points the plugin at the emulator). Wait for the subagent turn and shutdown flush to complete.

- [ ] **Step 2: Fetch and inspect the produced traces**

Run `npx -y langfuse-lite observations` to find the newest trace ids, then `npx -y langfuse-lite tree <traceId>` for each relevant trace (root turn, subagent nested turn, standalone auxiliary call). Confirm the expected observation tree, types, names, inputs/outputs, reasoning/thinking, tool calls/results, model name, token usage keys, error levels, session grouping, and subagent nesting.

- [ ] **Step 3: Audit against current Langfuse best-practices documentation**

Fetch the guidance fresh: `curl -sL https://langfuse.com/docs/observability/best-practices.md` (read it, do not rely on memory). Audit each observation asking whether a reviewer has all data needed to understand the agent's context and decisions at each generation and tool call: observation types/names, nesting (tools as siblings of generations under the agent, subagents as nested agent observations), thinking captured, non-aggregated per-invocation generations, model/token/cost data, meaningful root input/output, sessions/users/environment, errors, privacy/masking. Fix every gap found in the owning module with a test, rerun the composition test and the `langfuse-lite` scenario, re-fetch the trace, and repeat until it matches the guidance. Record the audited trace ids and the gaps fixed for the final report.

- [ ] **Step 4: Final verification commands and report**

Run:
```sh
pnpm exec vitest run --coverage packages/telemetry/langfuse/tests
pnpm exec vitest run --config vitest.e2e.config.ts packages/telemetry/langfuse/tests/loader-composition.e2e.ts
pnpm run typecheck
pnpm run lint
pnpm run build
pnpm run build:check
pnpm run verify-package-dependencies
pnpm run verify-translation-pairing packages/telemetry/langfuse/README.md packages/telemetry/README.md docs/config-catalog.md
pnpm run verify-config-catalog
pnpm run verify-cordis-config
pnpm run verify-product-use
pnpm run verify-default-product-isolation
```
Expected: all pass (build:check and typecheck after the latest build:artifacts/build run; when running full coverage locally, `pnpm exec vitest run --coverage packages/telemetry/langfuse/tests` must show every file in `packages/telemetry/langfuse/src` at 100%). Stop background `langfuse-lite` and remove temporary audit files; report commands actually run, trace audit results, any gaps fixed, and residual limitations.
