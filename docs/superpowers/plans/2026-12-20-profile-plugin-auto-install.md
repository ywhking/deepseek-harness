# Profile Default Plugin Auto-Install Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Automatically install `superpowers-dsh@0.5.0` and `@lijian-ui/dsh-im-gateway@0.3.5` into every newly created Web-profile instance, with warning-and-continue failure plus retry on next boot, and seed all five Web profiles in the Docker image.

**Architecture:** A new CLI module owns the auto-install marker (`.dsh-auto-install.json`) and runs the plugin manager's `runPluginCommand` before profile loading. The launcher writes a pending marker only when it creates/replaces a profile whose bundles include `@deepseek-ai/dsh-web-app`; existing profiles without a marker are untouched, and a pending marker is retried on later boots until a successful install writes `installed`. The Dockerfile seeds the same five Web profiles at build time using the existing pinned build args.

**Tech Stack:** TypeScript (ESM, strict), Node.js, Commander, Cordis app-boot/plugin-manager, Vitest, pnpm, Dockerfile/entrypoint shell, repository doc generators.

**Spec:** [docs/superpowers/specs/2026-12-20-profile-plugin-auto-install-design.md](../specs/2026-12-20-profile-plugin-auto-install-design.md)

## Global Constraints

- Web-profile predicate: `@deepseek-ai/dsh-web-app` appears in the profile manifest's `dsh.profile.bundles` (covers `web`, `product-manager`, `architect`, `develop`, `tester` and custom profiles copied from Web templates).
- Only newly created/replaced profiles get a marker. Pre-existing profiles and Docker seeded instance homes have no marker and must never be modified by auto-install. `dsh plugin` initialization does not write the marker.
- Auto-install specs are exactly `superpowers-dsh@0.5.0` and `@lijian-ui/dsh-im-gateway@0.3.5`, installed with `--allow-build=protobufjs` through the plugin-manager operation path (profile lock, compatibility checks, bundle reconciliation), before profile layers load.
- Failure prints a warning (including the manual retry command) and continues booting; the marker remains `pending` and retries on the next boot. Success writes `installed` and prints one concise line.
- `DSH_AUTO_INSTALL_DISABLED` non-empty skips installation with no warning and leaves a pending marker; blank/unset enables it. Tests default this variable to `'1'` through shared test setup/helpers and opt back in only in dedicated tests.
- Existing uncommitted working-tree changes are unrelated; do not revert them and touch only files named by a task. Do not commit or push unless the user explicitly asks.
- New exported APIs need JSDoc with `@param`/`@returns` where applicable. Documentation pairs update both English and Chinese and re-record `*.i18n.yaml` with `pnpm run verify-translation-pairing --write <pair>`.

## Review Focus

- A failed first install must leave the profile bootable with the warning on stderr and retry on the next boot, not remain silently broken or fail startup. Covered by Task 2 integration tests.
- Existing profiles (including a pre-created profile with no marker and Docker-created seeds) must never trigger pnpm or rewrite their manifest; disabling the variable must also never trigger pnpm and must write a pending marker only for new Web profiles. Covered in Tasks 1–4.
- Non-Web profiles (`headless`, `sdk`, `sdk-minimal`, `acp`) must never auto-install. Covered in Task 1 unit tests and Task 2 integration tests.
- Concurrently running `dsh web --help` and normal boot must not lose the pending marker or run a duplicate install after success; the plugin manager's profile lock and the marker transition must remain consistent. Covered by marker state tests and repeated-boot integration tests.
- Test/CI child processes must not reach the package registry through auto-install; every existing Vitest lane and explicit web-test CLI spawn must inherit or set `DSH_AUTO_INSTALL_DISABLED=1` unless the dedicated auto-install tests clear it. Covered in Task 3.

---

### Task 1: Auto-install module and unit tests

**Files:**
- Create: `apps/cli/src/auto-install.ts`
- Test: `apps/cli/tests/auto-install.spec.ts`

