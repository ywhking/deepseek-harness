# Product Manager Profile Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a `product-manager` Web profile with one product-manager agent preset, 11 bundled PM skills, and a project settings page whose values enter model context and register the configured directory as a Workspace.

**Architecture:** Add a profile bundle layer `@deepseek-ai/dsh-product-manager` over `dsh-base + dsh-web-app`; it disables the shipped Web presets and `harness-dev-context`, declares one `product-manager` preset pointing `skill-filesystem` at bundled skills, and mounts a host project-context plugin plus a client settings section. Project settings are volatile Config fields of the `project-context` entry, rendered into a required runtime context and edited through `ctx.configForms`.

**Tech Stack:** TypeScript ESM, Cordis, Schemastery, Vitest, React 19, DSH client plugin slot system, Playwright for Web e2e.

**Spec:** `docs/superpowers/specs/2026-12-17-product-manager-profile-design.md`

## Global Constraints

- Shipped profile templates live in `packages/util/official-bundles/src/bundles.ts`; `product-manager` bundles are `['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-product-manager']`.
- Existing `web`, `headless`, `sdk`, `sdk-minimal`, `acp` profiles and their presets must not change.
- The product-manager preset is the only active preset in the `product-manager` profile; `preset-standard`, `preset-ptc`, `preset-minimal`, `preset-cordis`, and host row `harness-dev-context` are disabled.
- One project configuration per profile: `projectName`, `projectSummary`, `projectPath`, and `resources` (max 50). Every field is volatile, persisted through the profile settings mechanism.
- Resource kinds: `repository | document | design | tracker | analytics | feedback | communication | research | other`. Resource `name` and `location` are trimmed non-empty strings bounded to 120 and 500 chars; `note` ≤ 500 chars; `projectName` ≤ 120; `projectSummary` ≤ 2000.
- `projectPath` is optional; a non-empty value must be an absolute path under the host platform's `path.isAbsolute` rules. An empty value clears the context path.
- Model context is a required `ctx.systemPrompt.context` contribution at a new `PROJECT_CONTEXT` order, `interpolate: false`, reading volatile values on every assembly. Nothing configured yields an empty contribution. Relative resource locations resolve from `projectPath`, or from the session working directory when no project path is configured.
- Workspace registration is best-effort and idempotent: only an existing absolute directory is registered with `workspaceRegistry.create(path, title?)`; a new Workspace uses trimmed `projectName` when present, existing Workspaces are never renamed, changing/clearing `projectPath` never deletes/archives Workspaces, and a still-configured path is re-ensured on plugin start or project setting updates.
- Project settings page: Settings section id `project`, order `15`, localized label `项目` / `Project`, registered through `configForms.whileServed(['project-context'], ...)`, with save/discard, inline validation, directory picker (cancel keeps current value; picker error shows inline message), and no secret fields.
- Skills are 11 in-repo directory bundles under `packages/bundle/product-manager/skills/<name>/SKILL.md`: `requirement-analysis`, `prd-writing`, `user-stories`, `prototype`, `user-research`, `competitive-analysis`, `prioritization`, `metrics-and-experiments`, `roadmap-planning`, `feedback-synthesis`, `ux-review`.
- Output conventions in skills: PRDs at `docs/prd/<slug>.md`, story files `docs/prd/<slug>-stories.md`, prototypes at `prototypes/<slug>/index.html` with optional same-folder classic `styles.css`/`app.js`; prototype must work without ES modules, network/CDN resources, `fetch`, CSS `url()`/`@import`, or Web Storage; final files delivered with `present`.
- Client UI copy is locale-owned in `src/client/locales.ts` for `en`, `zh`, `ja`, `es`, `fr`, `de`, `ru`, `pt`; package metadata in `locale/*.json` for the same locales. No hardcoded product copy in TSX.
- No commits are created unless the user explicitly asks; keep the working tree as the deliverable.
- Every new package has a package README (with Summary, Model Experience if applicable, Known Limitations) plus Chinese README and `.i18n.yaml` pairing record.

## Review Focus

- Concurrent or external settings edits while the project form has drafts: saving must use the revision read before editing, keep drafts on refusal/conflict, and surface the failure copy rather than overwriting newer Host state.
- Malformed settings input: blank/whitespace resource names or locations, unknown kinds, oversized text, more than 50 resources, or a relative `projectPath` must be rejected at Host validation and shown inline on the page without partial persistence.
- Live context changes: editing settings in an existing session must change the next model request's project context; clearing all fields must contribute no message; braces in project names/URLs must not fail prompt interpolation.
- Workspace edge cases: missing/non-directory project path, storage failure, path change A→B, clearing path, manual Workspace deletion, and an existing Workspace with a user-edited title must not fail boot, delete data, duplicate entries, or rename an existing Workspace.
- Skill discovery resilience: all 11 packaged skills must parse and appear in the catalog with both invocation surfaces; a malformed/missing skill must not hide valid siblings, and project/user skill override precedence remains governed by `skill-filesystem`.

---

### Task 1: Add the project-context order and the `@deepseek-ai/dsh-project-context` host plugin

**Files:**
- Modify: `packages/core/system-prompt/src/index.ts` (CONTEXT_ORDERS around line 233)
- Modify: `packages/core/system-prompt/tests/system-prompt.spec.ts` (CONTEXT_ORDER_NAMES around line 27)
- Create: `packages/context/project-context/package.json`
- Create: `packages/context/project-context/tsconfig.json`
- Create: `packages/context/project-context/src/index.ts`
- Create: `packages/context/project-context/locale/en.json`, `zh.json`, `ja.json`, `es.json`, `fr.json`, `de.json`, `ru.json`, `pt.json`
- Create: `packages/context/project-context/tests/project-context.spec.ts`

**Interfaces:**
- Consumes: `ctx.systemPrompt.context()`, `ctx.systemPrompt.getContextOrder()`, optional `ctx.workspaceRegistry.create(path, title?)`, optional `ctx.settings.configure({ auto: false }, ctx.fiber)`, Loader event `loader/volatile-update`.
- Produces: exports `name = 'project-context'`, `inject = ['systemPrompt']`, `PROJECT_RESOURCE_KINDS`, `ProjectResourceKind`, `ProjectResource`, `Config`, `Config` schema, `apply(ctx, config)`; adds `PROJECT_CONTEXT` to `PromptContextOrderName`; `ProjectResourceKind` values exactly `repository`, `document`, `design`, `tracker`, `analytics`, `feedback`, `communication`, `research`, `other`.

