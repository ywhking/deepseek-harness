/** New Web profiles install the default Superpowers and IM gateway plugins on first launch. */

import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { execa } from 'execa'
import { describe, expect, it } from 'vitest'

const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url))
const DSH_SOURCE_BIN = join(REPO_ROOT, 'apps/cli/src/bin.ts')
const TSX_LOADER = pathToFileURL(createRequire(join(REPO_ROOT, 'package.json')).resolve('tsx')).href
const TIMEOUT_MS = 120_000

const REQUIRED_PLUGINS = ['superpowers-dsh@0.5.0', '@lijian-ui/dsh-im-gateway@0.3.5'] as const
const REQUIRED_PACKAGES = ['superpowers-dsh', '@lijian-ui/dsh-im-gateway'] as const
const MANUAL_COMMAND = 'dsh plugin --profile web add --allow-build=protobufjs superpowers-dsh@0.5.0 @lijian-ui/dsh-im-gateway@0.3.5'

const FAKE_PNPM_SCRIPT = `
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
if (process.env.FAKE_PNPM_LOG) {
  appendFileSync(process.env.FAKE_PNPM_LOG, JSON.stringify(args) + '\\n')
}
function parseSpec(spec) {
  const at = spec.lastIndexOf('@')
  if (at > 0) return { name: spec.slice(0, at), version: spec.slice(at + 1) }
  return { name: spec, version: '0.0.0' }
}
const commandIndex = args.findIndex(argument => !argument.startsWith('-'))
const command = commandIndex >= 0 ? args[commandIndex] : undefined
if (command === 'view') {
  const parsed = parseSpec(args[commandIndex + 1])
  process.stdout.write(JSON.stringify({ name: parsed.name, version: parsed.version }) + '\\n')
  process.exit(0)
}
if (command === 'add') {
  if (process.env.FAKE_PNPM_FAIL === '1') {
    process.stderr.write('fake pnpm: unavailable\\n')
    process.exit(1)
  }
  process.stdout.write('fake pnpm: installing\\n')
  const cwd = process.cwd()
  const manifestPath = join(cwd, 'package.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  manifest.dependencies = { ...manifest.dependencies }
  for (const raw of args.slice(commandIndex + 1)) {
    if (raw.startsWith('-')) continue
    const { name, version } = parseSpec(raw)
    manifest.dependencies[name] = version
    const packageDir = join(cwd, 'node_modules', ...name.split('/'))
    mkdirSync(packageDir, { recursive: true })
    writeFileSync(join(packageDir, 'package.json'), JSON.stringify({
      name, version, dsh: { bundle: { patch: './cordis.patch.yml' } },
    }, undefined, 2) + '\\n')
    writeFileSync(join(packageDir, 'cordis.patch.yml'), '[]\\n')
  }
  writeFileSync(manifestPath, JSON.stringify(manifest, undefined, 2) + '\\n')
  process.exit(0)
}
process.stderr.write('fake pnpm: unsupported arguments ' + JSON.stringify(args) + '\\n')
process.exit(1)
`

interface Fixture {
  readonly root: string
  readonly home: string
  readonly fakeBin: string | undefined
}

function shellQuote(value: string): string {
  return `'${value.replaceAll("'", "'\"'\"'")}'`
}

function createFixture(): Fixture {
  const root = mkdtempSync(join(tmpdir(), 'dsh-auto-install-e2e-'))
  const home = join(root, 'home')
  const binDir = join(root, 'fake-bin')
  let fakeBin: string | undefined
  try {
    mkdirSync(binDir, { recursive: true })
    const scriptPath = join(binDir, 'fake-pnpm.mjs')
    writeFileSync(scriptPath, FAKE_PNPM_SCRIPT)
    let created = false
    try {
      const posix = join(binDir, 'pnpm')
      writeFileSync(posix, `#!/bin/sh\nexec ${shellQuote(process.execPath)} ${shellQuote(scriptPath)} "$@"\n`, { mode: 0o755 })
      chmodSync(posix, 0o755)
      created = true
    } catch (error) {
      void error
    }
    try {
      writeFileSync(join(binDir, 'pnpm.cmd'), `@echo off\r\n"${process.execPath}" "${scriptPath}" %*\r\n`)
      created = true
    } catch (error) {
      void error
    }
    if (created) fakeBin = binDir
  } catch (error) {
    void error
  }
  return { root, home, fakeBin }
}