**Interfaces:**
- Produces:
  - `AUTO_INSTALL_PLUGINS: readonly ['superpowers-dsh@0.5.0', '@lijian-ui/dsh-im-gateway@0.3.5']`
  - `AUTO_INSTALL_MARKER_FILENAME = '.dsh-auto-install.json'`
  - `AUTO_INSTALL_DISABLED_ENV = 'DSH_AUTO_INSTALL_DISABLED'`
  - `WEB_PROFILE_BUNDLE = '@deepseek-ai/dsh-web-app'`
  - `type AutoInstallStatus = 'pending' | 'installed'`
  - `isWebProfileDir(dir: string): boolean`
  - `readAutoInstallState(dir: string): AutoInstallStatus | undefined`
  - `markAutoInstallPending(dir: string): void`
  - `prepareNewProfileAutoInstall(dir: string): void` (writes pending only when Web profile and no marker exists)
  - `markAutoInstallInstalled(dir: string): void`
  - `ensureDefaultPlugins(options: { profile: string; dir: string; instance?: string; installAnchor: string; cwd: string; home: string; runPluginCommand?: typeof import('@deepseek-ai/dsh-plugin-manager/operations').runPluginCommand; env?: NodeJS.ProcessEnv; stderr?: (text: string) => void }): Promise<void>`

- [ ] **Step 1: Write failing unit tests**

Create `apps/cli/tests/auto-install.spec.ts` importing the module symbols, `mkdtempSync`/`mkdirSync`/`writeFileSync`/`readFileSync`/`existsSync`, `tmpdir`, `join`, and `vi`. Add tests:
- `isWebProfileDir` returns true for a manifest containing `@deepseek-ai/dsh-web-app`, false for a base-only manifest.
- `readAutoInstallState` returns `undefined` when missing, `pending` for a pending or malformed marker, and `installed` for `{"status":"installed"}`; `prepareNewProfileAutoInstall` writes pending only for Web profiles and leaves an existing installed marker unchanged.
- `ensureDefaultPlugins` with an injected `runPluginCommand` resolves `{ exitCode: 0, output: '', truncated: false, logPath: '/tmp/log' }`, asserts the call receives `['add', '--allow-build=protobufjs', 'superpowers-dsh@0.5.0', '@lijian-ui/dsh-im-gateway@0.3.5']` and context `{ profile, dir, installAnchor, cwd, home }`, leaves the marker `installed`, and writes the success line to `stderr`.
- A nonzero `runPluginCommand` result warns to `stderr` containing the profile name and manual retry command, leaves the marker `pending`, and resolves without throwing; a thrown error behaves the same.
- `DSH_AUTO_INSTALL_DISABLED: '1'` skips the injected runner entirely, writes no success/warning line, and leaves a pending marker.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run apps/cli/tests/auto-install.spec.ts`

Expected: FAIL — module does not exist.

- [ ] **Step 3: Implement `apps/cli/src/auto-install.ts`**

Export the constants and types above with module/export JSDoc. Implement:
- Marker path `join(dir, AUTO_INSTALL_MARKER_FILENAME)`; write `{ "status": "pending" | "installed", "plugins": [...AUTO_INSTALL_PLUGINS] }` with JSON and trailing newline, mode `0o600`. Read with `readFileSync`; missing file returns `undefined`; parse failure or any status other than `installed` returns `pending`.
- `isWebProfileDir` reads `package.json` via `readProfileManifest('dsh', dir)` from `@deepseek-ai/dsh-app-boot` and checks `dsh.profile.bundles` includes `WEB_PROFILE_BUNDLE`.
- `ensureDefaultPlugins` returns immediately unless `readAutoInstallState(dir) === 'pending'`; returns when `(env[AUTO_INSTALL_DISABLED_ENV] ?? '') !== ''`; builds `{ profile, dir, installAnchor, cwd, home }` context; calls runner (default imported `runPluginCommand`) with args `['add', '--allow-build=protobufjs', ...AUTO_INSTALL_PLUGINS]` and options `{ execution: 'cli', outputBytes: 16384, lockWaitMs: 120_000, lookupTimeoutMs: 120_000 }`. `exitCode === 0` marks installed and writes `dsh: installed default plugins for profile "<profile>": superpowers-dsh@0.5.0, @lijian-ui/dsh-im-gateway@0.3.5\n` to `stderr` (default `process.stderr.write`); other results or thrown errors write a warning including `automatic plugin installation`, the profile/instance, failure reason from `result.output`/error, and manual command `dsh plugin --profile <profile>${instance !== undefined && instance !== profile ? ` --instance ${instance}` : ''} add --allow-build=protobufjs superpowers-dsh@0.5.0 @lijian-ui/dsh-im-gateway@0.3.5`, then resolve leaving marker pending.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm exec vitest run apps/cli/tests/auto-install.spec.ts`

