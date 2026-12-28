# Product Manager Profile Design

Date: 2026-12-17 · Status: Proposed

## 1. Intent

Add a shipped `product-manager` profile to DeepSeek Harness for product managers whose work is requirement analysis, PRD authoring, and interface prototyping.

The profile is based on the shipped `web` profile: same Web GUI, same model/credential/settings/session infrastructure, but a product-manager-only agent preset, bundled product-management skills, and a Web setting page for the project's local path, code repositories, and other product-management resources.

## 2. Goals

- `dsh product-manager` (and `dsh --profile product-manager`) boots a Web profile-derived application.
- The profile exposes only the `product-manager` agent preset; the shipped `standard`, `ptc`, `minimal`, and `cordis` presets are disabled and `product-manager` is the default.
- The model has a curated, in-repo product-management skill suite focused on requirement analysis, PRD writing, and interactive UI prototyping, plus supporting PM workflows.
- The Web settings panel has a project settings page for one project associated with the profile: project name, summary, local project path (directory picker), and a structured list of resources (code repository, product documents, design files, requirement tracker, analytics, user feedback, communication, research, other).
- Configuring the profile's project settings makes that information visible to every product-manager session as durable model context, and registers the configured project path as a Workspace when it is a valid directory.
- Generated PRDs and prototypes can be reviewed inside the existing Web UI: PRDs as Markdown files, prototypes as self-contained interactive HTML previewed in the right Sidebar document preview and delivered with `present`.

## 3. Non-goals

- No change to the existing `web`, `headless`, `sdk`, `sdk-minimal`, or `acp` profiles or their presets.
- No multi-project project-settings inventory. One `product-manager` profile has one project configuration; switching projects uses a new profile or edits the settings.
- No credential storage for external resources. Resource entries hold names, links or paths, and notes; authentication to Notion, Feishu, Linear, etc. stays in existing connectors, MCP servers, or credentials settings.
- No third-party skill-pack dependency. Skills are authored in this repository.
- No new model-facing tools specific to product management. The preset uses existing file, shell, web, skill, present, and document tools.
- No prototype build toolchain, dev server, or native browser automation required for generating prototypes.

## 4. Constraints from the current repository

- Shipped profiles are `PROFILE_TEMPLATES` entries in `packages/util/official-bundles/src/bundles.ts`; each entry is an ordered list of bundle package names.
- Web agent behavior lives in per-session agent presets (`@deepseek-ai/dsh-agent-preset` rows) composed by the `web-app` bundle. `agent-preset-registry` selects a default preset; a later bundle layer can disable existing preset rows by id.
- Profile-scoped user settings persist through a plugin entry's volatile Config fields using the `settings` service and the profile's `cordis.patch.yml`. A custom UI page reads and writes `ctx.configForms` for that entry.
- Model-visible inputs must be reconstructable from the session log. Dynamic runtime context registered through `ctx.systemPrompt.context` becomes a durable, sourced snapshot in session history.
- Client UI copy is locale-owned; `verify-client-ui-i18n` rejects hardcoded copy. Shipped preset display names also resolve through locale keys.
- The HTML document preview uses a scripted Blob iframe with `sandbox="allow-scripts"` only when the shared Coding Tools preference (`ui-settings.enabled`, default true) is enabled. Inline CSS and inline scripts work; relative classic `.js` and `.css` references load through a Host callback with fixed size limits; module imports, CSS `url()`/`@import`, and `fetch` are not bridged.
- New product-visible plugins require tests through the real Loader/composition, not only hand-built contexts. Package READMEs, JSDoc, generated catalogs, and documentation updates accompany code changes.

## 5. Approaches considered

### 5.1 Skill sourcing

