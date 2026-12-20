# Develop Profile Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a `develop` Web profile with one developer agent preset, nine bundled development skills, and the shared project settings page/context.

**Architecture:** Add `@deepseek-ai/dsh-develop` over `dsh-base + dsh-web-app`; its patch disables the shipped Web presets and `harness-dev-context`, declares one `develop` preset pointing `skill-filesystem` at packaged skills, sets `agent-preset-registry.default`, and mounts the existing `project-context` and `ui-settings-project` rows. Register the profile in official templates, CLI dependencies, preset display dictionaries, tsconfig paths, tests, snapshots, generated docs, and guides.

**Tech Stack:** TypeScript ESM, Cordis, Vitest, Web real-composition scaffold, Playwright-less e2e scaffold, repository generators.

**Spec:** `docs/superpowers/specs/2026-12-19-develop-profile-design.md`

## Global Constraints

- Shipped template: `develop: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-develop'] }`.
- Only `preset-develop` stays active; `preset-standard`, `preset-ptc`, `preset-minimal`, `preset-cordis`, and `harness-dev-context` are disabled; `agent-preset-registry.default` is `develop`.
- Persona strictly implements from `docs/prd/` and `docs/architecture/`, refuses to guess on missing/conflicting/ambiguous documents, and keeps development documents under `docs/development/`.
- Skills: implementation-planning, requirement-traceability, code-implementation, test-authoring, debugging, architecture-compliance, code-review, verification, implementation-report.
- Mount `project-context` and `ui-settings-project`; change the shared model context header to "Project context for this session (configured in Project settings):".
- Client UI copy is locale-owned in all eight locales; English copy uses sentence case.
- No commits are created unless the user asks; keep the working tree as the deliverable.

## Review Focus

- Missing/contradictory PRD or architecture documents: persona and skills must stop and ask instead of inventing requirements or interfaces.
- Shared project-context header text change must update plugin tests, product-manager e2e expectations, and the product-manager snapshot fixture together.
- Develop profile must be detected as a Web template in the Docker entrypoint and seeded-profile docs without breaking non-Web profiles.
- Preset display copy must not break the locale completeness tests across all eight locales.
- Generated docs (`cli-help`, `config-catalog`, `module-graph`, `composition`, tsconfig paths) and `.i18n.yaml` pair hashes must remain in sync after edits.

---

### Task 1: Create the develop bundle package, patch, persona, and bundled skills

**Files:**
- Create: `packages/bundle/develop/package.json`, `tsconfig.json`, `src/index.ts`, `cordis.patch.yml`
- Create: `packages/bundle/develop/skills/{implementation-planning,requirement-traceability,code-implementation,test-authoring,debugging,architecture-compliance,code-review,verification,implementation-report}/SKILL.md`
- Create: `packages/bundle/develop/tests/bundle.spec.ts`, `tests/skills.spec.ts`
- Create: `packages/bundle/develop/README.md`, `README.zh.md`

- [ ] **Step 1: Mirror `packages/bundle/product-manager` manifest structure for `@deepseek-ai/dsh-develop`**, including all preset dependencies plus `dsh-project-context`, `dsh-client-ui-settings-project`, `skills` in `files`, and `dsh.bundle.patch`.
- [ ] **Step 2: Write `cordis.patch.yml`** disabling the four Web presets and `harness-dev-context`, defaulting the registry to `develop`, and inserting `project-context`, `ui-settings-project`, and `preset-develop` with the developer persona and skill root expression.
- [ ] **Step 3: Write the nine skills** with matching frontmatter and workflows grounded in `docs/prd/`, `docs/architecture/`, and `docs/development/`.
- [ ] **Step 4: Write bundle and skills tests** mirroring the product-manager tests and asserting persona/load/placeholder/directory/README constraints.
- [ ] **Step 5: Run** `pnpm exec vitest run packages/bundle/develop/tests`.

### Task 2: Make project settings shared by product-manager and develop