Expected: PASS.

---

### Task 2: Wire auto-install into profile boot and dump creation

**Files:**
- Modify: `apps/cli/src/profile-boot.ts` (`prepareProfile`, `composeProfile`, new `prepareProfileForRun`)
- Test: `apps/cli/tests/auto-install.e2e.ts` (new; fake pnpm fixture and CLI integration)
- Test: `apps/cli/tests/built-bin.e2e.ts` or `apps/cli/tests/auto-install.e2e.ts` for dump-created pending marker

**Interfaces:**
- Consumes: Task 1 exports `prepareNewProfileAutoInstall`, `readAutoInstallState`, `ensureDefaultPlugins`.
- Produces: boot path calls `prepareProfileForRun` which pre-initializes a missing shipped profile (`initProfile` + `PROFILE_TEMPLATES`) or replaces via `--from-default-profile`, writes the pending marker for Web profiles, runs `ensureDefaultPlugins` when pending, then calls `prepareProfile` to load the updated layers. `prepareProfile` itself writes the pending marker after loading when it created/replaced a profile.

- [ ] **Step 1: Write failing integration tests**

Create `apps/cli/tests/auto-install.e2e.ts` using source CLI (`apps/cli/src/bin.ts` under `node --import tsx/esm`, or `resolveExampleLaunch`) and a portable fake `pnpm` executable placed first on `PATH` (POSIX `pnpm` shell wrapper and Windows `pnpm.cmd` wrapper invoking a Node fake script; test skips only if neither can be created). The fake script:
- logs each invocation (argv JSON lines) to a `FAKE_PNPM_LOG` file when set;
- for `view <spec> name version engines peerDependencies --json`, prints `{"name":...,"version":...}` with the parsed package name and version (no peer requirements);
- for `add ...`, exits 1 with stderr `fake pnpm: unavailable\n` when `FAKE_PNPM_FAIL=1`, otherwise updates `package.json` dependencies and writes `node_modules/<name>/package.json` (`dsh.bundle.patch: './cordis.patch.yml'`) plus `cordis.patch.yml` `[]\n` for each non-option spec.

Cover:
1. `dsh web --help` on a fresh base `DSH_HOME` with `DSH_AUTO_INSTALL_DISABLED: ''` and fake pnpm PATH: exits 0 with Web help; profile manifest under `${base}/instances/web/profiles/web` has both dependencies and both bundle names; marker is `installed`; stderr contains the success line; fake log has an `add` call with both specs and `--allow-build=protobufjs`.
2. Re-running `dsh web --help` against the same `DSH_HOME` with a fresh fake log invokes no fake `pnpm` command.
3. With `FAKE_PNPM_FAIL=1`, a fresh `dsh web --help` exits 0, prints Web help, warns on stderr with the manual command, leaves marker `pending`, and leaves manifest dependencies without the two packages; a second run with `FAKE_PNPM_FAIL=0` succeeds, marks `installed`, and adds both.
4. A pre-existing `web` profile (manifest created manually with base + web-app bundles, no marker) never invokes fake pnpm and keeps its manifest and no marker.
5. A fresh `headless --help` never invokes fake pnpm and creates no marker.
6. `dsh web --dump-default-config` on a fresh base with `DSH_AUTO_INSTALL_DISABLED: '1'` exits 0, writes a `pending` marker, and invokes no fake pnpm.

