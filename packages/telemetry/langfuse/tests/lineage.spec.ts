import { brandString } from '@deepseek-ai/dsh-brand'
import { SESSION_FORMAT_VERSION, type SessionHeader, type SessionId, type SessionOrigin } from '@deepseek-ai/dsh-session'
import { describe, expect, it } from 'vitest'
import { LineageTracker } from '../src/lineage.ts'

function id(value: string): SessionId {
  return brandString<SessionId>(value)
}

function header(
  value: string,
  meta: { parentSession?: SessionId; origin?: SessionOrigin; delegationDepth?: number; agentPreset?: string } = {},
): SessionHeader {
  return {
    version: SESSION_FORMAT_VERSION,
    id: id(value),
    createdAt: 1000,
    isSeeded: false,
    ...meta,
  }
}

describe('LineageTracker', () => {
  it('resolves ordinary root Sessions', () => {
    const lineage = new LineageTracker()
    lineage.registerSession(header('root'))
    expect(lineage.resolve(id('root'))).toEqual({
      sessionId: 'root',
      origin: undefined,
      parentSessionId: undefined,
      delegationDepth: undefined,
      agentName: 'lead',
      agentPath: undefined,
      langfuseSessionId: 'root',
      turnName: 'agent-turn',
    })
  })

  it('keeps side conversations on their own session id and agent-turn name', () => {
    const lineage = new LineageTracker()
    lineage.registerSession(header('root'))
    lineage.registerSession(header('side', { parentSession: id('root'), origin: 'side' }))
    expect(lineage.resolve(id('side'))).toMatchObject({
      origin: 'side',
      parentSessionId: 'root',
      agentName: 'lead',
      agentPath: undefined,
      langfuseSessionId: 'side',
      turnName: 'agent-turn',
    })
  })

  it('groups subagent children under the root session with distinct paths and names', () => {
    const lineage = new LineageTracker()
    lineage.registerSession(header('root'))
    lineage.registerSession(header('child', { parentSession: id('root'), origin: 'subagent', delegationDepth: 1 }))
    lineage.registerCatalogChild(id('root'), id('child'), 'reviewer')
    expect(lineage.resolve(id('child'))).toEqual({
      sessionId: 'child',
      origin: 'subagent',
      parentSessionId: 'root',
      delegationDepth: 1,
      agentName: 'reviewer',
      agentPath: 'reviewer',
      langfuseSessionId: 'root',
      turnName: 'subagent-turn:reviewer',
    })
    lineage.registerSession(header('grandchild', { parentSession: id('child'), origin: 'subagent', delegationDepth: 2 }))
    lineage.registerCatalogChild(id('child'), id('grandchild'), 'checker')
    expect(lineage.resolve(id('grandchild'))).toMatchObject({
      agentName: 'checker',
      agentPath: 'reviewer/checker',
      langfuseSessionId: 'root',
      turnName: 'subagent-turn:reviewer/checker',
    })
  })

  it('resolves catalog names registered before or after the child header', () => {
    const lineage = new LineageTracker()
    lineage.registerSession(header('root'))
    lineage.registerCatalogChild(id('root'), id('child'), 'analyzer')
    lineage.registerSession(header('child', { parentSession: id('root'), origin: 'subagent', delegationDepth: 1 }))
    expect(lineage.resolve(id('child')).agentPath).toBe('analyzer')
  })

  it('falls back to the session id for unnamed historical catalog children', () => {
    const lineage = new LineageTracker()
    lineage.registerSession(header('root'))
    lineage.registerSession(header('child', { parentSession: id('root'), origin: 'subagent', delegationDepth: 1 }))
    expect(lineage.resolve(id('child'))).toMatchObject({
      agentName: 'child',
      agentPath: 'child',
      turnName: 'subagent-turn:child',
    })
  })

  it('groups a subagent child of a side conversation under the side session', () => {
    const lineage = new LineageTracker()
    lineage.registerSession(header('root'))
    lineage.registerSession(header('side', { parentSession: id('root'), origin: 'side' }))
    lineage.registerSession(header('child', { parentSession: id('side'), origin: 'subagent', delegationDepth: 1 }))
    lineage.registerCatalogChild(id('side'), id('child'), 'worker')
    expect(lineage.resolve(id('child'))).toMatchObject({
      agentPath: 'worker',
      langfuseSessionId: 'side',
      turnName: 'subagent-turn:worker',
    })
  })

  it('covers nested child paths, missing parents, unknown sessions, and catalog parent fallback', () => {
    const lineage = new LineageTracker()
    lineage.registerSession(header('root'))
    lineage.registerCatalogChild(id('root'), id('missing-parent-child'), 'orphan')
    expect(lineage.childPath(id('missing-parent'), id('missing-parent-child'))).toBe('orphan')
    expect(lineage.childPath(id('root'), id('unknown-child'))).toBeUndefined()
    expect(() => lineage.resolve(id('unknown'))).toThrow(/unknown session/)

    lineage.registerSession(header('child', { parentSession: id('root'), origin: 'subagent', delegationDepth: 1 }))
    lineage.registerCatalogChild(id('root'), id('child'), 'reviewer')
    lineage.registerCatalogChild(id('child'), id('nested'), 'checker')
    expect(lineage.childPath(id('child'), id('nested'))).toBe('reviewer/checker')

    lineage.registerSession(header('fallback', { origin: 'subagent', delegationDepth: 1 }))
    lineage.registerCatalogChild(id('root'), id('fallback'), 'fallback-worker')
    expect(lineage.resolve(id('fallback'))).toMatchObject({
      parentSessionId: 'root',
      langfuseSessionId: 'root',
      agentPath: 'fallback-worker',
    })
  })

  it('prunes catalog entries on session removal, catalog child removal, and clear', () => {
    const lineage = new LineageTracker()
    lineage.registerSession(header('root'))
    lineage.registerSession(header('child', { parentSession: id('root'), origin: 'subagent', delegationDepth: 1 }))
    lineage.registerSession(header('grandchild', { parentSession: id('child'), origin: 'subagent', delegationDepth: 2 }))
    lineage.registerCatalogChild(id('root'), id('child'), 'reviewer')
    lineage.registerCatalogChild(id('child'), id('grandchild'), 'checker')
    expect(lineage.childPath(id('root'), id('child'))).toBe('reviewer')
    lineage.removeSession(id('child'))
    expect(lineage.childPath(id('root'), id('child'))).toBeUndefined()
    expect(lineage.childPath(id('child'), id('grandchild'))).toBe('checker')
    lineage.removeCatalogChild(id('grandchild'))
    expect(lineage.childPath(id('child'), id('grandchild'))).toBeUndefined()
    lineage.clear()
    expect(() => lineage.resolve(id('root'))).toThrow(/unknown session/)
  })

  it('computes external child paths and removes disposed session headers', () => {
    const lineage = new LineageTracker()
    lineage.registerSession(header('root'))
    lineage.registerCatalogChild(id('root'), id('external'), 'remote-worker')
    expect(lineage.childPath(id('root'), id('external'))).toBe('remote-worker')
    expect(lineage.childPath(id('root'), id('missing'))).toBeUndefined()

    lineage.registerSession(header('child', { parentSession: id('root'), origin: 'subagent', delegationDepth: 1 }))
    lineage.registerCatalogChild(id('root'), id('child'), 'worker')
    lineage.removeSession(id('root'))
    expect(lineage.resolve(id('child'))).toMatchObject({
      parentSessionId: 'root',
      langfuseSessionId: 'child',
      agentPath: 'worker',
      turnName: 'subagent-turn:worker',
    })
  })
})