- [ ] **Step 1: Write the failing system-prompt order test**

Add `'PROJECT_CONTEXT'` to `CONTEXT_ORDER_NAMES` in `packages/core/system-prompt/tests/system-prompt.spec.ts` (after `WORKING_DIRECTORY`) and keep the existing unique/integer assertion. Run `pnpm exec vitest run packages/core/system-prompt/tests/system-prompt.spec.ts`. Expected: FAIL because `PROJECT_CONTEXT` is not assignable to `PromptContextOrderName`.

- [ ] **Step 2: Add the context order**

In `packages/core/system-prompt/src/index.ts`, add `PROJECT_CONTEXT: 105` inside `CONTEXT_ORDERS` between `WORKING_DIRECTORY: 100` and `SANDBOX_POLICY: 110`. Run the same test; expected: PASS.

- [ ] **Step 3: Write failing project-context tests**

Create `packages/context/project-context/tests/project-context.spec.ts` covering:

```text
// Schema and rendering
expect(() => Config({ projectName: 'x'.repeat(121) })).toThrow()
expect(() => Config({ resources: [{ kind: 'repository', name: '', location: 'https://x' }] })).toThrow()
expect(() => Config({ resources: [{ kind: 'bogus', name: 'A', location: 'B' }] })).toThrow()
expect(() => Config({ projectPath: 'relative/dir' })).toThrow()
expect(Config({ projectPath: ' /tmp/project ' }).projectPath.get()).toBe('/tmp/project')
// Empty configuration contributes no context; populated config renders the exact blocks:
// "Project context for this session (configured in Product Manager settings):",
// "Project: ...", "Summary: ...", "Project path: ...", "Resources:" rows,
// the relative-location sentence, and the "Use these user-configured locations..." sentence.
// Live update: mutate config.projectName.get-like volatile via Loader event and reassemble.
// Workspace:
//  - apply with a fake workspaceRegistry creates at configured absolute directory with trimmed projectName;
//  - a second ensure / plugin start for same path calls create again (registry idempotence) without rename logic;
//  - a resource-only volatile-update does not call create; projectPath/projectName update does;
//  - missing/non-directory/storage rejection is logged and does not reject boot;
//  - disposal prevents late calls and settles pending work.
// Settings policy: providing a fake settings service records configure({ auto: false }, ctx.fiber).
```

Use `Context`, `SessionProjectionRegistry`, `SystemPrompt`, and `renderContextSnapshot` from existing context-plugin test patterns (`harness-dev-context.spec.ts`). For live update, build Config refs with `loader/volatile-update` or create the plugin through a real `Loader`/`Config` schema wrapper; assert `renderContextSnapshot` contains the updated text. Expected before implementation: file/plugin missing or tests fail.

- [ ] **Step 4: Create the package manifest and config**

`packages/context/project-context/package.json`: name `@deepseek-ai/dsh-project-context`, version `0.2.3-alpha.3`, description, repository directory `packages/context/project-context`, ESM entry `lib/index.js`, types `lib/types/index.d.ts`, exports `.`, `./src/*`, `./package.json`, `./locale/*.json`, files `locale/*.json`, `lib/index.js`, lib types/maps, `src`, license MIT, dependencies `@deepseek-ai/schemastery: workspace:~`, peerDependencies `@deepseek-ai/cordis: workspace:~`, `@deepseek-ai/dsh-system-prompt: workspace:*`, optional peer `@deepseek-ai/dsh-workspace: workspace:*` (and `@deepseek-ai/dsh-agent-instructions` not needed), devDependencies for `@deepseek-ai/cordis`, `@deepseek-ai/cordis-plugin-loader`, `@deepseek-ai/dsh-agent-loop-testkit`, `@deepseek-ai/dsh-llm`, `@deepseek-ai/dsh-session`, `@deepseek-ai/dsh-session-projection`, `@deepseek-ai/dsh-system-prompt`, `@deepseek-ai/dsh-settings`, `@deepseek-ai/dsh-workspace`, `@deepseek-ai/dsh-brand`.

`tsconfig.json` extends `../../../tsconfig.base.json`, rootDir `src`, outDir `lib/types`, includes `src`, references `vendor/cosmokit`, `vendor/cordis`, `vendor/schemastery`, `packages/core/system-prompt`, `packages/settings/settings`, `packages/workspace/workspace`.

Create all eight `locale/*.json` metadata files with localized `meta.title` and `meta.description` (English description ends with a period; other locales translated, not copied from en/zh except Japanese as allowed).

- [ ] **Step 5: Implement `packages/context/project-context/src/index.ts`**

Export the types and schema. Use trimmed string transforms for `projectName`/`projectSummary`; `projectPath` transform trims and rejects non-empty values where `isAbsolute(trimmed)` is false; resource schema uses `z.object({ kind: z.union(PROJECT_RESOURCE_KINDS), name: requiredTrimmed(120), location: requiredTrimmed(500), note: optionalTrimmed(500) })` with `z.array(...).max(50).default([]).volatile()`. Cast schemas as the repo's existing config modules do so `Config` interface types match the volatile outputs (`projectName`, `projectSummary`, `projectPath` are `Volatile<string | undefined>`; `resources` is `Volatile<ProjectResource[]>`).

Implement `apply(ctx, config)`:
- Register the context with name `project-context:project`, order `ctx.systemPrompt.getContextOrder('PROJECT_CONTEXT')`, `required: true`, `interpolate: false`, and a `text` provider that trims/omits empty values and returns `''` when nothing is configured. Kind labels: `Code repository`, `Product document`, `Design`, `Requirement tracker`, `Analytics`, `User feedback`, `Communication`, `Research`, `Other`. Render each resource as `- <Label>: <name> — <location>` plus ` (<note>)` when a note is present. When resources exist append `Relative resource locations resolve from the project path (or the session working directory when no project path is configured).`; when any content exists append `Use these user-configured locations when relevant. Do not claim to have accessed a resource you could not reach with the available tools.`
- Register `ctx.on('loader/volatile-update', (paths) => { if (paths.some(path => path[0] === 'projectPath' || path[0] === 'projectName')) void scheduleEnsure() })`.
- Serialize `ensureWorkspace` through a promise tail and abort on disposal via `ctx.effect`; read current `projectPath`/`projectName`, skip empty path or missing optional `workspaceRegistry`, and call `await registry.create(path, title)` where `title` is trimmed `projectName` or undefined. Catch every failure (missing dir, file, registry error) and `ctx.logger.warn(...)`; never reject boot or a settings write.
- When `settings` is injected, call `child.settings.configure({ auto: false }, ctx.fiber)` inside `child.effect`.