`dsh web --help` uses the boot path; `--dump-default-config` uses the dump path; help invocations exit after printing app help without binding a port.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run --config vitest.e2e.config.ts apps/cli/tests/auto-install.e2e.ts`

Expected: FAIL — new profiles do not install or write a marker.

- [ ] **Step 3: Implement boot/dump wiring**

In `apps/cli/src/profile-boot.ts`:
- Import `existsSync` (already imported if present), `initProfile`, `resolveProfileDir`, `PROFILE_TEMPLATES`, and the auto-install helpers.
- Update `prepareProfile`: compute `fresh` before initialization (`fromDefaultProfile !== undefined` or profile `package.json` missing), run existing initialization/load, then call `prepareNewProfileAutoInstall(profile.dir)` when `fresh`.
- Add `async function prepareProfileForRun(name, fromDefaultProfile?, instance?): Promise<Profile>`: if `fromDefaultProfile !== undefined` call `initializeProfileFromDefault(name, fromDefaultProfile, resolveDshHome())`; else if profile `package.json` is missing and `PROFILE_TEMPLATES[name]` exists call `initProfile(profileDir, template.bundles)`; mark pending for fresh Web profiles; if `readAutoInstallState(profileDir) === 'pending'` call `ensureDefaultPlugins({ profile: name, dir: profileDir, instance, installAnchor: INSTALL_ANCHOR, cwd: process.cwd(), home: resolveDshHome() })`; then return `prepareProfile(name, true, undefined, instance)`.
- Change `composeProfile` to use `resolvedProfile?.profile ?? await prepareProfileForRun(name, fromDefaultProfile, instance)`.

- [ ] **Step 4: Run integration tests to verify they pass**

Run: `pnpm exec vitest run --config vitest.e2e.config.ts apps/cli/tests/auto-install.e2e.ts`

Expected: PASS.

---

### Task 3: Disable auto-install by default in existing tests

**Files:**
- Modify: `scripts/test-proxy-environment.ts` (set `process.env.DSH_AUTO_INSTALL_DISABLED = '1'` for every Vitest lane using the shared setup; comment why)
- Modify: `packages/test-support/loader-smoke/src/index.ts` (`resolveExampleLaunch` adds `DSH_AUTO_INSTALL_DISABLED: '1'` before `options.env`, so test-supplied env can override with `''`)
- Modify: `apps/web/tests/server-restart.e2e.ts`, `apps/web/tests/remote-connection-fixture.ts`, `apps/web/tests/smoke-real.e2e.ts`, `apps/web/tests/hmr-live.e2e.ts` (add `DSH_AUTO_INSTALL_DISABLED: '1'` to each directly spawned Web CLI child environment, since `vitest.web.config.ts` has no shared setup)
- Test: existing relevant suites as smoke checks; add/adjust any wiring assertions in `scripts/test-proxy-environment.spec.ts` only if needed (the shared setup's existing contract stays valid)

- [ ] **Step 1: Add the test environment guard and spawn env values**

Implement the modifications above. In `resolveExampleLaunch`, keep the default before `options.env` so a dedicated test can pass `DSH_AUTO_INSTALL_DISABLED: ''`. Do not change web profile behavior in production code.

- [ ] **Step 2: Run the auto-install integration tests to confirm they still opt in**

Run: `pnpm exec vitest run --config vitest.e2e.config.ts apps/cli/tests/auto-install.e2e.ts`

Expected: PASS (the dedicated test passes `DSH_AUTO_INSTALL_DISABLED: ''` explicitly).

- [ ] **Step 3: Run representative existing suites to confirm they do not invoke auto-install**

Run: `pnpm exec vitest run apps/cli/tests && pnpm exec vitest run --config vitest.e2e.config.ts apps/cli/tests/built-bin.e2e.ts -t "requires a profile and rejects removed flags"`

Expected: PASS with no new warnings about automatic plugin installation.

---

### Task 4: Extend Docker seeding to all five Web profiles

**Files:**
- Modify: `Dockerfile` (seed loop/profile list; header/build comments; cleanup and version assertions for all five)
- Modify: `docker/entrypoint.sh` comments if needed (the existing copy loop already handles every directory under `DSH_PROFILE_SEED`)
- Modify: `docs/user/guide/public-deployments.md`, `docs/user/guide/public-deployments.zh.md`
- Test: inspect `scripts/docker-entrypoint.spec.ts`; add a seed-copy assertion if practical without changing existing behavior

**Interfaces:**
- Consumes: existing `DSH_SUPERPOWERS_VERSION` / `DSH_IM_GATEWAY_VERSION` build args and `DSH_PROFILE_SEED=/opt/dsh-seed/instances`.
- Produces: image seeds `/opt/dsh-seed/instances/{web,product-manager,architect,develop,tester}` each with `/profiles/<profile>` containing both plugins.

- [ ] **Step 1: Update Dockerfile seeding**

Replace the two repeated `RUN` profile install blocks with a loop over `web product-manager architect develop tester` that runs `CI=true DSH_HOME=/opt/dsh-seed dsh plugin --profile "$profile" add --registry="${NPM_REGISTRY}" --store-dir=/tmp/pnpm-store --allow-build=protobufjs "superpowers-dsh@${DSH_SUPERPOWERS_VERSION}" "@lijian-ui/dsh-im-gateway@${DSH_IM_GATEWAY_VERSION}"`, removes `/tmp/pnpm-store` and the profile's `.plugin-manager`, asserts both installed versions with `node -p` from `/opt/dsh-seed/instances/$profile/profiles/$profile/node_modules/...`, and finally `chown --recursive node:node /opt/dsh-seed`. Update header comments from two profiles to the five Web profiles.

- [ ] **Step 2: Update deployment documentation**

Update the English and Chinese `public-deployments` guide seed paragraph to list all five Web profiles (`web`, `product-manager`, `architect`, `develop`, `tester`) and state pre-seeded containers need no runtime install, while new custom profiles use launcher auto-install. Re-record the pair with `pnpm run verify-translation-pairing --write docs/user/guide/public-deployments.md`.

- [ ] **Step 3: Verify Docker entrypoint spec and shell syntax**

Run: `pnpm exec vitest run scripts/docker-entrypoint.spec.ts && sh -n docker/entrypoint.sh`

Expected: PASS and `sh -n` exits 0.

---

### Task 5: CLI documentation, generated help, and final verification

**Files:**
- Modify: `apps/cli/README.md`, `apps/cli/README.zh.md`, `apps/cli/reference/README.md`, `apps/cli/reference/README.zh.md`
- Regenerate: `docs/cli-help.md`, `docs/cli-help.zh.md` (via `pnpm run gen-cli-help`; launcher option text is unchanged unless help text changes)
- Test: `apps/cli/tests/expected/launcher-help.txt` only if help text changed

**Interfaces:**
- Consumes: implemented auto-install behavior, marker and env semantics.

- [ ] **Step 1: Document the behavior**

In CLI README and behavior reference (both languages), document that newly created Web profiles auto-install the two pinned plugins before loading, the `--allow-build=protobufjs` allowance, warning-and-continue failure with pending retry, existing profiles untouched, `.dsh-auto-install.json` marker state, `DSH_AUTO_INSTALL_DISABLED` opt-out, and `dsh plugin` initialization not triggering auto-install. Mention Docker uses pre-seeded instances for the five Web profiles. Re-record pairs with `pnpm run verify-translation-pairing --write apps/cli/README.md apps/cli/reference/README.md`.

- [ ] **Step 2: Run documentation gates**

Run: `pnpm run gen-cli-help && pnpm run verify-translation-pairing && pnpm run verify-upgrade-guides && pnpm run test:docs`

Expected: PASS.

- [ ] **Step 3: Final checks**

Run:
```sh
pnpm exec vitest run apps/cli/tests/auto-install.spec.ts
pnpm exec vitest run --config vitest.e2e.config.ts apps/cli/tests/auto-install.e2e.ts
pnpm exec vitest run apps/cli/tests
pnpm run build
pnpm run lint
pnpm run verify-export-jsdoc
```
Expected: PASS. Report only commands actually run and their results.
