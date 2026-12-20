# Develop Profile Design

Date: 2026-12-19 · Status: Approved

## 1. Intent

Add a shipped `develop` profile to DeepSeek Harness for software development work that must strictly follow the product requirement documents under `docs/prd/` and the architecture design documents under `docs/architecture/`.

The profile mirrors the shipped `product-manager` and `architect` profiles: a Web profile over `dsh-base` + `dsh-web-app` with one role-specific agent preset, a bundled skill suite, and the shared project settings page and model context. The developer reads the PRD and architecture documents first, implements production code and tests in the repository layout, and never silently changes requirements, architecture, module boundaries, or interfaces.

## 2. Goals

- `dsh develop` (and `dsh --profile develop`) boots a Web profile-derived application.
- The profile exposes only the `develop` agent preset; the shipped `standard`, `ptc`, `minimal`, and `cordis` presets and `harness-dev-context` are disabled, and `develop` is the default preset.
- The preset's persona restricts the role to implementation guided by `docs/prd/` and `docs/architecture/`; missing, ambiguous, or conflicting documents stop the task and ask the user instead of guessing.
- The profile mounts `project-context` and `ui-settings-project` so Settings → Project supplies the project working path, resources, and durable model context shared with the product-manager profile.
- The bundle ships a development skill suite under `skills/` for implementation planning, requirement traceability, implementation, test authoring, debugging, architecture compliance, code review, verification, and implementation reporting.
- Shipped-profile integration is complete: template registry, CLI dependency, hidden bundle list, preset display copy in all eight locales, tests, snapshots, generated docs, and user guides.

## 3. Non-goals

- No changes to the existing `web`, `product-manager`, `architect`, `headless`, `sdk`, `sdk-minimal`, or `acp` profiles or their presets.
- No new model-facing tools; the preset uses the existing file, shell, web, skill, ask-user, todo, job, present, document, and compaction tools.
- No product-requirement or architecture authoring by the developer persona; those documents are inputs, and changes to them require an explicit user request.
- No new persistence format or Session events.
- No automatic enforcement of requirement or architecture compliance beyond the persona, skills, and the repository's existing tests and checks.

## 4. Approaches considered

- **Chosen: dedicated bundle over base + web-app, matching `product-manager`/`architect`.** Reuses profile composition, skill discovery, preset registry, and project settings; keeps the persona and skills isolated per role.
- Rejected: a second preset inside the existing `web` profile. The role would share the Web preset roster and could not enforce the role's restricted tool/persona composition by default.
- Rejected: reusing the `architect` or `web` preset with a different persona only. It would either lose the strict implementation-only scope or lose the bundled skill suite and dedicated preset copy.

## 5. Design

### 5.1 Profile and bundle layout

Add a shipped template:

```text
develop: {
  bundles: [
    '@deepseek-ai/dsh-base',
    '@deepseek-ai/dsh-web-app',
    '@deepseek-ai/dsh-develop',
  ],
}
```

New package `packages/bundle/develop` (`@deepseek-ai/dsh-develop`) with `cordis.patch.yml`, `src/index.ts` (no runtime API), `skills/<name>/SKILL.md`, README pair, and tests.

`cordis.patch.yml` disables `preset-standard`, `preset-ptc`, `preset-minimal`, `preset-cordis`, and `harness-dev-context`, sets `agent-preset-registry.default` to `develop`, and inserts:

- `project-context` (`@deepseek-ai/dsh-project-context`)
- `ui-settings-project` (`@deepseek-ai/dsh-client-ui-settings-project`)
- `preset-develop` (`@deepseek-ai/dsh-agent-preset`) with `id: develop`, `order: 1`, the developer persona prefix, `agent-instructions`, `time-context`, bash/pwsh, fs, fs-search, web, the packaged `skill-filesystem` root, skill, ask-user, todo, jobs, present, document, and compaction rows matching the PM/architect presets.

### 5.2 Developer persona and workflow

The persona prefix states that the developer implements software strictly according to the product requirement documents under `docs/prd/` and the architecture design documents under `docs/architecture/` (including module decomposition, dependency rules, interfaces, and ADRs under `docs/architecture/adr/`). It implements production code, tests, and configuration in the repository layout; it does not invent or silently change requirements, architecture, module boundaries, or interfaces, and stops to ask when documents are missing, contradictory, ambiguous, or when a change would require modifying them. It checks project working path, Git repository, and working main branch before starting; keeps development documents under `docs/development/` (`<slug>-plan.md`, `<slug>-report.md`, `<slug>-verification.md`, plus traceability or compliance notes); and runs the Git workflow: sync mainline, create `develop/<slug>` branch, implement, verify with tests/typecheck/lint/build, review, commit related implementation and development documents only, merge into mainline, and push. It never force-pushes, discards local changes, or commits unrelated files, and replies in the user's language.