- [ ] **Step 6: Run tests and fix until green**

Run `pnpm exec vitest run packages/context/project-context/tests/project-context.spec.ts packages/core/system-prompt/tests/system-prompt.spec.ts`. Expected: PASS, including schema rejection, exact context rendering, live updates, workspace best-effort behavior, and settings auto policy.

---

### Task 2: Create the client project settings page (`@deepseek-ai/dsh-client-ui-settings-project`)

**Files:**
- Create: `packages/client/ui-settings-project/package.json`
- Create: `packages/client/ui-settings-project/tsconfig.json`
- Create: `packages/client/ui-settings-project/tsdown.config.ts`
- Create: `packages/client/ui-settings-project/src/index.ts`
- Create: `packages/client/ui-settings-project/src/css-modules.d.ts`
- Create: `packages/client/ui-settings-project/src/client/index.ts`
- Create: `packages/client/ui-settings-project/src/client/locales.ts`
- Create: `packages/client/ui-settings-project/src/client/project-settings-controller.ts`
- Create: `packages/client/ui-settings-project/src/client/ProjectSection.tsx`
- Create: `packages/client/ui-settings-project/src/client/ProjectSection.module.css`
- Create: `packages/client/ui-settings-project/locale/*.json` (en, zh, ja, es, fr, de, ru, pt)
- Create: `packages/client/ui-settings-project/tests/controller.client.spec.ts`
- Create: `packages/client/ui-settings-project/tests/apply.client.spec.ts`
- Create: `packages/client/ui-settings-project/tests/section.client.spec.tsx`

**Interfaces:**
- Consumes: `ctx.slots`, `ctx.locale`, `ctx.remote.directoryPicker.pick()`, `ctx.configForms.get<ProjectSettings>('project-context')`, `ctx.configForms.whileServed`.
- Produces: exports `NS = 'settings.project'`, `PROJECT_CONTEXT_NS = 'project-context'`, `PROJECT_RESOURCE_KINDS`, `ProjectResourceKind`, `ProjectResource`, `ProjectSettings`, `ProjectResourceDraft`, `ProjectSettingsState`, `ProjectSettingsFace`, `ProjectSettingsController`, `ProjectSection`, locale dictionaries `en/zh/ja/es/fr/de/ru/pt`, `apply`, `inject`.

- [ ] **Step 1: Write failing controller tests**

Use `stubConfigForm` from `@deepseek-ai/dsh-client-test-runtime` and a `pickDirectory` stub. Cover:
- Projection of empty config (all fields empty, zero resources, not dirty) and populated config (trimmed fields, resources with note, no validation errors).
- Editing name/summary/path and adding/removing/editing resources marks dirty; invalid relative path sets `pathInvalid` and blocks save; blank resource name/location sets per-row errors and blocks save.
- Save builds atomic ops: trimming scalars, unsetting empty scalars, setting `resources` array (omitting blank notes) or unsetting when cleared, passing the revision captured at the first staged edit. Host refusal keeps drafts and sets `failed`; acceptance clears drafts and returns to Host values.
- Discard drops drafts and errors, including a pending picker failure; `pickPath()` success sets the path (trimmed), `null` cancellation keeps the existing path, rejection sets `pickFailed` and clears on the next edit; edits/saves are ignored when read-only or while saving.

- [ ] **Step 2: Run the controller test and confirm RED**

Run `pnpm exec vitest run packages/client/ui-settings-project/tests/controller.client.spec.ts`. Expected: FAIL because the controller module is missing.

- [ ] **Step 3: Implement the controller**

Export the constants and interfaces listed above. Define the client-side absolute-path pattern `/^(?:\/|[A-Za-z]:[\\/]|\\\\[^\\])/` (trim first; empty allowed). Keep a `drafts` snapshot initialized on the first edit from the current scope value (`projectName: ''`, `projectSummary: ''`, `projectPath: ''`, `resources: []` defaults); keep `editRevision = scope.getSnapshot().revision` at first edit; publish through `createSnapshotStore<ProjectSettingsState>` and return `{ hooks: { projectSettings: store }, editName, editSummary, editPath, addResource, removeResource, editResource, pickPath, save, discard }` from `inject()`. New resources default to `{ kind: 'repository', name: '', location: '', note: '' }`. Save sends at most one `scope.mutate(ops, editRevision)` with deterministic op order `projectName, projectSummary, projectPath, resources`; use `unset` for empty scalar/empty resources only when the effective value is non-empty, leaving drafts intact on failure. Dispose unsubscribes the scope listener.

- [ ] **Step 4: Write failing apply and component tests**

`apply.client.spec.ts` follows `ui-settings-shell`/`ui-settings-models` benches: mount `SlotRegistry`, `LocaleRuntime` with `zh`, `TestRemote` with settings describe results and `directoryPicker.pick`, apply `ui-settings` then the plugin; declare `settings.section` list; assert:
- plugin `inject` equals `['slots', 'locale', 'remote', 'remote.directoryPicker', 'configForms']`; host `apply` is inert;
- while Host serves `project-context`, one `settings.section` entry exists with id `project`, order `15`, label `项目`/`Project` following locale, locale namespace `settings.project`, and inject face exposes `hooks.projectSettings` plus action functions;
- no entry while namespace absent; appears when `settings/document-updated` adds it and disappears when removed; fiber disposal removes it; slot declaration arriving later still registers; slot re-declaration/HMR restores registration.

`section.client.spec.tsx` (jsdom) uses `bindSnapshotSelector` and renders `ProjectSection` with props (`id:'project'`, `close`, `t`, actions, `useProjectSettings`, `useLocale` if required by `PropsLocale`). Assert accessible labels for name/summary/path/resources, directory button, add/remove resource, resource kind options, inline error/hint copy, read-only and unavailable states, save disabled when clean/invalid/saving, save/discard call the injected actions, picker failure message, and that no raw product copy appears outside the `t` dictionary.

