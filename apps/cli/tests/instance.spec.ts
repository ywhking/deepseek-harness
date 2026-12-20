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