### 5.3 Bundled development skills

Nine skills under `packages/bundle/develop/skills/`:

| Skill | Purpose |
|---|---|
| `implementation-planning` | Read PRD and architecture documents, map requirements and acceptance criteria to modules, interfaces, files, and tests, and write `docs/development/<slug>-plan.md`. |
| `requirement-traceability` | Build and check the requirement-to-implementation-to-test matrix, list gaps, conflicts, and ambiguities as blockers, and write `docs/development/<slug>-traceability.md`. |
| `code-implementation` | Implement strictly within documented module boundaries and interfaces using existing repository patterns; no scope creep or requirement changes. |
| `test-authoring` | Write unit, integration, and end-to-end tests covering acceptance criteria and edge/failure cases, and run them. |
| `debugging` | Reproduce, isolate, and root-cause failures before making minimal fixes with regression tests. |
| `architecture-compliance` | Compare the implementation with the documented module decomposition, dependency rules, and interfaces; report and fix violations without changing architecture documents silently; write `docs/development/<slug>-compliance.md`. |
| `code-review` | Review changes against requirements, architecture, error handling, security, tests, and repository conventions; report findings by severity with evidence. |
| `verification` | Run the relevant tests, typecheck, lint, and build, report exact commands and results, and write `docs/development/<slug>-verification.md`. |
| `implementation-report` | Produce `docs/development/<slug>-report.md` mapping each requirement to changed code and tests, recording verification evidence, deviations, and blockers. |

### 5.4 Project settings reuse

`project-context` renders the configured project path and resources as durable model context and registers the project path as a Workspace; `ui-settings-project` provides Settings → Project. Because both `product-manager` and `develop` mount them, the model context header changes from "configured in Product Manager settings" to "configured in Project settings", and the package READMEs/descriptions name both profiles. Its tests and the product-manager snapshot fixture/e2e expectations update with the text.

### 5.5 Integration and documentation

- `packages/util/official-bundles`: add the `develop` template and hidden bundle; update its tests and README pair.
- `apps/cli`: add `@deepseek-ai/dsh-develop` dependency; update profile lists in README pairs, composition, MCP profile test, CLI args test, and add `develop-smoke.spec.ts`.
- `packages/preset/agent-preset-registry`: add built-in display keys; `packages/client/ui-agent-preset`: add all eight locale entries and update its locale test.
- `tsconfig.base.json`, `tsconfig.host.json`, `apps/web/tsconfig.json`: paths/references/test include.
- `scripts/check-workspace-constraints.ts`: allow `skills` in `@deepseek-ai/dsh-develop`.
- `scripts/gen-doc-graphs.ts`: include `develop` in the base composition summary.
- Docs: new `docs/user/guide/develop.md` + Chinese pair + `.i18n.yaml`, guide index links, `website/docs.ts` entry, `docs/architecture` profile and bundle lists, `packages/bundle/README.md`, `packages/bundle/base/README.md`, `packages/boot/app-boot/README.md`, and generated CLI help/config catalog/module graph/composition.
- Deployment helper: add `develop` to Docker entrypoint's shipped Web profile detection and deploy env example comment, with tests.
- Tests: bundle unit tests, skills discovery tests, CLI composition smoke, Web real-composition e2e with a committed authored snapshot under `snapshots/web/develop-profile/`.

## 6. Verification plan

- `pnpm exec vitest run packages/bundle/develop/tests packages/util/official-bundles/tests packages/client/ui-agent-preset/tests/locales.client.spec.ts packages/context/project-context/tests apps/cli/tests/profiles/develop-smoke.spec.ts apps/cli/tests/args.spec.ts apps/cli/tests/profile-mcp.spec.ts scripts/docker-entrypoint.spec.ts`.
- `pnpm run test:web` targeted `apps/web/tests/develop-profile.e2e.ts` and product-manager profile tests after the header text change.
- Regenerate docs with `pnpm run gen-tsconfig-paths`, `gen-cli-help`, `gen-config-catalog`, `gen-doc-graphs`, and refresh `.i18n.yaml` with `verify-translation-pairing --write`.
- `pnpm run typecheck`, `pnpm run lint`, `pnpm run build` and the relevant doc gates (`pnpm run test:docs`).
- Update `pnpm-lock.yaml` for the new workspace package and CLI dependency.