- [ ] **Step 5: Implement the plugin entry, component, styles, and locale dictionaries**

`src/index.ts` is the inert host half like `ui-settings-shell/src/index.ts`. `src/client/index.ts` registers dictionaries under `NS`, builds `pickDirectory` from `ctx.remote.directoryPicker.pick()` (throw with `result.error.message` on `!ok`), creates `ProjectSettingsController(scope, pickDirectory)`, disposes it, and registers the `settings.section` entry via `ctx.configForms.whileServed(['project-context'], ...)`. Export `ProjectSection` and its props types.

`ProjectSection.tsx` renders a heading (`t('title')`), description, read-only/unavailable status, basic fields (name input, summary textarea), path input with “choose directory” button, resource list (`fieldset`/legend per row, kind `<select>` with kind labels, name/location/note inputs, remove button), add-resource button, picker error, and footer with Discard and Save buttons (use `Button` from `ui-primitives/client`; disable all inputs when `!writable || saving`; disable save when `!dirty || invalid || saving`). Use CSS-module rules with existing `--dsw-*` tokens matching `ui-primitives` settings fields and form spacing; include `src/css-modules.d.ts` declaration like other client packages.

`package.json` mirrors `ui-settings-shell`: name `@deepseek-ai/dsh-client-ui-settings-project`, dsh.client `{ inject: ['@deepseek-ai/dsh-client-locale', '@deepseek-ai/dsh-client-ui-settings', '@deepseek-ai/dsh-api-remotes', '@deepseek-ai/dsh-api-workspace-controller'], platform: 'web' }`, exports `.`, `./client`, `./src/*`, `./package.json`, `./locale/*.json`, files list, scripts bundle/watch, peer `@deepseek-ai/cordis`, devDependencies covering the client deps (`dsh-api-remotes`, `dsh-api-workspace-controller`, `dsh-client-locale`, `dsh-client-store`, `dsh-client-test-runtime`, `dsh-client-ui-plugin-manager` if type-only import needs it, `dsh-client-ui-primitives`, `dsh-client-ui-renderer`, `dsh-client-ui-settings`, `dsh-client-ui-slots`, `react`). `tsconfig.json` extends `../../../tsconfig.base.client.json` with references mirroring `ui-settings-models` plus `../ui-settings-general` if needed. `tsdown.config.ts` is `clientBundle(import.meta.dirname, ['lib/types/index.js'])`. Add the hand-written bare path alias `@deepseek-ai/dsh-client-ui-settings-project` to `tsconfig.base.json` and the project reference to `tsconfig.client.json` (like `ui-settings-shell`).

Locale keys to provide in all eight dictionaries: `nav`, `title`, `description`, `basicsTitle`, `projectName`, `projectNameHint`, `projectSummary`, `projectSummaryHint`, `projectPath`, `projectPathHint`, `chooseDirectory`, `projectPathInvalid`, `pickFailed`, `resourcesTitle`, `resourcesHint`, `addResource`, `removeResource` (with `{index}`), `resourceTitle` (with `{index}`), `resourceKind`, `resourceName`, `resourceLocation`, `resourceLocationHint`, `resourceNote`, `resourceNameInvalid`, `resourceLocationInvalid`, kind labels `kindRepository`, `kindDocument`, `kindDesign`, `kindTracker`, `kindAnalytics`, `kindFeedback`, `kindCommunication`, `kindResearch`, `kindOther`, plus form chrome `save`, `saving`, `discard`, `saveFailed`, `readOnly`, `unavailable`. Write sentence-case English copy and translated copy for every other locale. Add eight `locale/*.json` package metadata files with localized title/description.

- [ ] **Step 6: Run client tests**

Run `pnpm exec vitest run packages/client/ui-settings-project/tests`. Expected: PASS. Also run `pnpm exec tsx scripts/verify-client-ui-i18n.ts` and `pnpm exec tsx scripts/verify-locale-metadata.ts` after the package is added to workspace config; fix any violations before moving on.

---

### Task 3: Create the product-manager bundle and preset patch

**Files:**
- Create: `packages/bundle/product-manager/package.json`
- Create: `packages/bundle/product-manager/tsconfig.json`
- Create: `packages/bundle/product-manager/src/index.ts`
- Create: `packages/bundle/product-manager/cordis.patch.yml`
- Create: `packages/bundle/product-manager/tests/bundle.spec.ts`

**Interfaces:**
- Consumes: rows from `dsh-base` and `dsh-web-app` by id (`preset-standard`, `preset-ptc`, `preset-minimal`, `preset-cordis`, `harness-dev-context`, `agent-preset-registry`), `@deepseek-ai/dsh-project-context`, `@deepseek-ai/dsh-client-ui-settings-project`, and preset tool packages.
- Produces: bundle manifest `dsh.bundle.patch: './cordis.patch.yml'`; preset id `product-manager`; skill directory resolution expression pointing at the package's `skills` directory.

- [ ] **Step 1: Write the failing bundle test**

`tests/bundle.spec.ts` parses `cordis.patch.yml` with `parseEntryYaml` and asserts:
- the patch disables exactly `preset-standard`, `preset-ptc`, `preset-minimal`, `preset-cordis`, and `harness-dev-context`;
- it patches `agent-preset-registry` config to `{ default: 'product-manager' }`;
- it inserts `project-context` (`@deepseek-ai/dsh-project-context`), `ui-settings-project` (`@deepseek-ai/dsh-client-ui-settings-project`), and `preset-product-manager` (`@deepseek-ai/dsh-agent-preset`, config id `product-manager`, order 1);
- the preset plugin names/ids are exactly: persona, agent-instructions, time-context, tool-bash, tool-pwsh, tool-fs, tool-fs-search, tool-web, skill-filesystem, tool-skill, tool-ask-user, tool-todo, tool-jobs, tool-present, tool-document, compaction group containing compaction-basic/command-compact/tool-result-pruner; `tool-bash`/`tool-pwsh` keep platform parity via `process.platform`; `tool-web` config has `fetch: true, searchTimeoutMs: 60000`; `skill-filesystem` has one `customSkillDirs` entry whose `!!js` expression resolves `@deepseek-ai/dsh-product-manager/package.json` and joins `skills`;
- every package name referenced by the patch is declared in the bundle manifest `dependencies`; manifest declares `files` including `skills` and `cordis.patch.yml`, and exports `./cordis.patch.yml` and `./package.json`.

