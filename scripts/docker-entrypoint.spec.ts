/** Docker entrypoint profile selection and Web-surface argument injection. */

import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ENTRYPOINT = fileURLToPath(new URL('../docker/entrypoint.sh', import.meta.url))
const HOST_ADDRESS = '192.0.2.10'

interface RunOptions {
  env?: Record<string, string>
  profiles?: Record<string, string[]>
  seed?: Record<string, string>
}

function runEntrypoint(args: string[], options: RunOptions = {}) {
  const root = mkdtempSync(join(tmpdir(), 'dsh-entrypoint-'))
  try {
    const home = join(root, 'home')
    const workspace = join(root, 'workspace')
    const seed = join(root, 'seed')
    const bin = join(root, 'bin')
    for (const path of [home, workspace, seed, bin]) mkdirSync(path, { recursive: true })
    const scripts = {
      dsh: '#!/bin/sh\nfor argument in "$@"; do printf "%s\\n" "$argument"; done\n',
      hostname: `#!/bin/sh\nprintf "${HOST_ADDRESS}\\n"\n`,
    }
    for (const [name, content] of Object.entries(scripts)) {
      const path = join(bin, name)
      writeFileSync(path, content)
      chmodSync(path, 0o755)
    }
    for (const [name, bundles] of Object.entries(options.profiles ?? {})) {
      const profileDir = join(home, 'instances', name, 'profiles', name)
      mkdirSync(profileDir, { recursive: true })
      writeFileSync(join(profileDir, 'package.json'), JSON.stringify({ dsh: { profile: { bundles } } }))
    }
    for (const [name, content] of Object.entries(options.seed ?? {})) {
      const path = join(seed, name, 'profiles', name, 'seed-marker.txt')
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, content)
    }
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      PATH: `${bin}:${process.env.PATH ?? ''}`,
      DSH_HOME: home,
      DSH_WORKSPACE: workspace,
      DSH_PROFILE_SEED: seed,
    }
    Reflect.deleteProperty(env, 'DSH_PORT')
    Object.assign(env, options.env ?? {})
    const result = spawnSync('sh', [ENTRYPOINT, ...args], { env, encoding: 'utf8' })
    const seeded: Record<string, string | undefined> = {}
    for (const name of Object.keys(options.seed ?? {})) {
      const target = join(home, 'instances', name, 'profiles', name, 'seed-marker.txt')
      seeded[name] = existsSync(target) ? readFileSync(target, 'utf8') : undefined
    }
    return {
      status: result.status,
      stderr: result.stderr,
      args: result.stdout.split('\n').filter(line => line !== ''),
      seeded,
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

describe('docker entrypoint', () => {
  it('defaults to the web profile with container host and no-open flags', () => {
    const result = runEntrypoint([])
    expect(result.status).toBe(0)
    expect(result.args).toEqual(['web', '--host', HOST_ADDRESS, '--no-open'])
  })

  it.each([
    [['product-manager'], ['product-manager', '--host', HOST_ADDRESS, '--no-open']],
    [['--profile', 'product-manager'], ['--profile', 'product-manager', '--host', HOST_ADDRESS, '--no-open']],
    [['--profile=product-manager'], ['--profile=product-manager', '--host', HOST_ADDRESS, '--no-open']],
    [['--profile', 'product-manager', '--port', '8080'], ['--profile', 'product-manager', '--port', '8080', '--host', HOST_ADDRESS, '--no-open']],
    [['--profile=product-manager', '--host', '127.0.0.1', '--no-open'], ['--profile=product-manager', '--host', '127.0.0.1', '--no-open']],
  ])('applies Web defaults to product-manager arguments %j', (args, expected) => {
    const result = runEntrypoint(args)
    expect(result.status).toBe(0)
    expect(result.args).toEqual(expected)
  })

  it.each([
    [['architect'], ['architect', '--host', HOST_ADDRESS, '--no-open']],
    [['--profile', 'architect'], ['--profile', 'architect', '--host', HOST_ADDRESS, '--no-open']],
    [['--profile=architect'], ['--profile=architect', '--host', HOST_ADDRESS, '--no-open']],
  ])('applies Web defaults to architect arguments %j', (args, expected) => {
    const result = runEntrypoint(args)
    expect(result.status).toBe(0)
    expect(result.args).toEqual(expected)
  })

  it.each([
    [['develop'], ['develop', '--host', HOST_ADDRESS, '--no-open']],
    [['--profile', 'develop'], ['--profile', 'develop', '--host', HOST_ADDRESS, '--no-open']],
    [['--profile=develop'], ['--profile=develop', '--host', HOST_ADDRESS, '--no-open']],
  ])('applies Web defaults to develop arguments %j', (args, expected) => {
    const result = runEntrypoint(args)
    expect(result.status).toBe(0)
    expect(result.args).toEqual(expected)
  })

  it.each([
    [['tester'], ['tester', '--host', HOST_ADDRESS, '--no-open']],
    [['--profile', 'tester'], ['--profile', 'tester', '--host', HOST_ADDRESS, '--no-open']],
    [['--profile=tester'], ['--profile=tester', '--host', HOST_ADDRESS, '--no-open']],
  ])('applies Web defaults to tester arguments %j', (args, expected) => {
    const result = runEntrypoint(args)
    expect(result.status).toBe(0)
    expect(result.args).toEqual(expected)
  })

  it('adds DSH_PORT when the Web profile has no explicit port', () => {
    const result = runEntrypoint(['product-manager'], { env: { DSH_PORT: '9090' } })
    expect(result.status).toBe(0)
    expect(result.args).toEqual(['product-manager', '--host', HOST_ADDRESS, '--no-open', '--port', '9090'])
  })

  it('rejects an invalid DSH_PORT before launching dsh', () => {
    const result = runEntrypoint(['product-manager'], { env: { DSH_PORT: 'not-a-port' } })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('DSH_PORT must be a decimal port number')
    expect(result.args).toEqual([])
  })

  it('leaves dump modes and non-Web profiles untouched', () => {
    expect(runEntrypoint(['--profile', 'product-manager', '--dump-default-config']).args)
      .toEqual(['--profile', 'product-manager', '--dump-default-config'])
    expect(runEntrypoint(['headless', 'run the tests']).args).toEqual(['headless', 'run the tests'])
    expect(runEntrypoint(['--profile', 'headless', 'run the tests']).args)
      .toEqual(['--profile', 'headless', 'run the tests'])
    expect(runEntrypoint(['plugin', '--profile', 'web', 'add', 'pkg']).args)
      .toEqual(['plugin', '--profile', 'web', 'add', 'pkg'])
  })

  it('detects custom profiles from their bundle list and default template', () => {
    const webProfile = runEntrypoint(['team-web'], {
      profiles: { 'team-web': ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'] },
    })
    expect(webProfile.status).toBe(0)
    expect(webProfile.args).toEqual(['team-web', '--host', HOST_ADDRESS, '--no-open'])

    const cliProfile = runEntrypoint(['team-cli', '--list'], {
      profiles: { 'team-cli': ['@deepseek-ai/dsh-base'] },
    })
    expect(cliProfile.status).toBe(0)
    expect(cliProfile.args).toEqual(['team-cli', '--list'])

    const templateProfile = runEntrypoint(['rescue', '--from-default-profile', 'web'])
    expect(templateProfile.status).toBe(0)
    expect(templateProfile.args)
      .toEqual(['rescue', '--from-default-profile', 'web', '--host', HOST_ADDRESS, '--no-open'])

    const architectProfile = runEntrypoint(['team-arch'], {
      profiles: { 'team-arch': ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-architect'] },
    })
    expect(architectProfile.status).toBe(0)
    expect(architectProfile.args).toEqual(['team-arch', '--host', HOST_ADDRESS, '--no-open'])

    const architectTemplate = runEntrypoint(['rescue-arch', '--from-default-profile', 'architect'])
    expect(architectTemplate.status).toBe(0)
    expect(architectTemplate.args)
      .toEqual(['rescue-arch', '--from-default-profile', 'architect', '--host', HOST_ADDRESS, '--no-open'])

    const developProfile = runEntrypoint(['team-dev'], {
      profiles: { 'team-dev': ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-develop'] },
    })
    expect(developProfile.status).toBe(0)
    expect(developProfile.args).toEqual(['team-dev', '--host', HOST_ADDRESS, '--no-open'])

    const developTemplate = runEntrypoint(['rescue-dev', '--from-default-profile', 'develop'])
    expect(developTemplate.status).toBe(0)
    expect(developTemplate.args)
      .toEqual(['rescue-dev', '--from-default-profile', 'develop', '--host', HOST_ADDRESS, '--no-open'])

    const testerProfile = runEntrypoint(['team-test'], {
      profiles: { 'team-test': ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-tester'] },
    })
    expect(testerProfile.status).toBe(0)
    expect(testerProfile.args).toEqual(['team-test', '--host', HOST_ADDRESS, '--no-open'])

    const testerTemplate = runEntrypoint(['rescue-test', '--from-default-profile', 'tester'])
    expect(testerTemplate.status).toBe(0)
    expect(testerTemplate.args)
      .toEqual(['rescue-test', '--from-default-profile', 'tester', '--host', HOST_ADDRESS, '--no-open'])
  })

  it('copies every seeded Web profile instance into an empty home', () => {
    const names = ['web', 'product-manager', 'architect', 'develop', 'tester']
    const seed = Object.fromEntries(names.map(name => [name, `seed-${name}`]))
    const result = runEntrypoint([], { seed })
    expect(result.status).toBe(0)
    expect(result.seeded).toEqual(seed)
  })

  it('leaves existing instance homes in place when a seed exists', () => {
    const result = runEntrypoint([], {
      profiles: { web: ['@deepseek-ai/dsh-base'] },
      seed: { web: 'from-seed' },
    })
    expect(result.status).toBe(0)
    expect(result.seeded.web).toBeUndefined()
  })
})