- **Chosen: curated in-repo suite.** 11 focused skills written for DSH's tools, project settings, and HTML preview, under the new bundle package. Small catalog, predictable quality, no external maintenance or license coupling.
- Rejected: importing a subset or the whole of `phuryn/pm-skills`. High breadth, but skills assume Claude Code-specific behavior, add large catalog token cost, and need ongoing synchronization.
- Rejected: separate skill package with a custom provider. The existing filesystem skill provider with a packaged custom root already handles discovery, loading, resources, and precedence (same mechanism as `dsh-agent-preset`'s packaged skills).

### 5.2 Project settings UI and storage

- **Chosen: dedicated Settings section backed by one volatile plugin Config, with model context registration.** The page supports a directory picker, repeatable resource rows, validation, save/discard, and is only visible while the `project-context` namespace is served.
- Rejected: relying only on the auto-generated plugin configuration form in the Plugins page. Functional but poor for repeatable resources and no directory picker; not a first-class product setting.
- Rejected: storing settings as a Workspace entity extension. That is per-workspace, requires durable persistence type changes and migration acknowledgements, and conflicts with the chosen single-project profile configuration.

### 5.3 Prototype runtime

- **Chosen: self-contained HTML/CSS/JS prototype files plus existing right-Sidebar preview and `present` delivery.** No new tool or engine is needed; interactive behavior works through the scripted HTML preview; static fallback remains readable when Coding Tools is off.
- Rejected: a new prototype tool or built-in preview renderer. Adds a model-facing tool and UI surface for no capability beyond writing and previewing HTML.

## 6. Design

### 6.1 Profile and bundle layout

Add a shipped template:

```text
'product-manager': {
  bundles: [
    '@deepseek-ai/dsh-base',
    '@deepseek-ai/dsh-web-app',
    '@deepseek-ai/dsh-product-manager',
  ],
}
```

New packages:

1. `packages/bundle/product-manager` — `@deepseek-ai/dsh-product-manager`
   - `cordis.patch.yml`: the product-manager patch layer over `base + web-app`.
   - `skills/<skill-name>/SKILL.md` (plus optional references/templates): the curated PM skill suite.
   - `serde`/runtime: patch-carrier module with no runtime API (like `dsh-base`), unless a build/test need requires a tiny export.
   - Declares `dsh.bundle.patch: "./cordis.patch.yml"` and every workspace dependency referenced by its rows/preset; exports `./package.json` (needed by skill-root path resolution) and includes `skills` in published `files`.
2. `packages/context/project-context` — `@deepseek-ai/dsh-project-context`
   - Host plugin owning the `project-context` settings namespace, live project context registration, and best-effort Workspace registration for `projectPath`.
3. `packages/client/ui-settings-project` — `@deepseek-ai/dsh-client-ui-settings-project`
   - Browser plugin rendering the “项目 / Project” Settings section, editing `project-context` through `ctx.configForms`.

Registration changes:

- `apps/cli/package.json`: add `@deepseek-ai/dsh-product-manager` (and packages reachable through its bundle rows as required by workspace dependency rules) so the shipped template resolves from the installation.
- `tsconfig.base.json`, `tsconfig.host.json` / `tsconfig.client.json`: path mappings and project references for the new packages.
- `packages/util/official-bundles/tests/official-bundles.spec.ts`: update the exact `PROFILE_TEMPLATES` expectation.
- `packages/preset/agent-preset-registry`: add built-in preset display copy for `product-manager` in its locale dictionaries and `display.ts` map.
- Python SDK runtime closure (`python/sdk-runtime/package.json`) if the runtime-closure check requires the added packages; only packages needed by the executable SDK presets are added there. The product-manager profile itself is a Web profile and is not added to the SDK launcher.
- Any generated composition/help/config-catalog documentation is regenerated through the repository's generators.

### 6.2 Agent preset

The bundle patch disables the shipped Web presets by row id (`preset-standard`, `preset-ptc`, `preset-minimal`, `preset-cordis`), disables the Web host `harness-dev-context` row (its checkout/DSH-extension guidance is not appropriate for the PM persona), and inserts `preset-product-manager` with `id: product-manager`, `order: 1`. It updates `agent-preset-registry` `default` to `product-manager`.

Preset composition:

- `persona`: a PM assistant persona. It analyzes requirements, writes structured PRDs, builds interactive interface prototypes, asks focused clarifying questions when key decisions are unresolved, distinguishes facts from assumptions, and replies in the user's language. It directs use of the available PM skills and configured project context.
- `agent-instructions`: workspace `AGENTS.md` loading (kept for project-specific instructions).
- `time-context`: current time context.
- `tool-bash` / `tool-pwsh`: platform-conditional shell access (file inspection, git, small conversions).
- `tool-fs`, `tool-fs-search`.
- `tool-web` with fetch enabled (`fetch: true`, `searchTimeoutMs: 60000`) for research and checking public references.
- `skill-filesystem` with `customSkillDirs` pointing at the packaged PM skills directory in `@deepseek-ai/dsh-product-manager`; `tool-skill` for catalog/loading and `/` invocation.
- `tool-ask-user`, `tool-todo`, `tool-present`, `tool-document`.
- `tool-jobs` (kept so background shells are observable).
- Compaction group: `compaction-basic`, `command-compact`, `tool-result-pruner` with the same thresholds as the standard preset.

Excluded from this preset: plan mode, goals, schedules, subagents/workflows, agent teams, plugin manager tools, Cordis tooling, PTC program registry. The profile uses the default native tool registry.

### 6.3 PM skills

Skills are directory bundles at `packages/bundle/product-manager/skills/<name>/SKILL.md` with kebab-case names, required `name` and `description` frontmatter, optional `whenToUse`, and user/model invocable by default. Each skill is concise, self-contained, and uses only tools the preset provides. Skills that need templates/references keep them inside their own directory and reference them relatively.

Initial suite (11 skills):

| Skill | Purpose |
|---|---|
| `requirement-analysis` | Turn raw requests/ideas into a requirement brief: problem, target users, goals/non-goals, scenarios, constraints, assumptions, risks, open questions, and recommended next step. Ask only decision-changing questions. |
| `prd-writing` | Write a reviewable Markdown PRD with background, goals and success metrics, users/scenarios, scope, prioritized functional requirements, flows/states, UI requirements, edge cases, non-functional requirements, dependencies/risks, acceptance criteria, milestones, and open questions. |
| `user-stories` | Split requirements into user stories with priority and Given/When/Then acceptance criteria. |
| `prototype` | Build a clickable interface prototype as self-contained HTML/CSS/JS under `prototypes/<slug>/`, covering key screens, navigation, states, and realistic placeholder content; preview via the Web HTML renderer and deliver with `present`. |
| `user-research` | Plan and synthesize user research: interview guide (Mom Test style), survey, persona/JTBD framing, and synthesis structure. |
| `competitive-analysis` | Structured competitor comparison: competitors, dimensions, feature matrix, positioning, gaps, differentiation opportunities, and source caveats. |
| `prioritization` | Rank requirements with RICE, ICE, Kano, MoSCoW, or WSJF; show inputs, scores, and recommendation. |
| `metrics-and-experiments` | Define success metrics, metric tree, tracking plan, and A/B test hypothesis, sample, guardrails, and decision rules. |
| `roadmap-planning` | Build a phased roadmap/milestone plan with themes, dependencies, risks, and release checkpoints. |
| `feedback-synthesis` | Cluster user feedback/tickets/reviews into themes with evidence, pain points, opportunities, and recommendations. |
| `ux-review` | Review a prototype/interface with usability heuristics and state coverage; report issues by severity with concrete fixes. |

Shared workflow rules embedded across skills:

- Read the injected project context first; use configured resources when relevant and never claim to have opened a resource that was not accessed through a tool.
- Ask only questions whose answers materially change the output; otherwise state assumptions explicitly.
- Default outputs live under the session working directory: PRDs at `docs/prd/<slug>.md`, user-story files `docs/prd/<slug>-stories.md`, prototypes at `prototypes/<slug>/index.html` with optional same-folder classic `styles.css` / `app.js`. Use a short ASCII kebab-case slug; avoid overwriting existing files without user approval.
- Deliver final PRD and prototype files with `present` and link them in the closing response.
- Never hardcode real personal/company data; prototypes use clearly marked placeholder content.

Prototype constraints recorded in the `prototype` skill:

- Prefer one self-contained HTML file with inline CSS and inline JS. External dependencies are not available.
- Relative classic `.js` / `.css` files in the same prototype folder are permitted; ES module imports, CSS `url()`/`@import`, `fetch`, and remote resources are not.
- Use in-memory JS state, hash/tab navigation, and visible states (empty/loading/error/success) rather than network calls or storage APIs.
- Include a short “prototype scope / assumptions” header inside the prototype and explain open design decisions in the final response.
- The prototype remains viewable as static HTML when scripted previews are disabled by the user's Coding Tools preference; layout and core content must not depend on scripts.

### 6.4 Project settings host plugin (`@deepseek-ai/dsh-project-context`)

Config schema (every field volatile so settings edits apply live without remounting):

```ts ignore-check
type ProjectResourceKind =
  | 'repository' | 'document' | 'design' | 'tracker'
  | 'analytics' | 'feedback' | 'communication' | 'research' | 'other'

interface ProjectResource {
  kind: ProjectResourceKind
  name: string        // 1..120 chars, trimmed non-empty
  location: string    // 1..500 chars, URL or absolute/relative path description
  note?: string       // up to 500 chars
}

interface Config {
  projectName?: string       // up to 120 chars
  projectSummary?: string    // up to 2000 chars
  projectPath?: string       // optional absolute host path
  resources: ProjectResource[] // up to 50 entries
}
```

Validation rules:

- Trim strings; reject empty resource `name`/`location` and unknown `kind`.
- Bound field lengths and resource count at schema validation so a malformed settings write fails before persisting.
- `projectPath`, when non-empty, must be an absolute path (validated with the host platform's path rules). Invalid values are rejected by the settings write; the client page mirrors the rule for inline validation.
- All fields default to absent/empty so an unconfigured profile loads cleanly.

Model context:

- Register one `ctx.systemPrompt.context` contribution named `project-context:project`, `interpolate: false`, marked `required: true` (facts remain visible even if another plugin suppresses optional runtime context), with a dedicated context order next to working-directory context (add a named order constant in `system-prompt` rather than a bare number).
- The provider reads current volatile values on every assembly. When nothing is configured, it returns an empty string, which contributes no message.
- Text format is compact and deterministic:

```text
Project context for this session (configured in Product Manager settings):
Project: <projectName>
Summary: <projectSummary>
Project path: <projectPath>
Resources:
- <Kind label>: <name> — <location> (<note>)
```

- Kind labels are stable English model-facing labels (`Code repository`, `Product document`, `Design`, `Requirement tracker`, `Analytics`, `User feedback`, `Communication`, `Research`, `Other`).
- A resource `location` may be a URL, an absolute path, or a path relative to the configured `projectPath`; when no `projectPath` is configured, a relative location resolves from the session working directory. The context paragraph states this resolution rule whenever resources are present.
- Values are inserted verbatim as text without template interpolation so braces in names/URLs cannot fail assembly.
- The context text tells the model these are user-configured locations and that it must not claim to have read a resource it could not access.

Workspace integration:

- Inject `workspaceRegistry` optionally through `ctx.get('workspaceRegistry')`. This keeps the plugin usable in compositions without Workspace storage.
- On plugin start and on `loader/volatile-update` paths touching `projectPath` or `projectName`, serialize a best-effort check: when `projectPath` is a non-empty absolute path to an existing directory, call `workspaceRegistry.create(path, title?)` if it is not already registered (an existing registration is returned unchanged). Missing directories, files, storage failures, and disposal are logged as warnings and never fail plugin load or the settings write. No directory is created and no session is started.
- Workspace title policy: a newly created Workspace receives the trimmed `projectName` when it is non-empty, otherwise the registry default title from the directory basename. An already registered Workspace is never renamed by this plugin, so changing `projectName` later does not overwrite a title the user edited in the Workspace UI.
- Lifecycle policy: changing or clearing `projectPath` never deletes or archives a previously registered Workspace; the new valid path is ensured when present, and the user removes stale Workspaces through the existing Workspace controls. If a user deletes the Workspace for a still-configured `projectPath`, the next plugin start or project settings update re-registers it at that path because the configuration remains the source of truth. Existing Sessions keep their recorded workspace membership as the Workspace registry defines it.
- The registered workspace uses the existing Web Workspace UI; selecting it as a project lets new sessions run with that directory as their working directory.

No new Session events or stored session format fields are added: project context enters history through the existing system-prompt runtime-context logging path, and settings persist through the existing profile patch mechanism.

### 6.5 Project settings Web page (`@deepseek-ai/dsh-client-ui-settings-project`)

- Browser plugin registers a `settings.section` entry with id `project`, order 15 (between Models and Agent presets), localized label `项目` / `Project`, through `ctx.configForms.whileServed(['project-context'], ...)` so deployments without the host namespace show no page. Use the default section glyph unless an existing icon matches and is registered through `settings.section.icon`.
- Custom page layout using existing primitives/design tokens and following the settings section card layout:
  - Heading “项目设置” plus one-line description.
  - **Project basics**: project name input, project summary textarea.
  - **Project path**: absolute path input with a “选择目录” button that opens `remote.directoryPicker.pick()` when available; inline validation; hint that the path is shared with sessions and added to Workspaces when it is an existing directory.
  - **Project resources**: repeatable rows. Each row has a kind selector (代码仓库 / 产品文档 / 设计稿 / 需求看板 / 数据看板 / 用户反馈 / 沟通协作 / 调研资料 / 其他), name, location (URL or path), note, and a remove action. “添加资源” appends a row; existing rows remain editable. Validation prevents saving rows with blank name/location.
  - Staged form with Save/Discard via the shared settings form state/actions and conflict handling. Read-only state disables all controls. Saving writes only the `project-context` namespace through `configForms`; no client-side writes to other namespaces.
- Empty state: when no project fields are configured, the form shows empty inputs with hints and a short description of what project context does; it does not inject placeholder values into settings.
- All copy lives in the package's `src/client/locales.ts` dictionaries for the repository's supported locales (`en`, `zh`, `ja`, `es`, `fr`, `de`, `ru`, `pt`) and package locale metadata files follow existing client package conventions.
- Accessibility: labels associated with controls, keyboard reachable add/remove/directory buttons, validation messages announced/associated through the existing field patterns, and no hardcoded text.

### 6.6 Delivery and preview behavior

- PRD Markdown files and prototype HTML files are regular workspace files. The model calls `present` with final files; the turn tail shows delivery cards; clicking opens the right Sidebar preview.
- HTML preview behavior is owned by existing `ui-sidebar-documentpreview`: with Coding Tools enabled (default), scripts run inside a sandboxed blob iframe with `allow-scripts`; with it disabled, the static sanitized preview still shows inline-styled content.
- No new UI is added to the file preview or deliverables surfaces; the PM profile relies on the existing Web composition.

### 6.7 Failure handling

- Invalid project settings values fail at settings validation before persistence and show inline validation errors on the page.
- Unavailable config namespace/read-only profile disables editing, matching existing settings pages.
- Directory picker absence hides the pick action; manual path entry remains available.
- Workspace registration failures for a configured path are logged and never block boot or session creation; the model context still carries the path and the user can use existing Workspace controls to resolve it.
- Missing or invalid skill files follow existing skill-filesystem behavior (warning + omit); packaging tests assert every expected PM `SKILL.md` exists and parses.

## 7. Documentation and upgrade impact

- Add package READMEs (with Model Experience sections and Known Limitations where applicable) for the three new packages and update `packages/bundle/README.md` package table.
- Update `docs/architecture.md` shipped profile list to include `product-manager`.
- Update `docs/user/guide/` with a short product-manager profile guide (English/Chinese pair) covering launch (`dsh product-manager`), project settings fields, PM skills, PRD/prototype output paths, and HTML preview behavior.
- Regenerate generated catalogs/composition/CLI help affected by the new profile and config schemas.
- No externally breaking change: existing profiles and APIs are unchanged, so no upgrade guide entry is required. Adding the shipped preset display keys and the new system-prompt context order are additive API changes; JSDoc and subsystem catalog updates follow repository rules.

## 8. Verification plan

- Unit tests for `project-context`: config validation bounds/trims/absolute path; empty vs populated context rendering; live changes through `loader/volatile-update`; required context behavior; workspace registration success/idempotence/missing-dir/failure/disposal.
- Client tests for `ui-settings-project`: registration while namespace served, form state (edit/save/discard/conflict/read-only), resource row add/remove/validation, directory picker success/cancel/unavailable, locale keys, accessibility names.
- Composition tests: compose `base + web-app + product-manager`; assert only `preset-product-manager` is active, registry default is `product-manager`, `harness-dev-context` and other presets are disabled, project-context and ui-settings-project rows exist, and the packaged skills directory resolves to all expected skills.
- Real-composition loader test through `dsh-app-boot` (and a boot smoke via the `dsh` launcher/profile): boot product-manager profile, assert only the PM preset can create an agent, PM skills appear in the catalog, project settings values appear as durable model-visible context, and editing volatile settings updates the next turn's context.
- Profile initialization tests: `product-manager` template copies and `dsh plugin --profile product-manager` resolves packages from the installation; existing `PROFILE_TEMPLATES` iteration tests pass.
- Browser/UI evidence: assembled client test or Web e2e for saving project settings and seeing the saved values return after reload; verify the Settings section absent in the `web` profile and present in `product-manager`. Capture a browser GIF when opening a PR for this GUI change.
- Keyless recorded-session snapshot: add a scenario covering the product-manager preset's system prompt, tool schemas, PM skill catalog, and configured project context. Extend the snapshot harness/launcher profile mapping to accept the `product-manager` profile (or launch through a supported profile with an equivalent composition patch) within the same change, so replay proves the model-visible bytes.
- Documentation and repository gates: `pnpm run test` relevant packages, `pnpm run test:snapshot` selected scenario, `pnpm run test:web` targeted browser spec, `pnpm run typecheck`, `pnpm run lint`, `pnpm run build`/`build:check`, `pnpm run doc-sync`, `pnpm run hygiene`, and `pnpm run duplication` as applicable.

## 9. Decisions left to the builder

- Exact visual spacing/geometry and which existing settings primitives to reuse for the custom resource rows, consistent with `dsh-client-ui-ux`.
- Exact wording of the localized dictionaries (sentence case English; Chinese copy) and the PM skill prose, provided they satisfy the behavior above.
- Whether package tests live inside each new package or share a small test fixture for profile composition, following existing settings-page and bundle test conventions.
- Any generator or manifest updates needed by repository gates not enumerated above.