- [ ] **Step 2: Run the test and confirm RED**

Run `pnpm exec vitest run packages/bundle/product-manager/tests/bundle.spec.ts`. Expected: FAIL (missing package/patch).

- [ ] **Step 3: Create manifest, tsconfig, inert source, and patch**

`package.json`: name `@deepseek-ai/dsh-product-manager`, version `0.2.3-alpha.3`, description, repository directory, ESM entry `lib/index.js`, types, exports `.`, `./cordis.patch.yml`, `./src/*`, `./package.json`, files (`lib/index.js`, `cordis.patch.yml`, `skills`, lib types/maps, `src`), license MIT, dsh.bundle.patch `./cordis.patch.yml`, dependencies for every package named in the patch/preset plus `@deepseek-ai/dsh-agent-preset`, `@deepseek-ai/dsh-project-context`, `@deepseek-ai/dsh-client-ui-settings-project`, `@deepseek-ai/dsh-skill-filesystem`, `@deepseek-ai/dsh-tool-ask-user`, `@deepseek-ai/dsh-tool-bash`, `@deepseek-ai/dsh-tool-document`, `@deepseek-ai/dsh-tool-fs`, `@deepseek-ai/dsh-tool-fs-search`, `@deepseek-ai/dsh-tool-jobs`, `@deepseek-ai/dsh-tool-present`, `@deepseek-ai/dsh-tool-pwsh`, `@deepseek-ai/dsh-tool-skill`, `@deepseek-ai/dsh-tool-todo`, `@deepseek-ai/dsh-tool-web`, `@deepseek-ai/dsh-time-context`, `@deepseek-ai/dsh-agent-instructions`, `@deepseek-ai/dsh-persona`, `@deepseek-ai/dsh-compaction-basic`, `@deepseek-ai/dsh-command-compact`, `@deepseek-ai/dsh-compaction-tool-result-pruner`; peer `@deepseek-ai/cordis`; devDependencies for tests (`@deepseek-ai/cordis`, `@deepseek-ai/cordis-plugin-include`, `@deepseek-ai/dsh-app-boot`, `@deepseek-ai/dsh-official-bundles` not needed). `tsconfig.json` extends base and references `../../../vendor/cordis`, `../../context/project-context`, `../../client/ui-settings-project` if type imports need them; `src/index.ts` exports `{}` with module JSDoc.

`cordis.patch.yml` contains the five disable patches, the registry default patch, and one `insert` with `project-context`, `ui-settings-project`, and `preset-product-manager`. Use these exact preset values:
- `persona.prefix`: `You are a product manager assistant powered by the {{model}} model. You analyze requirements, write structured product requirement documents (PRDs), and build interactive interface prototypes. Use the available product-management skills when they fit; ask focused clarifying questions when key decisions are unresolved, distinguish facts from assumptions, and reply in the user's language.`
- `agent-instructions` config `maxBytes: 65536`; `time-context`; `tool-bash`/`tool-pwsh` with the same platform `disabled` expressions as `packages/bundle/web-app/presets/standard.patch.yml`; `tool-fs`; `tool-fs-search` config `sampleOverCapGlobResults: false`; `tool-web` config `fetch: true`, `searchTimeoutMs: 60000`; `skill-filesystem` with the `!!js` expression `process.getBuiltinModule('node:path').join(process.getBuiltinModule('node:path').dirname(process.getBuiltinModule('node:module').createRequire(baseUrl).resolve('@deepseek-ai/dsh-product-manager/package.json')), 'skills')`; `tool-skill`; `tool-ask-user`; `tool-todo` config `allowParallelInProgress: true`; `tool-jobs`; `tool-present`; `tool-document`; compaction group with isolate `{ compaction: true, toolResultPruner: true }` and `compaction-basic`, `command-compact`, `tool-result-pruner` (`thresholdChars: 8192, headChars: 4096, tailChars: 1024`).
- Inline comments state why shipped presets/harness-dev-context are disabled and why the PM skill root is a preset-local custom directory.

- [ ] **Step 4: Run the bundle test**

Run `pnpm exec vitest run packages/bundle/product-manager/tests/bundle.spec.ts`. Expected: PASS.

---

### Task 4: Write the 11 PM skills and their discovery test

**Files:**
- Create: `packages/bundle/product-manager/skills/<name>/SKILL.md` for all 11 names listed in Global Constraints
- Create: `packages/bundle/product-manager/tests/skills.spec.ts`

**Interfaces:**
- Consumes: packaged skills root `packages/bundle/product-manager/skills`; `@deepseek-ai/dsh-skill` registry and `@deepseek-ai/dsh-skill-filesystem` provider (`includeDefaultRoots: false`, `customSkillDirs`, `watch: false`).
- Produces: valid skill directories with frontmatter `name` matching folder name, non-empty `description`, optional `whenToUse`; invocation default both surfaces.

- [ ] **Step 1: Write the failing skill suite test**

Mount `SkillRegistry` and `SkillFileSystem` with `includeDefaultRoots: false`, `customSkillDirs: [skillsDir]`, `watch: false`, list skills for a temp cwd, and assert:
- names equal the 11 expected skill names sorted;
- every skill has a non-empty description, `source === 'custom'`, `invocation` allows model and user, and `get()` returns a body containing its level-1 heading;
- `prd-writing` body contains `docs/prd/<slug>.md` and `present`;
- `prototype` body contains `prototypes/<slug>/index.html`, `present`, `inline`, `styles.css`/`app.js` classic script guidance, and the restrictions on ES modules/`fetch`/remote resources/CSS `url()`/`@import`;
- copy the skills root to a temp dir, corrupt one skill's frontmatter, and assert the other ten still list while the malformed one is omitted (with `complete: false` if the provider reports it).

- [ ] **Step 2: Run the test and confirm RED**

Run `pnpm exec vitest run packages/bundle/product-manager/tests/skills.spec.ts`. Expected: FAIL (skills directory missing).

- [ ] **Step 3: Author the 11 skills**

