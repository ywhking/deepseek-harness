/** Instance home resolution shared with the CLI launcher. */
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveInstance } from '../src/index.ts'

afterEach(() => { vi.unstubAllEnvs() })

const base = join(tmpdir(), 'dsh-instance-base')

describe('resolveInstance', () => {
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
})