function cleanEnvironment(fixture: Fixture, logPath: string, extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
    !/(?:KEY|SECRET|TOKEN|PASSWORD)/iu.test(name)))
  const pathKey = Object.keys(env).find(name => name.toUpperCase() === 'PATH') ?? 'PATH'
  env[pathKey] = `${fixture.fakeBin}${delimiter}${env[pathKey] ?? ''}`
  env.DSH_HOME = fixture.home
  env.DSH_AGENTS_HOME = join(fixture.root, 'agents')
  env.DSH_TELEMETRY_DISABLED = '1'
  env.DSH_AUTO_INSTALL_DISABLED = ''
  env.NODE_NO_WARNINGS = '1'
  env.SSH_CONNECTION = ''
  env.SSH_TTY = ''
  env.TSX_TSCONFIG_PATH = join(REPO_ROOT, 'tsconfig.json')
  env.FAKE_PNPM_LOG = logPath
  env.FAKE_PNPM_FAIL = '0'
  return { ...env, ...extra }
}

async function runDsh(fixture: Fixture, args: readonly string[], logPath: string, extra: NodeJS.ProcessEnv = {}) {
  return execa(process.execPath, ['--import', TSX_LOADER, DSH_SOURCE_BIN, ...args], {
    cwd: fixture.root,
    env: cleanEnvironment(fixture, logPath, extra),
    input: '',
    timeout: TIMEOUT_MS,
    killSignal: 'SIGKILL',
    reject: false,
  })
}

function profileDir(home: string, profile: string): string {
  return join(home, 'instances', profile, 'profiles', profile)
}

function markerPath(home: string, profile: string): string {
  return join(profileDir(home, profile), '.dsh-auto-install.json')
}

function readMarkerStatus(path: string): string | undefined {
  if (!existsSync(path)) return undefined
  return (JSON.parse(readFileSync(path, 'utf8')) as { status?: string }).status
}

interface ProfileManifest {
  dependencies?: Record<string, string>
  dsh?: { profile?: { bundles?: string[] } }
}

function readManifest(path: string): ProfileManifest {
  return JSON.parse(readFileSync(path, 'utf8')) as ProfileManifest
}

function readLog(path: string): string[][] {
  if (!existsSync(path)) return []
  return readFileSync(path, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line) as string[])
}

function failure(result: { exitCode?: number | undefined; stdout: string; stderr: string }): string {
  return `exit ${String(result.exitCode)}\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`
}