Each `SKILL.md` starts with YAML frontmatter `name` + `description` (and `whenToUse` where useful), then a short workflow in Markdown. Requirements per skill:
- `requirement-analysis`: collect context from the project context first, identify problem/users/goals/non-goals/scenarios/constraints/assumptions/risks/open questions, ask only decision-changing questions (`ask_user_question`), and end with recommended next step (PRD and/or prototype). Output brief as Markdown or in response.
- `prd-writing`: read project resources, write a structured PRD with title/version/status, background/problem, goals/success metrics, users/scenarios, scope in/out, prioritized requirements, key flows/states, UI/interaction notes (link prototype when present), edge cases, non-functional requirements, dependencies/risks, acceptance criteria, milestones, open questions; save at `docs/prd/<slug>.md` (avoid overwriting without approval); deliver with `present`.
- `user-stories`: split requirements into prioritized stories with Given/When/Then acceptance criteria; output as response or `docs/prd/<slug>-stories.md`, delivery with `present` when written.
- `prototype`: translate requirements/PRD into screens and flows; create `prototypes/<slug>/index.html` with inline CSS and inline JS preferred, optional same-folder classic `styles.css`/`app.js`; no ES module imports, `fetch`, Web Storage, CSS `url()`/`@import`, or external/CDN resources; implement navigation/tabs/modals/forms with in-memory state, realistic placeholder data clearly marked as placeholder, visible empty/loading/error/success states, a prototype scope/assumptions header; remain readable with scripts stripped; call `present` on the HTML file and explain opening/preview and design assumptions in the final response. Explicitly mention it is previewed in the right Sidebar document preview and scripted preview requires Coding Tools (`ui-settings.enabled`, default on).
- `user-research`: interview guide (Mom Test style), survey items, persona/JTBD framing, synthesis template separating evidence from inference.
- `competitive-analysis`: competitor set, dimension matrix, positioning, gaps/differentiation, source caveats; don't fabricate access to private resources.
- `prioritization`: RICE/ICE/Kano/MoSCoW/WSJF inputs, scoring table, recommendation, sensitivity notes.
- `metrics-and-experiments`: north-star/metric tree, metric definitions, event tracking plan, A/B hypothesis, variants, sample/maturity, guardrails, decision rules.
- `roadmap-planning`: phases/milestones, themes, dependencies, risks, release checkpoints, assumptions.
- `feedback-synthesis`: cluster feedback with evidence counts, pain points, opportunities, recommended actions, caveats.
- `ux-review`: heuristic review of prototype/screens, state/accessibility/responsive checks, issues by severity with concrete fixes.
- Cross-skill rules: read injected project context; treat configured resources as locations and never claim to have opened one without tool access; use `present` for final files; write in the user's language; don't invent project facts—label assumptions and open questions.

- [ ] **Step 4: Run the skill test**

Run `pnpm exec vitest run packages/bundle/product-manager/tests/skills.spec.ts`. Expected: PASS.

---

### Task 5: Register the profile, install artifacts, preset copy, and package metadata

**Files:**
- Modify: `packages/util/official-bundles/src/bundles.ts` (`PROFILE_TEMPLATES`)
- Modify: `packages/util/official-bundles/tests/official-bundles.spec.ts`
- Modify: `packages/util/official-bundles/src/plugin-manager.ts` (`HIDDEN_BUNDLES`)
- Modify: `apps/cli/package.json` (dependencies; add `@deepseek-ai/dsh-product-manager`)
- Modify: `apps/cli/tests/profile-mcp.spec.ts` (expected manager mount names)
- Modify: `apps/cli/tests/args.spec.ts` (add `product-manager` to expansion cases)
- Modify: `packages/preset/agent-preset-registry/src/types.ts` (`BuiltInPresetCopyKey`)
- Modify: `packages/preset/agent-preset-registry/src/display.ts` (`BUILT_IN_PRESET_KEYS`)
- Modify: `packages/preset/agent-preset-registry/tests/display.spec.ts`
- Modify: `packages/client/ui-agent-preset/src/client/locales.ts` (8 locale dictionaries)
- Modify: `packages/client/ui-agent-preset/tests/locales.client.spec.ts`
- Modify: `scripts/check-workspace-constraints.ts` (`packageFileExtras` for `@deepseek-ai/dsh-product-manager`: `['skills']`)
- Modify: `scripts/verify-package-readme-model-experience.ts` (allowlist `packages/client/ui-settings-project` as `{ kind: 'none', reason: 'Browser-side settings surface; registers no model surface.' }`; if required by gate, use an appropriate entry for the bundle or write its Model Experience section)
- Modify: `tsconfig.base.json` (hand-written alias for `@deepseek-ai/dsh-client-ui-settings-project`; run `gen-tsconfig-paths` for generated aliases)
- Modify: `tsconfig.host.json` (add references for `packages/context/project-context` and `packages/bundle/product-manager`)
- Modify: `tsconfig.client.json` (add reference for `packages/client/ui-settings-project`)
- Modify: `python/sdk-runtime/package.json` only if `pnpm run verify-runtime-closure` or related gate reports a missing required workspace package.

**Interfaces:**
- Consumes: `@deepseek-ai/dsh-product-manager` installed as an `apps/cli` dependency; `PROFILE_TEMPLATES` literal stays statically parseable by `verify-product-use`.
- Produces: `PROFILE_TEMPLATES['product-manager'] = { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-product-manager'] }`; `HIDDEN_BUNDLES` includes `@deepseek-ai/dsh-product-manager`; shipped preset copy keys `presetProductManagerName` / `presetProductManagerDescription` in all client locales (`Product manager` / `产品经理` etc.).

- [ ] **Step 1: Add failing template and copy tests**

Update `official-bundles.spec.ts` to expect the new `product-manager` template. Update `ui-agent-preset/tests/locales.client.spec.ts` to include `['product-manager', 'presetProductManagerName', 'presetProductManagerDescription']` in the shipped preset table. Update `profile-mcp.spec.ts` expected server-manager names to include `product-manager` alongside `web` and `sdk`. Run those tests; expected: FAIL until implementation.

- [ ] **Step 2: Implement template, registry copy, manifests, and tsconfigs**

