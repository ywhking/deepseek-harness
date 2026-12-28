import type {} from '@deepseek-ai/dsh-agent-loop'
import { brandString } from '@deepseek-ai/dsh-brand'
import { createAssistantMessage, createUserMessage, type ContentBlock, type UserMessage } from '@deepseek-ai/dsh-llm'
import {
  SESSION_FORMAT_VERSION,
  type Session,
  type SessionEvent,
  type SessionHeader,
  type SessionId,
  type SessionOrigin,
  type TurnEndReason,
} from '@deepseek-ai/dsh-session'
import { describe, expect, it, vi } from 'vitest'
import { TraceController } from '../src/controller.ts'
import { formatAssistantMessage, formatUserMessage } from '../src/format.ts'
import { FakeTracingBackend } from './fake-backend.ts'
import { makeTestSession } from './session-fixture.ts'

function sid(value: string): SessionId {
  return brandString<SessionId>(value)
}

function makeSession(
  value: string,
  meta: { cwd?: string; agentPreset?: string; parentSession?: SessionId; origin?: SessionOrigin; delegationDepth?: number } = {},
): Session {
  const header: SessionHeader = {
    version: SESSION_FORMAT_VERSION,
    id: sid(value),
    createdAt: 1000,
    isSeeded: false,
    ...meta,
  }
  return makeTestSession(header)
}

function setup(userId?: string): { controller: TraceController; backend: FakeTracingBackend; warnings: string[] } {
  const backend = new FakeTracingBackend()
  const warnings: string[] = []
  const controller = new TraceController({
    backend,
    ...userId === undefined ? {} : { userId },
    log: (message) => { warnings.push(message) },
  })
  return { controller, backend, warnings }
}

function emit(controller: TraceController, session: Session, event: SessionEvent): SessionEvent {
  controller.onSessionEvent(session, event)
  return event
}

function turnStart(controller: TraceController, session: Session, turn: number): SessionEvent {
  return emit(controller, session, session.append('turn/start', { turn }))
}

function stepStart(controller: TraceController, session: Session, turn: number, step: number): SessionEvent {
  return emit(controller, session, session.append('step/start', { turn, step }))
}

function stepEnd(controller: TraceController, session: Session, turn: number, step: number): SessionEvent {
  return emit(controller, session, session.append('step/end', { turn, step }))
}

function userMessage(controller: TraceController, session: Session, message: UserMessage): SessionEvent {
  return emit(controller, session, session.append('user/message', message, { surfaceOp: 'append' }))
}

function assistantMessage(
  controller: TraceController,
  session: Session,
  content: ContentBlock[],
  turn: number,
  step: number,
): SessionEvent {
  return emit(controller, session, session.append('assistant/message', {
    turn,
    step,
    message: createAssistantMessage({ content, source: { provider: 'mock', model: 'mock' } }),
    stream: [],
  }, { surfaceOp: 'append' }))
}

function turnEnd(controller: TraceController, session: Session, turn: number, reason: TurnEndReason): SessionEvent {
  return emit(controller, session, session.append('turn/end', { turn, reason }))
}

