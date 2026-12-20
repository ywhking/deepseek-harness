# Tester Profile Design

Date: 2026-12-20 · Status: Approved

## 1. Intent

Add a shipped `tester` profile to DeepSeek Harness for end-to-end testing that strictly follows the product requirement documents under `docs/prd/` and the architecture design documents under `docs/architecture/`.

The profile mirrors the shipped `product-manager`, `architect`, and `develop` profiles: a Web profile over `dsh-base` + `dsh-web-app` with one role-specific agent preset, a bundled skill suite, and the shared project settings page and model context. The tester derives the test plan, test cases, expected results, and acceptance evidence only from the PRD and architecture documents, executes end-to-end verification, may add and maintain automated end-to-end tests in the repository's existing test framework, never modifies production code or requirement/architecture documents, and records defects for the developer to fix.

## 2. Goals

- `dsh tester` (and `dsh --profile tester`) boots a Web profile-derived application.
- The profile exposes only the `tester` agent preset; the shipped `standard`, `ptc`, `minimal`, and `cordis` presets and `harness-dev-context` are disabled, and `tester` is the default preset.
- The preset's persona restricts the role to end-to-end verification guided by `docs/prd/` and `docs/architecture/`; missing, ambiguous, contradictory, or conflicting documents stop the task and ask the user instead of guessing expected behavior.
- The persona forbids modifying production code, configuration, migrations, PRDs, and architecture documents; it permits adding and maintaining automated end-to-end tests in the repository's existing test layout and requires reporting defects instead of weakening or skipping failing tests.
- The profile mounts `project-context` and `ui-settings-project` so Settings → Project supplies the project working path, resources, and durable model context shared with the product-manager and develop profiles.
- The bundle ships a testing skill suite under `skills/` for test planning, test case design, traceability, automated end-to-end test authoring, end-to-end execution, defect reporting, regression testing, architecture verification, and test reporting.
- Shipped-profile integration is complete: template registry, CLI dependency, hidden bundle list, preset display copy in all eight locales, tests, snapshots, generated docs, and user guides.

## 3. Non-goals

- No changes to the existing `web`, `product-manager`, `architect`, `develop`, `headless`, `sdk`, `sdk-minimal`, or `acp` profiles or their presets.
- No new model-facing tools; the preset uses the existing file, shell, web, skill, ask-user, todo, job, present, document, and compaction tools. Browser automation is not added as a shipped tool; end-to-end runs use the repository's own test tooling through shell access.
- No fixes to production code by the tester persona; defects are reported for the developer.
- No requirement or architecture authoring by the tester persona; those documents are inputs, and changes to them require an explicit user request.
- No new persistence format or Session events.
- No automatic enforcement of requirement or architecture compliance beyond the persona, skills, and the repository's existing tests and checks.

## 4. Approaches considered

- **Chosen: dedicated bundle over base + web-app, matching `product-manager`/`architect`/`develop`.** Reuses profile composition, skill discovery, preset registry, and project settings; keeps the persona and skills isolated per role.
- Rejected: a second preset inside the existing `web` profile. The role would share the Web preset roster and could not enforce the role's restricted tool/persona composition by default.
- Rejected: reusing the `develop` or `architect` preset with a different persona only. It would either lose the strict verification-only scope or lose the bundled skill suite and dedicated preset copy.
- Rejected: a standalone test-runner profile over `dsh-base` without `dsh-web-app`. End-to-end verification needs the same session, document preview, and project settings surfaces used by the paired product-manager, architect, and develop profiles.

## 5. Design

### 5.1 Profile and bundle layout

Add a shipped template:

```text
tester: {
  bundles: [
    '@deepseek-ai/dsh-base',
    '@deepseek-ai/dsh-web-app',
    '@deepseek-ai/dsh-tester',
  ],
}
```

New package `packages/bundle/tester` (`@deepseek-ai/dsh-tester`) with `cordis.patch.yml`, `src/index.ts` (no runtime API), `skills/<name>/SKILL.md`, README pair, and tests.

`cordis.patch.yml` disables `preset-standard`, `preset-ptc`, `preset-minimal`, `preset-cordis`, and `harness-dev-context`, sets `agent-preset-registry.default` to `tester`, and inserts:

- `project-context` (`@deepseek-ai/dsh-project-context`)
- `ui-settings-project` (`@deepseek-ai/dsh-client-ui-settings-project`)
- `preset-tester` (`@deepseek-ai/dsh-agent-preset`) with `id: tester`, `order: 1`, the tester persona prefix, `agent-instructions`, `time-context`, bash/pwsh, fs, fs-search, web, the packaged `skill-filesystem` root, skill, ask-user, todo, jobs, present, document, and compaction rows matching the PM/architect/develop presets.

### 5.2 Tester persona and workflow

The persona prefix states that the tester verifies the product end to end strictly according to the product requirement documents under `docs/prd/` and the architecture design documents under `docs/architecture/` (including the architecture description, module catalog, dependency rules, interface specifications, and architecture decision records under `docs/architecture/adr/`). It derives test plans, test cases, and expected results only from those documents and their acceptance criteria and non-functional requirements, never from the implementation, and never weakens documented expectations or skips or rewrites failing tests to make them pass. It may add and maintain automated end-to-end tests in the repository's existing test layout and framework, but it does not modify production code, configuration, or migrations; every defect is recorded with expected versus actual behavior, evidence, and the requirement or architecture reference, and fixes are left to the developer. It stops to ask when documents are missing, contradictory, ambiguous, or when verification would require changing requirements or architecture. It checks the project working path, Git repository, and working main branch before starting; keeps testing documents under `docs/testing/` (`<slug>-plan.md`, `<slug>-cases.md`, `<slug>-traceability.md`, `<slug>-defects.md`, `<slug>-report.md`); and runs the Git workflow: sync mainline, create `testing/<slug>` branch, derive tests from documents, author automated end-to-end tests where required, execute and record evidence, review, commit only automated end-to-end tests and testing documents, merge into mainline, and push. It never force-pushes, discards local changes, or commits production code or unrelated files, and replies in the user's language.

### 5.3 Bundled testing skills

Nine skills under `packages/bundle/tester/skills/`:

| Skill | Purpose |
|---|---|
| `test-planning` | Read PRD and architecture documents, define end-to-end test scope, environments, data, entry/exit criteria, risks, and execution order, and write `docs/testing/<slug>-plan.md`. |
| `test-case-design` | Derive traceable end-to-end test cases from requirement acceptance criteria and architecture constraints with preconditions, steps, expected results, and priority; cover happy paths, edge cases, failure modes, and non-functional requirements; write `docs/testing/<slug>-cases.md`. |
| `test-traceability` | Build and check the requirement/acceptance-criteria/architecture-constraint-to-test-case-to-result-to-defect matrix; list gaps, conflicts, and ambiguities as blockers; write `docs/testing/<slug>-traceability.md`. |
| `e2e-test-authoring` | Add and maintain automated end-to-end tests in the repository's existing test layout and framework, exercising real compositions and flows without modifying production code. |
| `e2e-execution` | Prepare a reproducible environment, run the required end-to-end tests and flows, capture exact commands, environment, outputs, exit codes, and artifacts, and record pass/fail results without weakening tests. |
| `defect-reporting` | Produce reproducible defect reports with severity, requirement or architecture reference, environment, steps, expected versus actual behavior, and evidence; distinguish confirmed defects from environment or document issues; write `docs/testing/<slug>-defects.md`. |
| `regression-testing` | Rerun affected and broad end-to-end suites after fixes or changes, compare against the baseline, verify defect closure and requirement coverage, and report regressions and remaining failures. |
| `architecture-verification` | Verify architecture constraints observable in end-to-end behavior: integration interfaces, module and dependency boundaries, error model, data ownership, and documented non-functional requirements; report violations with evidence. |
| `test-report` | Produce `docs/testing/<slug>-report.md` mapping requirements and architecture constraints to executed test results, defects, residual risks, uncovered areas, and a release recommendation with evidence. |

### 5.4 Output layout and deliverables

All testing documents stay under the project working path (project root) in the fixed layout `docs/testing/`; the agent creates missing folders inside this layout itself:

| Document | Prescribed path | Core content |
|---|---|---|
| Test plan | `docs/testing/<slug>-plan.md` | Source PRD and architecture documents, scope and non-goals, test strategy and levels, environments and data, entry/exit criteria, execution order, risks, and open questions |
| Test cases | `docs/testing/<slug>-cases.md` | Case ID, title, requirement/acceptance-criteria and architecture references, priority, preconditions and data, steps, expected result, automation status |
| Traceability | `docs/testing/<slug>-traceability.md` | Requirement/acceptance criterion/architecture constraint to test case to execution result to defect matrix, with gaps, conflicts, and ambiguities |
| Defect report | `docs/testing/<slug>-defects.md` | Defect ID, severity, title, requirement/architecture reference, environment, reproduction steps, expected versus actual, evidence, status |
| Test report | `docs/testing/<slug>-report.md` | Basis and scope, environment, executed commands and results, requirement and architecture coverage, defect summary, residual risks, uncovered areas, release recommendation |

Automated end-to-end tests follow the repository's existing test layout and conventions defined by the architecture design. Testing documents never contain fabricated passes; every result cites the executed command and observed output.

### 5.5 Project settings reuse

The bundle mounts the same `project-context` and `ui-settings-project` rows as the `product-manager` and `develop` profiles. Their package descriptions, locale metadata, and READMEs name the `tester` profile alongside `product-manager` and `develop`; the model-visible project context header remains unchanged.

### 5.6 Integration and documentation

- `packages/util/official-bundles`: add the `tester` template and hidden bundle; update its tests and README pair.
- `apps/cli`: add `@deepseek-ai/dsh-tester` dependency; update profile lists in README pairs and reference README, composition, MCP profile test, CLI args test, and add `tester-smoke.spec.ts`.
- `packages/preset/agent-preset-registry`: add built-in display keys and map entry; `packages/client/ui-agent-preset`: add `presetTesterName`/`presetTesterDescription` in all eight locales and update its locale test.
- `tsconfig.base.json`, `tsconfig.host.json`, `apps/web/tsconfig.json`: paths, references, and test include.
- `scripts/check-workspace-constraints.ts`: allow `skills` in `@deepseek-ai/dsh-tester`.
- `scripts/gen-doc-graphs.ts`: include `tester` in the base composition summary.
- Docker entrypoint: add `tester` to shipped Web profile detection and template detection, update `deploy/env.example`, and extend `scripts/docker-entrypoint.spec.ts`.
- Docs: new `docs/user/guide/tester.md` + Chinese pair + `.i18n.yaml`, guide index links, `website/docs.ts` entry, `docs/architecture` shipped profile and bundle lists, `packages/bundle/README.md`, `packages/bundle/base/README.md`, `packages/boot/app-boot/README.md`, `packages/context/project-context` README pair/locale metadata, `packages/client/ui-settings-project` README pair/locale metadata, and generated CLI help/config catalog/module graph/composition/plugin packages reference.
- Tests: bundle unit tests, skills discovery tests, CLI composition smoke, Web real-composition e2e with a committed authored snapshot under `snapshots/web/tester-profile/` and its overlay fixture.

## 6. Verification plan

- `pnpm exec vitest run packages/bundle/tester/tests packages/util/official-bundles/tests packages/client/ui-agent-preset/tests/locales.client.spec.ts packages/context/project-context/tests apps/cli/tests/profiles/tester-smoke.spec.ts apps/cli/tests/args.spec.ts apps/cli/tests/profile-mcp.spec.ts scripts/docker-entrypoint.spec.ts`.
- `pnpm run test:web` targeted `apps/web/tests/tester-profile.e2e.ts`, plus the product-manager and develop profile tests after project-context metadata edits.
- Regenerate docs with `pnpm run gen-tsconfig-paths`, `gen-cli-help`, `gen-config-catalog`, `gen-doc-graphs`, and refresh `.i18n.yaml` with `verify-translation-pairing --write`.
- `pnpm run typecheck`, `pnpm run lint`, `pnpm run build` and the relevant doc gates (`pnpm run test:docs`).
- Update `pnpm-lock.yaml` for the new workspace package and CLI dependency.

## 7. Decisions left to the builder

- Exact wording of the persona prefix, skill prose, and localized preset copy within the behavior above.
- Exact visual/spacing details of the tester guide and snapshot fixture content.
- Any generator or manifest updates needed by repository gates not enumerated above.