describe('Web profile default plugin auto-install', () => {
  it('installs both plugins on the first launch of a fresh Web profile', async (context) => {
    const fixture = createFixture()
    try {
      if (fixture.fakeBin === undefined) { context.skip(); return }
      const log = join(fixture.root, 'pnpm.log')
      const result = await runDsh(fixture, ['web', '--help'], log, { DSH_AUTO_INSTALL_DISABLED: '' })
      expect(result.exitCode, failure(result)).toBe(0)
      expect(result.stdout).toContain('Usage: dsh --profile web')
      expect(result.stdout).not.toContain('fake pnpm:')
      const manifest = readManifest(join(profileDir(fixture.home, 'web'), 'package.json'))
      for (const name of REQUIRED_PACKAGES) expect(manifest.dependencies?.[name], failure(result)).toBeDefined()
      expect(manifest.dsh?.profile?.bundles).toEqual(expect.arrayContaining([...REQUIRED_PACKAGES]))
      expect(readMarkerStatus(markerPath(fixture.home, 'web'))).toBe('installed')
      expect(result.stderr).toContain(
        'dsh: installed default plugins for profile "web": superpowers-dsh@0.5.0, @lijian-ui/dsh-im-gateway@0.3.5',
      )
      const add = readLog(log).find(argv => argv.includes('add'))
      expect(add).toEqual(expect.arrayContaining(['add', '--allow-build=protobufjs', ...REQUIRED_PLUGINS]))
    } finally {
      rmSync(fixture.root, { recursive: true, force: true })
    }
  }, TIMEOUT_MS + 10_000)

  it('does not invoke pnpm again on later launches of the same profile', async (context) => {
    const fixture = createFixture()
    try {
      if (fixture.fakeBin === undefined) { context.skip(); return }
      const first = await runDsh(fixture, ['web', '--help'], join(fixture.root, 'first.log'))
      expect(first.exitCode, failure(first)).toBe(0)
      expect(readMarkerStatus(markerPath(fixture.home, 'web'))).toBe('installed')
      const secondLog = join(fixture.root, 'second.log')
      const second = await runDsh(fixture, ['web', '--help'], secondLog)
      expect(second.exitCode, failure(second)).toBe(0)
      expect(existsSync(secondLog)).toBe(false)
    } finally {
      rmSync(fixture.root, { recursive: true, force: true })
    }
  }, TIMEOUT_MS * 2 + 10_000)

  it('warns and retries on the next launch when installation fails', async (context) => {
    const fixture = createFixture()
    try {
      if (fixture.fakeBin === undefined) { context.skip(); return }
      const first = await runDsh(fixture, ['web', '--help'], join(fixture.root, 'first.log'), { FAKE_PNPM_FAIL: '1' })
      expect(first.exitCode, failure(first)).toBe(0)
      expect(first.stdout).toContain('Usage: dsh --profile web')
      expect(first.stderr).toContain('automatic plugin installation')
      expect(first.stderr).toContain(MANUAL_COMMAND)
      expect(first.stderr).toContain('pnpm.log')
      expect(first.stderr).toMatch(/automatic plugin installation failed[^\n]*fake pnpm: unavailable/)
      expect(readMarkerStatus(markerPath(fixture.home, 'web'))).toBe('pending')
      const failedManifest = readManifest(join(profileDir(fixture.home, 'web'), 'package.json'))
      for (const name of REQUIRED_PACKAGES) expect(failedManifest.dependencies?.[name]).toBeUndefined()

      const second = await runDsh(fixture, ['web', '--help'], join(fixture.root, 'second.log'), { FAKE_PNPM_FAIL: '0' })
      expect(second.exitCode, failure(second)).toBe(0)
      expect(readMarkerStatus(markerPath(fixture.home, 'web'))).toBe('installed')
      const recovered = readManifest(join(profileDir(fixture.home, 'web'), 'package.json'))
      for (const name of REQUIRED_PACKAGES) expect(recovered.dependencies?.[name]).toBeDefined()
    } finally {
      rmSync(fixture.root, { recursive: true, force: true })
    }
  }, TIMEOUT_MS * 2 + 10_000)

  it('leaves a pre-existing Web profile and its manifest untouched', async (context) => {
    const fixture = createFixture()
    try {
      if (fixture.fakeBin === undefined) { context.skip(); return }
      const dir = profileDir(fixture.home, 'web')
      mkdirSync(dir, { recursive: true })
      const manifestPath = join(dir, 'package.json')
      const manifestText = JSON.stringify({
        name: 'dsh-profile-web',
        private: true,
        dependencies: {},
        dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'] } },
      }, undefined, 2) + '\n'
      writeFileSync(manifestPath, manifestText)
      writeFileSync(join(dir, 'cordis.patch.yml'), '[]\n')
      const log = join(fixture.root, 'pnpm.log')
      const result = await runDsh(fixture, ['web', '--help'], log)
      expect(result.exitCode, failure(result)).toBe(0)
      expect(readLog(log)).toEqual([])
      expect(readFileSync(manifestPath, 'utf8')).toBe(manifestText)
      expect(existsSync(markerPath(fixture.home, 'web'))).toBe(false)
    } finally {
      rmSync(fixture.root, { recursive: true, force: true })
    }
  }, TIMEOUT_MS + 10_000)

  it('does not install plugins or write a marker for a fresh headless profile', async (context) => {
    const fixture = createFixture()
    try {
      if (fixture.fakeBin === undefined) { context.skip(); return }
      const log = join(fixture.root, 'pnpm.log')
      const result = await runDsh(fixture, ['headless', '--help'], log)
      expect(result.exitCode, failure(result)).toBe(0)
      expect(result.stdout).toContain('Usage: dsh --profile headless')
      expect(readLog(log)).toEqual([])
      expect(existsSync(markerPath(fixture.home, 'headless'))).toBe(false)
    } finally {
      rmSync(fixture.root, { recursive: true, force: true })
    }
  }, TIMEOUT_MS + 10_000)

  it('writes a pending marker on a fresh dump without installing, then installs on the next boot', async (context) => {
    const fixture = createFixture()
    try {
      if (fixture.fakeBin === undefined) { context.skip(); return }
      const log = join(fixture.root, 'pnpm.log')
      const dump = await runDsh(fixture, ['web', '--dump-default-config'], log, { DSH_AUTO_INSTALL_DISABLED: '' })
      expect(dump.exitCode, failure(dump)).toBe(0)
      expect(readMarkerStatus(markerPath(fixture.home, 'web'))).toBe('pending')
      expect(readLog(log)).toEqual([])

      const boot = await runDsh(fixture, ['web', '--help'], log, { DSH_AUTO_INSTALL_DISABLED: '' })
      expect(boot.exitCode, failure(boot)).toBe(0)
      expect(readMarkerStatus(markerPath(fixture.home, 'web'))).toBe('installed')
      const manifest = readManifest(join(profileDir(fixture.home, 'web'), 'package.json'))
      for (const name of REQUIRED_PACKAGES) expect(manifest.dependencies?.[name]).toBeDefined()
    } finally {
      rmSync(fixture.root, { recursive: true, force: true })
    }
  }, TIMEOUT_MS * 2 + 10_000)
})