Add the template entry and hidden-bundle entry. Add `@deepseek-ai/dsh-product-manager` to `apps/cli/package.json` `dependencies` (workspace:*). Add the two copy keys to `BuiltInPresetCopyKey`, map `'product-manager'` in `BUILT_IN_PRESET_KEYS`, and add translations in all eight dictionaries (English: `Product manager`, `Analyze requirements, write PRDs, and build interactive interface prototypes.`; Chinese: `产品经理`, `分析需求、编写产品需求文档并生成可交互的界面原型。`; translate for the remaining six). Add `'@deepseek-ai/dsh-product-manager': ['skills']` to `packageFileExtras`. Add tsconfig aliases/references; run `pnpm run gen-tsconfig-paths` to add the generated aliases for `dsh-product-manager` and `dsh-project-context`. Run `pnpm install` if needed to link workspace packages and update the lockfile.

- [ ] **Step 3: Run wiring tests**

Run `pnpm exec vitest run packages/util/official-bundles/tests/official-bundles.spec.ts packages/preset/agent-preset-registry/tests/display.spec.ts packages/client/ui-agent-preset/tests/locales.client.spec.ts apps/cli/tests/profile-mcp.spec.ts apps/cli/tests/profile-initialization.spec.ts apps/cli/tests/args.spec.ts`. Expected: PASS. Fix `profile-mcp` expected manager policy and any other shipped-profile iteration assertions that now include `product-manager`. Also run `pnpm exec tsx scripts/verify-cordis-config.ts` and `pnpm exec tsx scripts/verify-product-use.ts`; expected: PASS or actionable dependency errors fixed in the bundle manifest.

---

### Task 6: Add real-composition, snapshot, and browser evidence

**Files:**
- Create: `apps/cli/tests/profiles/product-manager-smoke.spec.ts` (or extend `apps/cli/tests/profiles/` following existing profile tests)
- Create: `snapshots/web/product-manager-profile/snapshot.yml`, `session.v4.jsonl`, `system-prompt.expected.md`, `tool-schemas.expected.json`
- Create: `apps/web/tests/product-manager-profile.e2e.ts` (or `.snapshot.ts` following `minimal-preset.snapshot.ts`)
- Create: `apps/web/tests/product-manager-project-settings.e2e.ts` + fixture overlay if needed

**Interfaces:**
- Consumes: `launchWebScaffold({ extraOverlayPath, extraInstallAnchors, replayFixture, agentPresets: { default: 'product-manager' }, ... })`, `packages/bundle/product-manager/cordis.patch.yml`, `packages/bundle/product-manager/package.json`, and a scenario overlay setting `project-context` values (`projectPath: !!js process.cwd()` plus fixed name/summary/resources).
- Produces: keyless evidence that the product-manager preset is the only active preset, the 11 skills are listed, project context is model-visible and logged, editing volatile settings updates the next turn's context, and the project settings page saves/reloads.

- [ ] **Step 1: Write failing loader/profile smoke test**

In `apps/cli/tests/profiles/product-manager-smoke.spec.ts`, initialize a temp profile from `PROFILE_TEMPLATES['product-manager']`, load it with `loadProfile`/`composeEntries`, and assert composed rows:
- active preset row ids are exactly `preset-product-manager`; disabled rows include `preset-standard`, `preset-ptc`, `preset-minimal`, `preset-cordis`, `harness-dev-context`;
- `agent-preset-registry` effective default is `product-manager`;
- `project-context` and `ui-settings-project` rows exist;
- skill filesystem expression resolves to `<bundleDir>/skills` and all 11 `SKILL.md` files exist.

Then boot via the in-process Loader/`dsh-app-boot` test harness (follow `packages/bundle/web-app/tests/desktop-office.spec.ts` or `apps/web/tests/shipped-composition.e2e.ts`) with a scripted model adapter and project settings config; assert a `product-manager` agent assembles a request whose skill catalog contains all 11 PM skills, whose system prompt has the PM persona, whose runtime context includes the configured project name/path/resources, and whose tool list contains `bash`/`read`/`write`/`edit`/`web_search`/`web_fetch`/`skill`/`ask_user_question`/`todo_write`/`present`/`document_*` and excludes `run_code`/workflow/team/plan tools.

- [ ] **Step 2: Add the snapshot scenario and e2e test**

Create a web snapshot scenario. Use `launchWebScaffold` with `extraOverlayPath: [bundle cordis.patch.yml, scenario overlay]`, `extraInstallAnchors: [new URL('../../../packages/bundle/product-manager/package.json', import.meta.url)]`, `agentPresets: { default: 'product-manager' }`, and a replay fixture. Run one user prompt through the real Web composition; assert the persisted session header `agentPreset === 'product-manager'`, system prompt sections include the PM persona (and no `harness:source` / `harness:surface`), runtime context includes the configured project context text (with cwd normalized), skill catalog has the 11 skills, and sidecar pins show the expected system prompt and tool schemas. Author the session fixture and sidecars using the lane's refresh mode (`DSH_SNAPSHOT=refresh pnpm exec vitest run --config vitest.web.config.ts apps/web/tests/product-manager-profile.e2e.ts` after the fixture exists; if the fixture must be bootstrapped, copy the simple structure of `snapshots/web/standard-dsh-doc/session.v4.jsonl` with `agentPreset: "product-manager"` and the chosen user prompt, then refresh to normalize it). Confirm `pnpm run test:snapshot` targeted scenario passes in replay mode.

- [ ] **Step 3: Add the project settings browser test**

Create `apps/web/tests/product-manager-project-settings.e2e.ts` (follow `settings-chrome.e2e.ts`/`agent-preset-selection.e2e.ts`) that boots the scaffold with the product-manager overlay and opens Settings → Project (localized nav `项目` in zh and `Project` in en). Assert:
- the section exists only when the product-manager overlay is applied (a plain Web scaffold has no Project nav entry);
- entering project name/summary/path/resources, adding and removing a resource, and saving writes the `project-context` namespace to the profile patch and survives reload;
- invalid relative path or blank resource blocks save with inline error copy;
- choosing a directory via the pinned browse picker (or mocked `directoryPicker.pick`) populates the path; cancel keeps the draft; picker failure shows the error line;
- after saving, starting a `product-manager` session includes the edited project context in its model request runtime context, and clearing all fields removes that contribution.

Use `pin-browse-picker.overlay.yml` or a local overlay as existing tests do. Run `pnpm exec vitest run --config vitest.web.config.ts apps/web/tests/product-manager-project-settings.e2e.ts` after `pnpm run build:artifacts`; fix any UI/locator issues.

