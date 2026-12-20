/** Automatic default-plugin provisioning markers and failure handling. */
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  AUTO_INSTALL_DISABLED_ENV,
  AUTO_INSTALL_MARKER_FILENAME,
  AUTO_INSTALL_PLUGINS,
  ensureDefaultPlugins,
  isWebProfileDir,
  markAutoInstallInstalled,
  markAutoInstallPending,
  prepareNewProfileAutoInstall,
  readAutoInstallState,
} from '../src/auto-install.ts'

const roots: string[] = []

afterEach(() => {
  vi.restoreAllMocks()
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

function profile(bundles: string[]): string {
  const root = mkdtempSync(join(tmpdir(), 'dsh-auto-install-'))
  roots.push(root)
  writeFileSync(join(root, 'package.json'), JSON.stringify({
    name: 'dsh-profile-test',
    private: true,
    dependencies: {},
    dsh: { profile: { bundles } },
  }))
  return root
}

function markerPath(dir: string): string {
  return join(dir, AUTO_INSTALL_MARKER_FILENAME)
}

function options(dir: string, overrides: Record<string, unknown> = {}) {
  return {
    profile: 'web',
    dir,
    installAnchor: '/install/package.json',
    cwd: '/cwd',
    home: dir,
    ...overrides,
  }
}

describe('auto-install markers', () => {
  it('classifies Web profiles by the dsh-web-app bundle', () => {
    expect(isWebProfileDir(profile(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app']))).toBe(true)
    expect(isWebProfileDir(profile(['@deepseek-ai/dsh-base']))).toBe(false)
  })

  it('reads missing, malformed, pending, and installed markers', () => {
    const dir = profile(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'])
    expect(readAutoInstallState(dir)).toBeUndefined()
    writeFileSync(markerPath(dir), 'not-json')
    expect(readAutoInstallState(dir)).toBe('pending')
    markAutoInstallPending(dir)
    expect(readAutoInstallState(dir)).toBe('pending')
    expect(JSON.parse(readFileSync(markerPath(dir), 'utf8'))).toMatchObject({
      status: 'pending', plugins: [...AUTO_INSTALL_PLUGINS],
    })
    markAutoInstallInstalled(dir)
    expect(readAutoInstallState(dir)).toBe('installed')
    expect(JSON.parse(readFileSync(markerPath(dir), 'utf8'))).toMatchObject({
      status: 'installed', plugins: [...AUTO_INSTALL_PLUGINS],
    })
  })

  it('prepares pending markers only for new Web profiles without replacing existing state', () => {
    const web = profile(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'])
    prepareNewProfileAutoInstall(web)
    expect(readAutoInstallState(web)).toBe('pending')

    markAutoInstallInstalled(web)
    prepareNewProfileAutoInstall(web)
    expect(readAutoInstallState(web)).toBe('installed')

    const cli = profile(['@deepseek-ai/dsh-base'])
    prepareNewProfileAutoInstall(cli)
    expect(existsSync(markerPath(cli))).toBe(false)
  })

  it('never overwrites an existing marker entry while preparing a new profile', (context) => {
    const dir = profile(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'])
    const target = join(dir, 'outside.txt')
    try {
      symlinkSync(target, markerPath(dir))
    } catch (error) {
      void error
      context.skip()
      return
    }
    prepareNewProfileAutoInstall(dir)
    expect(existsSync(target)).toBe(false)
  })
})

describe('ensureDefaultPlugins', () => {
  const result = { exitCode: 0, output: '', truncated: false, logPath: '/tmp/log' }

  it('installs the pinned plugins, marks installed, and reports success', async () => {
    const dir = profile(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'])
    markAutoInstallPending(dir)
    const runPluginCommand = vi.fn().mockResolvedValue(result)
    const stderr = vi.fn()
    await ensureDefaultPlugins(options(dir, {
      instance: 'alpha',
      runPluginCommand,
      env: {},
      stderr,
    }))
    expect(runPluginCommand).toHaveBeenCalledWith(
      { profile: 'web', dir, installAnchor: '/install/package.json', cwd: '/cwd', home: dir },
      ['add', '--allow-build=protobufjs', 'superpowers-dsh@0.5.0', '@lijian-ui/dsh-im-gateway@0.3.5'],
      { execution: 'service', outputBytes: 16384, lockWaitMs: 120_000, lookupTimeoutMs: 120_000 },
    )
    expect(readAutoInstallState(dir)).toBe('installed')
    expect(stderr).toHaveBeenCalledWith(
      'dsh: installed default plugins for profile "web": superpowers-dsh@0.5.0, @lijian-ui/dsh-im-gateway@0.3.5\n',
    )
  })

  it('warns and keeps pending after a failed result or thrown error', async () => {
    const dir = profile(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'])
    markAutoInstallPending(dir)
    const stderr = vi.fn()
    const failed = vi.fn().mockResolvedValue({ exitCode: 1, output: 'network down\n', truncated: false, logPath: '/tmp/log' })
    await ensureDefaultPlugins(options(dir, { instance: 'alpha', runPluginCommand: failed, env: {}, stderr }))
    expect(readAutoInstallState(dir)).toBe('pending')
    const warning = stderr.mock.calls.map(([text]) => String(text)).join('')
    expect(warning).toContain('automatic plugin installation')
    expect(warning).toContain('--instance alpha')
    expect(warning).toContain('network down')
    expect(warning).toContain('/tmp/log')

    stderr.mockClear()
    const thrown = vi.fn().mockRejectedValue(new Error('boom'))
    await expect(ensureDefaultPlugins(options(dir, { runPluginCommand: thrown, env: {}, stderr }))).resolves.toBeUndefined()
    expect(readAutoInstallState(dir)).toBe('pending')
    expect(stderr.mock.calls.map(([text]) => String(text)).join('')).toContain('boom')
  })

  it('skips installation when disabled and leaves the marker pending', async () => {
    const dir = profile(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'])
    markAutoInstallPending(dir)
    const runPluginCommand = vi.fn().mockResolvedValue(result)
    const stderr = vi.fn()
    await ensureDefaultPlugins(options(dir, { runPluginCommand, env: { [AUTO_INSTALL_DISABLED_ENV]: '1' }, stderr }))
    expect(runPluginCommand).not.toHaveBeenCalled()
    expect(stderr).not.toHaveBeenCalled()
    expect(readAutoInstallState(dir)).toBe('pending')
  })

  it('does nothing when the marker is not pending', async () => {
    const dir = profile(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'])
    const runPluginCommand = vi.fn().mockResolvedValue(result)
    await ensureDefaultPlugins(options(dir, { runPluginCommand, env: {} }))
    expect(runPluginCommand).not.toHaveBeenCalled()
  })

  it.each(['pending', 'malformed'])('does not install for a non-Web profile with a %s marker', async (state) => {
    const dir = profile(['@deepseek-ai/dsh-base'])
    if (state === 'pending') markAutoInstallPending(dir)
    else writeFileSync(markerPath(dir), 'not-json', { mode: 0o600 })
    const runPluginCommand = vi.fn().mockResolvedValue(result)
    const stderr = vi.fn()
    await ensureDefaultPlugins(options(dir, { profile: 'headless', runPluginCommand, env: {}, stderr }))
    expect(runPluginCommand).not.toHaveBeenCalled()
    expect(stderr).not.toHaveBeenCalled()
    expect(readAutoInstallState(dir)).toBe('pending')
  })

  it('runs one installation for concurrent pending launches', async () => {
    const dir = profile(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'])
    markAutoInstallPending(dir)
    const started = Promise.withResolvers<undefined>()
    const release = Promise.withResolvers<undefined>()
    const runPluginCommand = vi.fn(async () => {
      started.resolve(undefined)
      await release.promise
      return result
    })
    const first = ensureDefaultPlugins(options(dir, { runPluginCommand, env: {}, stderr: vi.fn() }))
    await started.promise
    const second = ensureDefaultPlugins(options(dir, { runPluginCommand, env: {}, stderr: vi.fn() }))
    await new Promise(resolve => setTimeout(resolve, 20))
    release.resolve(undefined)
    await Promise.all([first, second])
    expect(runPluginCommand).toHaveBeenCalledTimes(1)
    expect(readAutoInstallState(dir)).toBe('installed')
  })
})