**Files:**
- Modify: `packages/context/project-context/src/index.ts`, `tests/project-context.spec.ts`, `README.md`, `README.zh.md`, `package.json`
- Modify: `packages/client/ui-settings-project/README.md`, `README.zh.md`
- Modify: `apps/web/tests/product-manager-profile.e2e.ts`, `product-manager-project-settings.e2e.ts`, `snapshots/web/product-manager-profile/session.v4.jsonl`
- Modify: `packages/preset/agent-preset/skills/dsh-doc/references/packages.md` (regenerated later) or source package description.

- [ ] **Step 1: Change the context header** to `Project context for this session (configured in Project settings):` and update `project-context` tests/README/snapshot expectations.
- [ ] **Step 2: Update descriptions/READMEs** to name both profiles and the shared page.
- [ ] **Step 3: Run** `pnpm exec vitest run packages/context/project-context/tests`.

### Task 3: Register the profile and preset display copy

**Files:**
- Modify: `packages/util/official-bundles/src/bundles.ts`, `src/plugin-manager.ts`, `tests/official-bundles.spec.ts`, `README.md`, `README.zh.md`
- Modify: `apps/cli/package.json`, `README.md`, `README.zh.md`, `reference/README.md`, `reference/README.zh.md`, `tests/args.spec.ts`, `tests/profile-mcp.spec.ts`
- Create: `apps/cli/tests/profiles/develop-smoke.spec.ts`
- Modify: `packages/preset/agent-preset-registry/src/display.ts`, `src/types.ts`
- Modify: `packages/client/ui-agent-preset/src/client/locales.ts`, `tests/locales.client.spec.ts`
- Modify: `scripts/check-workspace-constraints.ts`, `scripts/gen-doc-graphs.ts`
- Modify: `tsconfig.base.json`, `tsconfig.host.json`, `apps/web/tsconfig.json`
- Modify: `docker/entrypoint.sh`, `deploy/env.example`, `scripts/docker-entrypoint.spec.ts`
- Update `pnpm-lock.yaml` via install.

- [ ] **Step 1: Add template, hidden bundle, CLI dependency, and preset locale keys** with all eight translations.
- [ ] **Step 2: Add smoke/unit tests** and update existing profile-list tests.
- [ ] **Step 3: Add tsconfig and workspace-constraint entries; add develop to Docker Web profile detection and tests.**
- [ ] **Step 4: Run focused tests** for official bundles, CLI profiles/args/MCP, locale specs, and entrypoint.

### Task 4: Documentation, generated files, and real-composition snapshot

**Files:**
- Create: `docs/user/guide/develop.md`, `docs/user/guide/develop.zh.md`, `docs/user/guide/develop.i18n.yaml`
- Modify: `docs/user/guide/index.md`, `index.zh.md`, `docs/architecture.md`, `docs/architecture.zh.md`, `website/docs.ts`
- Modify: `packages/bundle/README.md`, `.zh.md`, `packages/bundle/base/README.md`, `.zh.md`, `packages/boot/app-boot/README.md`, `.zh.md`
- Generate: `apps/cli/composition.md`, `docs/cli-help.md`, `.zh.md`, `docs/config-catalog.md`, `.zh.md`, `docs/module-graph.md`, `.zh.md`, `packages/preset/agent-preset/skills/dsh-doc/references/packages.md`
- Create: `snapshots/web/develop-profile/*`, `apps/web/tests/develop-profile.e2e.ts`
- Update `.i18n.yaml` pairing records for edited docs.

- [ ] **Step 1: Write the developer guide pair, index links, website entry, architecture/bundle/app-boot docs.**
- [ ] **Step 2: Run generators** (`gen-tsconfig-paths`, `gen-cli-help`, `gen-config-catalog`, `gen-doc-graphs`, `gen-plugin-packages`) and refresh `.i18n.yaml` files.
- [ ] **Step 3: Add the develop-profile snapshot fixture and e2e test** (derived from architect profile fixture with develop preset/persona/skills and project context).
- [ ] **Step 4: Run** snapshot corpus and targeted e2e tests.
- [ ] **Step 5: Run typecheck, lint, build, and relevant doc gates.**