describe('TraceController turns', () => {
  it('creates one agent turn root with filtered input, output, status, and metadata', () => {
    const { controller, backend } = setup('user-1')
    const session = makeSession('root', { cwd: '/work', agentPreset: 'standard' })
    controller.onSessionCreated(session)
    const start = turnStart(controller, session, 1)
    stepStart(controller, session, 1, 1)
    userMessage(controller, session, createUserMessage({ content: [{ type: 'text', text: 'do it' }], source: { kind: 'user' } }))
    userMessage(controller, session, createUserMessage({ content: [{ type: 'text', text: 'ctx' }], source: { kind: 'runtime-context' } }))
    assistantMessage(controller, session, [{ type: 'text', text: 'done' }], 1, 1)
    stepEnd(controller, session, 1, 1)
    const end = turnEnd(controller, session, 1, { kind: 'completed' })

    expect(backend.observations).toHaveLength(1)
    const root = backend.find('agent-turn', 'agent')
    expect(root.request.isRoot).toBe(true)
    expect(root.request.parentSpanContext).toBeUndefined()
    expect(root.request.identity).toEqual({ sessionId: 'root', userId: 'user-1', traceName: 'agent-turn' })
    expect(root.request.startTime).toEqual(new Date(start.time))
    expect(root.request.attributes?.metadata).toEqual({
      turn: 1,
      session_id: 'root',
      agent_name: 'lead',
      agent_preset: 'standard',
      cwd: '/work',
    })
    const inputUpdate = root.updates.find(update => 'input' in update)
    expect(inputUpdate?.input).toEqual([
      formatUserMessage(createUserMessage({ content: [{ type: 'text', text: 'do it' }], source: { kind: 'user' } })),
    ])
    const outputUpdate = root.updates.find(update => 'output' in update)
    expect(outputUpdate?.output).toEqual([
      formatAssistantMessage([{ type: 'text', text: 'done' }]),
    ])
    expect(root.updates.at(-1)).toMatchObject({ level: 'DEFAULT', metadata: { turn_end_reason: 'completed' } })
    expect(root.ended).toBe(true)
    expect(root.endTime).toEqual(new Date(end.time))
  })

  it('maps error and aborted turn endings to level and status', () => {
    const { controller, backend } = setup()
    const session = makeSession('status')
    controller.onSessionCreated(session)
    turnStart(controller, session, 1)
    turnEnd(controller, session, 1, { kind: 'error', error: { message: 'boom', code: 'SERVER' } })
    turnStart(controller, session, 2)
    turnEnd(controller, session, 2, { kind: 'aborted', reason: { kind: 'user' } })
    const roots = backend.started('agent-turn')
    expect(roots).toHaveLength(2)
    expect(roots[0]!.updates.at(-1)).toMatchObject({
      level: 'ERROR', statusMessage: 'boom (SERVER)', metadata: { turn_end_reason: 'error', error_code: 'SERVER' },
    })
    expect(roots[1]!.updates.at(-1)).toMatchObject({
      level: 'WARNING', statusMessage: 'aborted by user', metadata: { turn_end_reason: 'aborted' },
    })
  })

  it('names subagent turns distinctly and keeps side conversations on their own session', () => {
    const { controller, backend } = setup()
    const root = makeSession('root')
    const child = makeSession('child', { parentSession: sid('root'), origin: 'subagent', delegationDepth: 1 })
    const side = makeSession('side', { parentSession: sid('root'), origin: 'side' })
    controller.onSessionCreated(root)
    controller.onSessionCreated(child)
    controller.onSessionCreated(side)
    emit(controller, root, root.append('subagent/catalog', {
      version: 3, childId: sid('child'), childCreatedAt: 1, mode: 'continuable', label: 'review', name: 'reviewer',
    }))
    turnStart(controller, child, 1)
    turnEnd(controller, child, 1, { kind: 'completed' })
    turnStart(controller, side, 1)
    turnEnd(controller, side, 1, { kind: 'completed' })

    const childRoot = backend.find('subagent-turn:reviewer', 'agent')
    expect(childRoot.request.identity).toEqual({ sessionId: 'root', traceName: 'subagent-turn:reviewer' })
    expect(childRoot.request.attributes?.metadata).toEqual({
      turn: 1,
      session_id: 'child',
      agent_name: 'reviewer',
      parent_session_id: 'root',
      origin: 'subagent',
      delegation_depth: 1,
      agent_path: 'reviewer',
    })
    const sideRoot = backend.find('agent-turn', 'agent')
    expect(sideRoot.request.identity).toEqual({ sessionId: 'side', traceName: 'agent-turn' })
    expect(sideRoot.request.attributes?.metadata).toEqual({
      turn: 1,
      session_id: 'side',
      agent_name: 'lead',
      parent_session_id: 'root',
      origin: 'side',
    })
  })

  it('closes open observations on session and controller disposal and ignores later events', () => {
    const { controller, backend } = setup()
    const session = makeSession('dispose')
    const other = makeSession('other')
    controller.onSessionCreated(session)
    controller.onSessionCreated(other)
    turnStart(controller, session, 1)
    controller.onSessionDisposed(session)
    const root = backend.find('agent-turn', 'agent')
    expect(root.ended).toBe(true)
    expect(root.updates.at(-1)).toMatchObject({ level: 'WARNING', statusMessage: 'session disposed' })
    emit(controller, session, session.append('turn/start', { turn: 2 }))
    expect(backend.observations).toHaveLength(1)

    turnStart(controller, other, 1)
    controller.dispose()
    const otherRoot = backend.started('agent-turn')[1]!
    expect(otherRoot.ended).toBe(true)
    expect(otherRoot.updates.at(-1)).toMatchObject({ level: 'WARNING', statusMessage: 'tracing disposed' })
    emit(controller, other, other.append('turn/start', { turn: 2 }))
    expect(backend.observations).toHaveLength(2)
  })

  it('contains tracing failures without throwing from event handlers', () => {
    const backend = new FakeTracingBackend()
    const warnings: string[] = []
    const controller = new TraceController({ backend, log: (message) => { warnings.push(message) } })
    const session = makeSession('contained')
    controller.onSessionCreated(session)
    backend.throwOnStart = true
    expect(() => turnStart(controller, session, 1)).not.toThrow()
    expect(warnings.some(message => message.includes('fake start failure'))).toBe(true)

    backend.throwOnStart = false
    turnStart(controller, session, 2)
    stepStart(controller, session, 2, 1)
    backend.throwOnUpdate = true
    expect(() => userMessage(controller, session, createUserMessage({ content: [{ type: 'text', text: 'x' }], source: { kind: 'user' } }))).not.toThrow()
    backend.throwOnUpdate = false
    backend.throwOnEnd = true
    expect(() => turnEnd(controller, session, 2, { kind: 'completed' })).not.toThrow()
    expect(warnings.length).toBeGreaterThanOrEqual(3)
    vi.restoreAllMocks()
  })
})
