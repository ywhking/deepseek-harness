/** deploy/start.sh profile selection and compose environment propagation. */

import { spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const START_SCRIPT = fileURLToPath(new URL('../deploy/start.sh', import.meta.url))

interface RunOptions {
  envFileProfile?: string
  args?: string[]
  env?: Record<string, string>
}

function runStart(options: RunOptions = {}) {
  const root = mkdtempSync(join(tmpdir(), 'dsh-deploy-start-'))
  try {
    const bin = join(root, 'bin')
    const callsPath = join(root, 'calls.log')
    const script = join(root, 'start.sh')
    copyFileSync(START_SCRIPT, script)
    writeFileSync(join(root, '.env'), [
      'DSH_IMAGE=dsh:local',
      ...options.envFileProfile === undefined ? [] : [`DSH_PROFILE=${options.envFileProfile}`],
      'DSH_PROXY_PORT=8080',
      'DSH_TRUSTED_HOST=localhost',
      'DSH_PUBLIC_URL=http://localhost:8080/',
      '',
    ].join('\n'))
    mkdirSync(bin)
    writeFileSync(join(bin, 'docker'), [
      '#!/usr/bin/env bash',
      'printf "%s\\n" "$*" >> "$DOCKER_CALLS"',
      'printf "DSH_PROFILE=%s\\n" "${DSH_PROFILE-}" >> "$DOCKER_CALLS"',
      'case "$1 $2" in',
      '  "compose version"|"compose up") exit 0 ;;',
      '  "compose logs") printf "dsh is at http://example.test/?token=abc123\\n"; exit 0 ;;',
      '  "compose ps") printf "container\\n"; exit 0 ;;',
      'esac',
      'exit 0',
      '',
    ].join('\n'))
    chmodSync(join(bin, 'docker'), 0o755)
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      PATH: `${bin}:${process.env.PATH ?? ''}`,
      DOCKER_CALLS: callsPath,
    }
    Reflect.deleteProperty(env, 'DSH_PROFILE')
    Object.assign(env, options.env ?? {})
    const result = spawnSync('bash', [script, ...options.args ?? []], { env, encoding: 'utf8' })
    const calls = readFileSync(callsPath, 'utf8').split('\n').filter(line => line !== '')
    return { status: result.status, stdout: result.stdout, stderr: result.stderr, calls }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

function startedProfile(calls: string[]): string | undefined {
  const index = calls.indexOf('compose up --detach')
  return index === -1 ? undefined : calls[index + 1]?.replace(/^DSH_PROFILE=/, '')
}

describe('deploy start.sh', () => {
  it('defaults to web and reads DSH_PROFILE from .env when no argument is given', () => {
    expect(startedProfile(runStart().calls)).toBe('web')
    expect(startedProfile(runStart({ envFileProfile: 'product-manager' }).calls)).toBe('product-manager')
  })

  it.each([
    [['product-manager'], 'product-manager'],
    [['--profile', 'product-manager'], 'product-manager'],
    [['--profile=product-manager'], 'product-manager'],
  ])('passes the selected profile to compose for %j', (args, expected) => {
    const result = runStart({ envFileProfile: 'web', args })
    expect(result.status).toBe(0)
    expect(startedProfile(result.calls)).toBe(expected)
    expect(result.stdout).toContain(`profile: ${expected}`)
  })

  it('rejects unknown options, extra arguments, and unsafe profile names before compose up', () => {
    for (const args of [['--profile'], ['other', 'extra'], ['../escape'], ['node_modules'], ['--bogus']]) {
      const result = runStart({ args })
      expect(result.status).toBe(1)
      expect(result.calls).not.toContain('compose up --detach')
    }
  })
})