- [ ] **Step 4: Verify profile launch via launcher**

Run `pnpm dsh --profile product-manager --dump-default-config` (or a focused test calling `loadProfile` with `product-manager`) and confirm no skipped bundle warnings and the composed tree includes the product-manager rows and no other active presets. Run `pnpm exec vitest run apps/cli/tests/profiles/product-manager-smoke.spec.ts` and the snapshot/e2e tests above; expected: PASS.

---

### Task 7: Documentation, generated catalogs, and repository metadata

**Files:**
- Create: `packages/context/project-context/README.md`, `README.zh.md`, `README.i18n.yaml`
- Create: `packages/client/ui-settings-project/README.md`, `README.zh.md`, `README.i18n.yaml`
- Create: `packages/bundle/product-manager/README.md`, `README.zh.md`, `README.i18n.yaml`
- Modify: `packages/context/README.md` / `.zh.md` / `.i18n.yaml` (package table row)
- Modify: `packages/client/README.md` / `.zh.md` / `.i18n.yaml` (package table row)
- Modify: `packages/bundle/README.md` / `.zh.md` / `.i18n.yaml` (package table row)
- Modify: `docs/architecture.md` / `architecture.zh.md` (shipped profile list and bundle list)
- Create: `docs/user/guide/product-manager.md`, `.zh.md`, `.i18n.yaml`
- Modify: `docs/user/guide/index.md` / `.zh.md` / `.i18n.yaml`
- Modify: `website/docs.ts` (register guide page)
- Regenerate via scripts: `docs/config-catalog.md` (and `.zh` counterpart if generated), `apps/cli/composition.md`, `docs/cli-help.md`, `docs/module-graph.md`, `docs/cordis-catalog`/subsystem generated regions as needed.

**Interfaces:**
- Consumes: new package/manifest metadata; generated docs scripts.
- Produces: current-state docs for the profile, project settings model context, skills output conventions, and the new package contracts.

- [ ] **Step 1: Write package README pairs**

For each new package, write English and Chinese READMEs with `description` frontmatter, Summary ≤100 words, Table of Contents, Use this package, Understand the implementation, Further Exploration, Model Experience, Known Limitations and Deferred Work, Dev Note. `project-context` Model Experience must document the exact model-visible context text (structured section with What the model sees / Token effect / KV Cache effect); the client page uses the `none` allowlist entry. The bundle README documents the preset, PM skills, and its role as a patch carrier; if the Model Experience gate prefers a structured section, document the skill catalog and persona effects. Run `pnpm exec tsx scripts/verify-translation-pairing.ts --write <README.md>` for each pair and update group README tables/translations.

- [ ] **Step 2: Write the user guide and update architecture**

Add `docs/user/guide/product-manager.md` + `.zh.md` + pairing record covering `dsh product-manager`, Settings → Project fields and resource kinds, Workspace registration behavior, PM skill list and `/skill` invocation, PRD/prototype output paths, HTML preview requirements (Coding Tools preference), and single-project/single-profile behavior. Add it to the guide index and `website/docs.ts`. Update `docs/architecture.md` and its Chinese pair to list `product-manager` and `dsh-product-manager`, preserving the one-physical-line-per-paragraph rule and doc budgets.

- [ ] **Step 3: Regenerate catalogs and fix documentation gates**

Run the relevant generators: `pnpm run gen-config-catalog`, `pnpm run gen-cli-help`, `pnpm run gen-doc-graphs` if profile/bundle graphs include it, `pnpm run gen-module-graph`, and any `gen-cordis-*`/translation-pairing commands reported by `pnpm run doc-sync`. Review diffs and update Chinese counterparts/pairing records as required. Run `pnpm run test:docs` (or `pnpm run doc-sync` if feasible) and fix issues.

---

### Task 8: Final verification and cleanup

**Files:** all changed files.

- [ ] **Step 1: Run focused tests**

Run `pnpm exec vitest run packages/core/system-prompt/tests/system-prompt.spec.ts packages/context/project-context/tests packages/client/ui-settings-project/tests packages/bundle/product-manager/tests packages/util/official-bundles/tests packages/preset/agent-preset-registry/tests packages/client/ui-agent-preset/tests/locales.client.spec.ts apps/cli/tests/profile-mcp.spec.ts apps/cli/tests/profile-initialization.spec.ts apps/cli/tests/args.spec.ts apps/cli/tests/profiles/product-manager-smoke.spec.ts`. Expected: PASS.

- [ ] **Step 2: Run static and build checks**

Run `pnpm run typecheck`, `pnpm run lint`, `pnpm run build:artifacts`, `pnpm run build:check`, `pnpm run doc-sync` (or targeted docs gates), `pnpm run verify-client-ui-i18n`, `pnpm run verify-locale-metadata`, `pnpm run verify-cordis-config`, `pnpm run verify-product-use`, `pnpm run verify-default-product-isolation`, `pnpm run verify-runtime-closure`, `pnpm run verify-package-dependencies`, `pnpm run verify-package-readme-model-experience`, `pnpm run verify-package-readme-limitations`, `pnpm run verify-package-readme-summaries`, `pnpm run verify-translation-pairing`, `pnpm run hygiene`, and `pnpm run duplication`. Fix every reported violation; do not bypass gates.

- [ ] **Step 3: Verify coverage and snapshots**

Run `pnpm exec vitest run --coverage packages/context/project-context/tests packages/client/ui-settings-project/tests packages/bundle/product-manager/tests` (or the repository coverage gate targeted as feasible) to confirm 100% per-file coverage on new `src` files. Run `pnpm run test:snapshot` filtered to the new scenario and `pnpm exec vitest run --config vitest.web.config.ts` filtered to the new browser specs after building artifacts. Expected: PASS.

- [ ] **Step 4: Self-review against the spec**

Read `docs/superpowers/specs/2026-12-17-product-manager-profile-design.md` and verify every goal, non-goal, constraint, and Review Focus item has implementation and a test or documented manual verification. Check that `git status` contains only intended files (no build residue, secrets, or generated artifacts outside intended tracked docs/lockfile updates), all files end with exactly one newline, and no unrelated behavior changed. Report exact verification commands and outcomes to the user, including any skipped checks.
