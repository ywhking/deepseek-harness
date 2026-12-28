# CLI Instance Launch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `dsh <profile> --instance <name>` so one machine can run multiple isolated DeepSeek Harness instances, each with its own Harness home and profile tree, sharing one profile definition and choosing distinct Web ports through the existing `--port` flag.

**Architecture:** The launcher parses a new `--instance <name>` option for profile boot, config dumps, and `dsh plugin`, resolves the instance home as `<baseHome>/instances/<name>` through `dsh-app-boot`, and rewrites the process environment (`DSH_HOME`, and a defaulted `DSH_AGENTS_HOME`) before any environment layer, profile resolution, plugin import, or dump runs. All home-derived state follows `DSH_HOME`; port behavior stays untouched.

**Tech Stack:** TypeScript (ESM, strict), Node.js, Commander, Cordis, Vitest, pnpm, repository doc generators.

**Spec:** [docs/superpowers/specs/2026-12-20-instance-launch-design.md](../specs/2026-12-20-instance-launch-design.md)

## Global Constraints

- The spec is authoritative. Instance home is `<baseHome>/instances/<name>`; base home is the inherited resolved `DSH_HOME` or `~/.dsh`.
- `DSH_HOME` is set to the instance home before `loadLayeredEnv`, profile resolution, plugin import, and startup diagnostics.
- `DSH_AGENTS_HOME` defaults to `<instanceHome>/agents` only when the inherited value is unset or whitespace-only; a non-blank inherited value is preserved.
- No port allocation logic is added. Web `--port` remains an app argument; omission keeps 3080 and existing `EADDRINUSE` behavior.
- `--instance` is launcher-owned only before the app argument boundary; a later `--instance` belongs to the booted app.
- Instance names use the profile-name rule (non-empty, no `/` or `\`, not `.`, `..`, or `node_modules`); repeated or empty `--instance` is a usage error.
- Existing uncommitted working-tree changes are unrelated; do not revert them and touch only files named by a task. Do not create git commits or push unless the user explicitly asks.
- New exported APIs need JSDoc with `@param`/`@returns` where applicable. New `packages/*/*/src` code must meet the per-file 100% coverage gate.
- Paired documentation updates both English and Chinese and re-records `*.i18n.yaml` with `pnpm run verify-translation-pairing --write <pair>`. `docs/superpowers/` is excluded from pairing.

## Review Focus

- `--instance` placed after an app argument or after `--port` must stay in app arguments untouched, matching the existing launcher boundary; a later flag is not a launcher error. Pinned in Task 2 parser tests.
- An explicitly set non-blank `DSH_AGENTS_HOME` must stay shared rather than being overwritten with `<instanceHome>/agents`; unset or blank must default to the instance root. Pinned in Task 3 unit tests.
- Invalid, empty, repeated, or path-shaped instance names must fail before mutating `DSH_HOME`/`DSH_AGENTS_HOME` or writing files, including values such as `../escape` and `node_modules`. Pinned in Task 1, Task 2, Task 3, and Task 4 tests.
- Running `dsh --instance beta` with an inherited `DSH_HOME` already naming an instance home must nest at `<oldHome>/instances/beta`, not unwrap to the original base. Pinned in Task 1 and Task 3 tests.
- Two simultaneous processes of the same shipped Web profile with distinct `--port` values and one base `DSH_HOME` must keep separate profiles, credentials, and serving ports without writing into the base home. Pinned in Task 5 e2e test.

---

### Task 1: Shared home-entry validation and instance resolver in app-boot

**Files:**
- Create: `packages/boot/app-boot/src/entry-name.ts`
- Create: `packages/boot/app-boot/src/instance.ts`
- Modify: `packages/boot/app-boot/src/profile.ts:194-201` (`resolveProfileDir`)
- Modify: `packages/boot/app-boot/src/index.ts:76-92` (export instance API)
- Test: `packages/boot/app-boot/tests/instance.spec.ts`
- Test: `packages/boot/app-boot/tests/profile.spec.ts:190-200` (add `node_modules` rejection)

**Interfaces:**
- Produces: `resolveInstance(name: string, baseHome?: string): ResolvedInstance` exported from `@deepseek-ai/dsh-app-boot`, where `ResolvedInstance` is `{ readonly name: string; readonly home: string; readonly agentsHome: string }` and defaults `baseHome` to `resolveDshHome()`.
- Produces: `INSTANCES_DIR = 'instances'`, `INSTANCE_AGENTS_DIR = 'agents'`.
- Internal: `assertHomeEntryName(kind: 'profile' | 'instance', name: string): void` throws `dsh: invalid ${kind} name ${JSON.stringify(name)}`.

- [ ] **Step 1: Write the failing unit tests**

In `packages/boot/app-boot/tests/instance.spec.ts`, import `{ join } from 'node:path'`, `{ tmpdir } from 'node:os'`, `{ afterEach, describe, expect, it, vi } from 'vitest'`, and `{ resolveInstance } from '../src/index.ts'`. Add:

```ts ignore-check
afterEach(() => { vi.unstubAllEnvs() })

const base = join(tmpdir(), 'dsh-instance-base')

it('places the instance home and default agents root beneath an explicit base home', () => {
  expect(resolveInstance('alpha', base)).toEqual({
    name: 'alpha',
    home: join(base, 'instances', 'alpha'),
    agentsHome: join(base, 'instances', 'alpha', 'agents'),
  })
})

it('uses the resolved DSH_HOME as the base home', () => {
  vi.stubEnv('DSH_HOME', base)
  expect(resolveInstance('beta').home).toBe(join(base, 'instances', 'beta'))
})

it('nests when the base home is itself an instance home', () => {
  expect(resolveInstance('beta', join(base, 'instances', 'alpha')).home)
    .toBe(join(base, 'instances', 'alpha', 'instances', 'beta'))
})

it.each(['', '.', '..', 'a/b', 'a\\b', 'node_modules'])('rejects invalid instance name %j', (bad) => {
  expect(() => resolveInstance(bad, base)).toThrow('invalid instance name')
})
```

Extend the existing `resolveProfileDir` rejection list in `packages/boot/app-boot/tests/profile.spec.ts` to include `'node_modules'`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run packages/boot/app-boot/tests/instance.spec.ts packages/boot/app-boot/tests/profile.spec.ts` Expected: FAIL — `resolveInstance` is not exported from `../src/index.ts` (and the new `node_modules` profile assertion fails before the shared rule is extracted).

- [ ] **Step 3: Implement the shared validator and resolver**

In `packages/boot/app-boot/src/entry-name.ts`, implement `assertHomeEntryName` with the exact condition currently in `resolveProfileDir`: empty, contains `/` or `\`, `.`, `..`, or `node_modules`; throw the exact `dsh: invalid ${kind} name ${JSON.stringify(name)}` message. Include module/export JSDoc with `@param` and `@throws`.

In `packages/boot/app-boot/src/instance.ts`, import `join, resolve` from `node:path`, `resolveDshHome` from `@deepseek-ai/dsh-home-paths`, and `assertHomeEntryName` from `./entry-name.ts`. Define and export `INSTANCES_DIR = 'instances'`, `INSTANCE_AGENTS_DIR = 'agents'`, `ResolvedInstance` with field JSDoc, and:

```ts ignore-check
export function resolveInstance(name: string, baseHome: string = resolveDshHome()): ResolvedInstance {
  assertHomeEntryName('instance', name)
  const home = join(resolve(baseHome), INSTANCES_DIR, name)
  return { name, home, agentsHome: join(home, INSTANCE_AGENTS_DIR) }
}
```

Add `@param`/`@returns`/`@throws` JSDoc. In `resolveProfileDir`, replace the inline validation with `assertHomeEntryName('profile', name)`. Export the instance constants, interface, and `resolveInstance` from `packages/boot/app-boot/src/index.ts`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm exec vitest run packages/boot/app-boot/tests/instance.spec.ts packages/boot/app-boot/tests/profile.spec.ts` Expected: PASS.

---

### Task 2: Parse `--instance` in the `dsh` launcher

**Files:**
- Modify: `apps/cli/src/args.ts`
- Test: `apps/cli/tests/args.spec.ts`

**Interfaces:**
- Produces: optional `instance?: string` on `ProfileInvocation`, `DumpConfigInvocation`, `DumpConfigSchemaInvocation`, and `PluginInvocation`; `parseDshArgs` accepts `--instance <name>` on the root command and the `plugin` subcommand.
- Consumes: nothing from Task 1.

- [ ] **Step 1: Write the failing parser tests**

Add to `apps/cli/tests/args.spec.ts`:

```ts ignore-check
it('parses --instance before the app-argument boundary', () => {
  expect(parse(['web', '--instance', 'alpha', '--port', '3081']))
    .toMatchObject({ mode: 'profile', profile: 'web', instance: 'alpha', args: ['--port', '3081'] })
  expect(parse(['--profile', 'web', '--instance', 'beta']))
    .toMatchObject({ mode: 'profile', profile: 'web', instance: 'beta', args: [] })
  // After the boundary the token belongs to the app, exactly like --profile/--patch.
  expect(parse(['web', '--port', '3081', '--instance', 'alpha']))
    .toMatchObject({ mode: 'profile', profile: 'web', args: ['--port', '3081', '--instance', 'alpha'] })
  expect(parse(['web', 'task', '--instance', 'alpha']))
    .toMatchObject({ mode: 'profile', profile: 'web', args: ['task', '--instance', 'alpha'] })
})

it('carries --instance through config dumps and plugin commands', () => {
  expect(parse(['web', '--instance', 'alpha', '--dump-config']))
    .toMatchObject({ mode: 'dump-config', profile: 'web', instance: 'alpha', defaultOnly: false })
  expect(parse(['web', '--instance', 'alpha', '--dump-default-config']))
    .toMatchObject({ mode: 'dump-config', profile: 'web', instance: 'alpha', defaultOnly: true })
  expect(parse(['web', '--instance', 'alpha', '--dump-config-schema']))
    .toMatchObject({ mode: 'dump-config-schema', profile: 'web', instance: 'alpha' })
  expect(parse(['plugin', '--profile', 'web', '--instance', 'alpha', 'add', 'pkg']))
    .toEqual({ mode: 'plugin', profile: 'web', instance: 'alpha', args: ['add', 'pkg'] })
  expect(parse(['plugin', '--instance', 'alpha', '--profile', 'web', 'version-exemptions']))
    .toEqual({ mode: 'plugin', profile: 'web', instance: 'alpha', args: ['version-exemptions'] })
})

it('rejects repeated and empty --instance values', () => {
  const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true)
  expect(exitCode(['web', '--instance', 'alpha', '--instance', 'beta'])).toBe(1)
  expect(stderr.mock.calls.map(([chunk]) => String(chunk)).join('')).toContain('select an instance only once')
  stderr.mockClear()
  expect(exitCode(['web', '--instance='])).toBe(1)
  expect(stderr.mock.calls.map(([chunk]) => String(chunk)).join('')).toContain('--instance needs a name')
  expect(exitCode(['plugin', '--profile', 'web', '--instance='])).toBe(1)
  expect(exitCode(['plugin', '--profile', 'web', '--instance', 'alpha', '--instance', 'beta', 'add', 'pkg'])).toBe(1)
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run apps/cli/tests/args.spec.ts` Expected: FAIL — `--instance` is currently passed into `args` or rejected as unknown app input, and invocations carry no `instance`.

- [ ] **Step 3: Implement the option and invocation fields**

In `apps/cli/src/args.ts`:
- Add `instance?: string | undefined` to the four invocation interfaces and `instance?: string` to `BootOptions`.
- Add `selectInstance(value: string, previous?: string): string` returning `value` and throwing `InvalidArgumentError('select an instance only once')` when `previous !== undefined`.
- Add `.option('--instance <name>', 'boot the profile in an isolated instance home under $DSH_HOME/instances/<name>', selectInstance)` to the root `program`.
- In the root action, after the profile check, reject `options.instance === ''` with `program.error('error: --instance needs a name')`, and pass `options` into `resolveBoot`.
- In `resolveBoot`, include `instance: options.instance` on the profile, dump-config, and dump-schema invocations.
- On the `plugin` subcommand, add the same `--instance <name>` option, reject empty in its action, and include `instance: options.instance` in the resolved plugin invocation.
- Add launcher help examples in `HELP_EXAMPLES`:

```text
  dsh web --instance alpha --port 3081       boot an isolated instance on its own port
  dsh plugin --profile web --instance alpha add <package>
                                            install a plugin into an instance's profile
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm exec vitest run apps/cli/tests/args.spec.ts` Expected: PASS. Existing parser expectations still pass; adjust only assertions that explicitly enumerate the new optional `instance` field if Vitest reports a difference.

---

### Task 3: Apply the instance to the launcher environment

**Files:**
- Create: `apps/cli/src/instance.ts`
- Modify: `apps/cli/src/bin.ts:26-77` (`runCli` dispatch)
- Test: `apps/cli/tests/instance.spec.ts`

**Interfaces:**
- Consumes: `resolveInstance` and `ResolvedInstance` from `@deepseek-ai/dsh-app-boot` (Task 1).
- Produces: `enterInstance(name: string, env?: NodeJS.ProcessEnv): ResolvedInstance` in `apps/cli/src/instance.ts`; mutates `env.DSH_HOME` and, when inherited `env.DSH_AGENTS_HOME` is unset/whitespace, `env.DSH_AGENTS_HOME`.

- [ ] **Step 1: Write the failing unit tests**

Create `apps/cli/tests/instance.spec.ts`:

```ts ignore-check
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { enterInstance } from '../src/instance.ts'

const base = join(tmpdir(), 'dsh-instance-base')
const sharedAgents = join(tmpdir(), 'shared-agents')

describe('enterInstance', () => {
  it('sets DSH_HOME and the default agents root from the inherited base home', () => {
    const env: NodeJS.ProcessEnv = { DSH_HOME: base }
    expect(enterInstance('alpha', env)).toEqual({
      name: 'alpha',
      home: join(base, 'instances', 'alpha'),
      agentsHome: join(base, 'instances', 'alpha', 'agents'),
    })
    expect(env.DSH_HOME).toBe(join(base, 'instances', 'alpha'))
    expect(env.DSH_AGENTS_HOME).toBe(join(base, 'instances', 'alpha', 'agents'))
  })

  it('replaces a blank DSH_AGENTS_HOME and keeps an explicit non-blank one', () => {
    const blank: NodeJS.ProcessEnv = { DSH_HOME: base, DSH_AGENTS_HOME: '   ' }
    enterInstance('alpha', blank)
    expect(blank.DSH_AGENTS_HOME).toBe(join(base, 'instances', 'alpha', 'agents'))

    const shared: NodeJS.ProcessEnv = { DSH_HOME: base, DSH_AGENTS_HOME: sharedAgents }
    enterInstance('alpha', shared)
    expect(shared.DSH_AGENTS_HOME).toBe(sharedAgents)
  })

  it('nests when the inherited DSH_HOME is already an instance home', () => {
    const env: NodeJS.ProcessEnv = { DSH_HOME: join(base, 'instances', 'alpha') }
    const nested = enterInstance('beta', env)
    expect(nested.home).toBe(join(base, 'instances', 'alpha', 'instances', 'beta'))
    expect(env.DSH_HOME).toBe(nested.home)
  })

  it('leaves env untouched when the instance name is invalid', () => {
    const env: NodeJS.ProcessEnv = { DSH_HOME: base, DSH_AGENTS_HOME: sharedAgents }
    expect(() => enterInstance('../escape', env)).toThrow('invalid instance name')
    expect(env).toEqual({ DSH_HOME: base, DSH_AGENTS_HOME: sharedAgents })
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run apps/cli/tests/instance.spec.ts` Expected: FAIL — `../src/instance.ts` does not exist.

- [ ] **Step 3: Implement `enterInstance` and wire it into `runCli`**

Create `apps/cli/src/instance.ts` with module and function JSDoc, including `@param`/`@returns`/`@throws`:

```ts ignore-check
import { resolveDshHome } from '@deepseek-ai/dsh-home-paths'
import { resolveInstance, type ResolvedInstance } from '@deepseek-ai/dsh-app-boot'

export function enterInstance(name: string, env: NodeJS.ProcessEnv = process.env): ResolvedInstance {
  const instance = resolveInstance(name, resolveDshHome(undefined, env))
  env.DSH_HOME = instance.home
  if ((env.DSH_AGENTS_HOME ?? '').trim() === '') env.DSH_AGENTS_HOME = instance.agentsHome
  return instance
}
```

In `apps/cli/src/bin.ts`, import `enterInstance`. Immediately after `parseDshArgs(...)` and before the mode switch, apply the instance when present:

```ts ignore-check
if (invocation.mode !== 'exit' && invocation.instance !== undefined) {
  try {
    enterInstance(invocation.instance)
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
    return
  }
}
```

This runs before `loadLayeredEnv`, `runProfile`, `runPlugin`, and the config dumps, so all home resolution and startup diagnostics see the instance home.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm exec vitest run apps/cli/tests/instance.spec.ts apps/cli/tests/args.spec.ts` Expected: PASS.

---

### Task 4: Built-CLI instance routing for dumps, plugin commands, and invalid names

**Files:**
- Modify: `apps/cli/tests/built-bin.e2e.ts` (add one test before the closing of `describe`)
- Test: `apps/cli/tests/built-bin.e2e.ts`

**Interfaces:**
- Consumes: CLI behavior from Tasks 2 and 3; built `apps/cli/lib/bin.js`.

- [ ] **Step 1: Add the built-bin e2e test**

In `apps/cli/tests/built-bin.e2e.ts`, add:

```ts ignore-check
it('routes dumps and plugin commands through an isolated instance home', async () => {
  const base = mkdtempSync(join(tmpdir(), 'dsh-instance-cli-'))
  try {
    const dumped = await runBuiltBin(
      ['web', '--instance', 'alpha', '--dump-default-config'],
      { DSH_HOME: base, DSH_TELEMETRY_DISABLED: '1' },
    )
    expect(dumped.code).toBe(0)
    expect(dumped.stdout).toContain('# == @deepseek-ai/dsh-web-app')
    expect(existsSync(join(base, 'instances', 'alpha', 'profiles', 'web', 'package.json'))).toBe(true)
    expect(existsSync(join(base, 'profiles'))).toBe(false)

    const plugin = await runBuiltBin(
      ['plugin', '--profile', 'custom', '--instance', 'beta', 'version-exemptions'],
      { DSH_HOME: base },
    )
    expect(plugin.code).toBe(0)
    expect(plugin.stdout).toBe('{}\n')
    expect(existsSync(join(base, 'instances', 'beta', 'profiles', 'custom', 'package.json'))).toBe(true)
    expect(existsSync(join(base, 'profiles'))).toBe(false)

    const invalid = await runBuiltBin(['web', '--instance', '../escape'], { DSH_HOME: base })
    expect(invalid.code).toBe(1)
    expect(invalid.stderr).toContain('invalid instance name')
    expect(existsSync(join(base, 'escape'))).toBe(false)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
}, SPAWN_TIMEOUT_MS * 3 + 30_000)
```

- [ ] **Step 2: Build artifacts and run the test**

Run: `pnpm run build:artifacts`, then `pnpm exec vitest run --config vitest.e2e.config.ts apps/cli/tests/built-bin.e2e.ts -t "routes dumps and plugin commands through an isolated instance home"` Expected: PASS. (`apps/cli/lib/bin.js` must be rebuilt after Tasks 2–3; if the test fails because the old bundle runs, rerun the build.)

---

### Task 5: Two simultaneous Web instances of the same profile

**Files:**
- Modify: `apps/cli/tests/web-auth.e2e.ts` (`cleanEnvironment`, `startWeb`, new test)
- Test: `apps/cli/tests/web-auth.e2e.ts`

**Interfaces:**
- Consumes: CLI instance behavior from Tasks 2 and 3; existing `freePort`, `cleanEnvironment`, `startWeb`, `stopWeb`, `describeSettings`.

- [ ] **Step 1: Extend the helpers and add the isolation test**

In `apps/cli/tests/web-auth.e2e.ts`:
- Add `import { existsSync } from 'node:fs'`.
- Change `startWeb(root: string, dshHome: string, port: number, instance?: string)` so it builds args `['web', '--instance', instance, '--no-open', '--port', String(port)]` when `instance` is supplied, otherwise the existing args; when `instance` is supplied, delete `env.DSH_AGENTS_HOME` so the launcher default is exercised (remove any inherited value).
- Add a test:

```ts ignore-check
it('isolates two instances of the same web profile on distinct ports', { timeout: 240_000 }, async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-web-instances-'))
  const baseHome = join(root, '.dsh')
  const alphaPort = await freePort()
  const betaPort = await freePort()
  let alpha: RunningWeb | undefined
  let beta: RunningWeb | undefined
  try {
    ;[alpha, beta] = await Promise.all([
      startWeb(root, baseHome, alphaPort, 'alpha'),
      startWeb(root, baseHome, betaPort, 'beta'),
    ])
    expect(new URL(alpha.launchUrl).origin).toBe(`http://127.0.0.1:${String(alphaPort)}`)
    expect(new URL(beta.launchUrl).origin).toBe(`http://127.0.0.1:${String(betaPort)}`)

    for (const [running, port] of [[alpha, alphaPort], [beta, betaPort]] as const) {
      const exchange = await fetch(running.launchUrl, { redirect: 'manual' })
      expect(exchange.status).toBe(303)
      const cookie = exchange.headers.get('set-cookie')?.split(';', 1)[0]
      expect(cookie).toBeDefined()
      const authenticated = await describeSettings(port, new URL(running.launchUrl).host, cookie!)
      expect(authenticated.status).toBe(200)
    }

    for (const name of ['alpha', 'beta']) {
      const home = join(baseHome, 'instances', name)
      expect(existsSync(join(home, 'profiles', 'web', 'package.json'))).toBe(true)
      expect(existsSync(join(home, '.credentials.yaml'))).toBe(true)
    }
    expect(existsSync(join(baseHome, 'profiles'))).toBe(false)
    expect(existsSync(join(baseHome, '.credentials.yaml'))).toBe(false)
  } catch (error) {
    const evidence = [alpha?.output(), beta?.output()].filter(value => value !== undefined).join('\n')
    throw new Error(`${error instanceof Error ? error.message : String(error)}\n${redact(evidence)}`, { cause: error })
  } finally {
    if (beta !== undefined) await stopWeb(beta)
    if (alpha !== undefined) await stopWeb(alpha)
    await rm(root, { recursive: true, force: true })
  }
})
```

- [ ] **Step 2: Run the Web e2e test**

Run: `pnpm exec vitest run --config vitest.e2e.config.ts apps/cli/tests/web-auth.e2e.ts` Expected: PASS — both listeners exchange launch tokens, serve the authenticated index, and write only inside their own `instances/<name>` homes.

---

### Task 6: Documentation, generated CLI help, and expected help snapshot

**Files:**
- Modify: `apps/cli/README.md`, `apps/cli/README.zh.md`, `apps/cli/README.i18n.yaml`
- Modify: `apps/cli/reference/README.md`, `apps/cli/reference/README.zh.md`, `apps/cli/reference/README.i18n.yaml`
- Modify: `packages/boot/app-boot/README.md`, `packages/boot/app-boot/README.zh.md`, `packages/boot/app-boot/README.i18n.yaml`
- Modify: `packages/util/home-paths/README.md`, `packages/util/home-paths/README.zh.md`, `packages/util/home-paths/README.i18n.yaml`
- Modify: `docs/user/guide/index.md`, `docs/user/guide/index.zh.md`, `docs/user/guide/index.i18n.yaml`
- Regenerate: `docs/cli-help.md`, `docs/cli-help.zh.md`, `docs/cli-help.i18n.yaml`
- Update: `apps/cli/tests/expected/launcher-help.txt`
- Modify: `docs/superpowers/specs/2026-12-20-instance-launch-design.md` (`Status: Approved`)

**Interfaces:**
- Consumes: actual `--instance` behavior from Tasks 2–3 for accurate help and docs.

- [ ] **Step 1: Update the authored documentation pairs**

Keep each pair's structure, heading depths, list counts, tables, and fenced blocks identical across English and Chinese; record terminology with `docs/i18n/terminology.md` before editing.
- `apps/cli/README.md` (+ `.zh.md`): add an entry-mode row or short paragraph for `dsh <name> --instance <name>`; state instance home `$DSH_HOME/instances/<name>`, per-instance profile tree, `--port` remains an app flag, and `dsh plugin --instance ...` manages the instance's profile.
- `apps/cli/reference/README.md` (+ `.zh.md`): document the full contract — launcher flag boundary (a later `--instance` belongs to the app), repeated/empty/invalid name errors, base-home resolution, `DSH_HOME` rewrite before env/profile/dump, defaulted vs explicit `DSH_AGENTS_HOME`, nesting when inherited `DSH_HOME` is itself an instance home, isolation boundary (home-derived defaults; explicit absolute paths honored), dump/plugin support, no port allocation, 3080 fallback and `EADDRINUSE`.
- `packages/boot/app-boot/README.md` (+ `.zh.md`): describe the instance home layout and the exported `resolveInstance`/`INSTANCES_DIR`/`INSTANCE_AGENTS_DIR` contract, noting the shared profile-name validation rule. Update the source map if it lists source files.
- `packages/util/home-paths/README.md` (+ `.zh.md`): note that an instance is a complete Harness home at `<baseHome>/instances/<name>` reached by setting `DSH_HOME`; resolution rules themselves are unchanged.
- `docs/user/guide/index.md` (+ `.zh.md`): add a short "Run multiple instances" section showing `dsh web --instance alpha --port 3081` and `dsh web --instance beta --port 3082`, explaining separate homes/profiles/credentials and that ports must differ.
- Mark the design spec `Status: Approved`.

- [ ] **Step 2: Re-record translation pairs and regenerate CLI help**

Run:
```sh
pnpm run verify-translation-pairing --write apps/cli/README.md apps/cli/reference/README.md packages/boot/app-boot/README.md packages/util/home-paths/README.md docs/user/guide/index.md
pnpm run gen-cli-help
```
Expected: the five pairs verify and their `.i18n.yaml` records update; `gen-cli-help` rewrites `docs/cli-help.md`, `docs/cli-help.zh.md`, and its record, including the new `--instance` options and examples.

- [ ] **Step 3: Refresh the launcher help snapshot**

After confirming `build:artifacts` output includes Tasks 2–3, run:
```sh
pnpm exec vitest run --config vitest.e2e.config.ts apps/cli/tests/built-bin.e2e.ts -t "requires a profile and rejects removed flags" -u
```
Expected: `apps/cli/tests/expected/launcher-help.txt` updates with the new option and examples; inspect the diff to confirm only the intended help text changed.

- [ ] **Step 4: Run documentation checks**

Run:
```sh
pnpm run verify-translation-pairing
pnpm run verify-cli-help
pnpm run test:docs
```
Expected: PASS. Fix any stale pairing, link, wrap, or help-freshness failure before proceeding.

---

### Task 7: Final verification

**Files:**
- No file changes expected beyond fixes to tasks above.

- [ ] **Step 1: Run focused unit tests**

Run:
```sh
pnpm exec vitest run packages/boot/app-boot/tests/instance.spec.ts packages/boot/app-boot/tests/profile.spec.ts apps/cli/tests/args.spec.ts apps/cli/tests/instance.spec.ts
```
Expected: PASS.

- [ ] **Step 2: Build artifacts and typecheck/lint**

Run:
```sh
pnpm run build
pnpm run lint
```
Expected: PASS (build runs `build:artifacts` and `build:check`; build also refreshes the CLI lib used by e2e tests).

- [ ] **Step 3: Run the targeted CLI e2e tests against the fresh build**

Run:
```sh
pnpm exec vitest run --config vitest.e2e.config.ts apps/cli/tests/built-bin.e2e.ts -t "routes dumps and plugin commands through an isolated instance home"
pnpm exec vitest run --config vitest.e2e.config.ts apps/cli/tests/web-auth.e2e.ts
```
Expected: PASS. Report only commands actually run and their results.
