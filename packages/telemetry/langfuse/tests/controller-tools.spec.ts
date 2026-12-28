import { brandString } from '@deepseek-ai/dsh-brand'
import { createToolResultMessage, type ToolCallId } from '@deepseek-ai/dsh-llm'
import { SESSION_FORMAT_VERSION, type Session, type SessionEvent, type SessionHeader, type SessionId } from '@deepseek-ai/dsh-session'
import { describe, expect, it } from 'vitest'
import { TraceController } from '../src/controller.ts'
import { FakeTracingBackend } from './fake-backend.ts'
import { makeTestSession } from './session-fixture.ts'

function sid(value: string): SessionId {
  return brandString<SessionId>(value)
}

function makeSession(value = 'sess'): Session {
  const header: SessionHeader = { version: SESSION_FORMAT_VERSION, id: sid(value), createdAt: 1000, isSeeded: false }
  return makeTestSession(header)
}

function setup(): { controller: TraceController; backend: FakeTracingBackend; warnings: string[] } {
  const backend = new FakeTracingBackend()
  const warnings: string[] = []
  const controller = new TraceController({ backend, log: (message) => { warnings.push(message) } })
  return { controller, backend, warnings }
}

function emit(controller: TraceController, session: Session, event: SessionEvent): SessionEvent {
  controller.onSessionEvent(session, event)
  return event
}

function openStep(controller: TraceController, session: Session, turn = 1, step = 1): void {
  emit(controller, session, session.append('turn/start', { turn }))
  emit(controller, session, session.append('step/start', { turn, step }))
}

function toolCall(
  controller: TraceController,
  session: Session,
  callId: string,
  name: string,
  args: string,
  turn = 1,
  step = 1,
): SessionEvent {
  return emit(controller, session, session.append('tool/call', {
    turn, step, callId: brandString<ToolCallId>(callId), name, arguments: args,
  }))
}

function toolResult(
  controller: TraceController,
  session: Session,
  callEvent: SessionEvent,
  callId: string,
  text: string,
  options: { isError?: boolean; error?: { name: string; code: string; reason?: string }; turn?: number; step?: number } = {},
): SessionEvent {
  return emit(controller, session, session.append('tool/result', {
    turn: options.turn ?? 1,
    step: options.step ?? 1,
    message: createToolResultMessage({
      callId: brandString<ToolCallId>(callId),
      content: [{ type: 'text', text }],
      isError: options.isError ?? false,
    }),
    ...options.error === undefined ? {} : { error: options.error },
  }, { surfaceOp: 'append', sourceEventSeqs: [callEvent.seq] }))
}

describe('TraceController tools', () => {
  it('defers tool observation creation until the result and records exact timing and attributes', () => {
    const { controller, backend } = setup()
    const session = makeSession()
    controller.onSessionCreated(session)
    openStep(controller, session)
    const call = toolCall(controller, session, 'call-1', 'read', '{"path":"a.txt"}')
    expect(backend.observations).toHaveLength(1)
    const result = toolResult(controller, session, call, 'call-1', 'file body')

    const turnRoot = backend.find('agent-turn', 'agent')
    const observation = backend.find('read', 'tool')
    expect(observation.request.isRoot).toBe(false)
    expect(observation.request.parentSpanContext).toEqual(turnRoot.handle.spanContext)
    expect(observation.request.identity).toEqual(turnRoot.request.identity)
    expect(observation.request.startTime).toEqual(new Date(call.time))
    expect(observation.endTime).toEqual(new Date(result.time))
    expect(observation.request.attributes).toEqual({
      input: { path: 'a.txt' },
      output: 'file body',
      level: 'DEFAULT',
      metadata: { call_id: 'call-1', session_id: 'sess', turn: 1, step: 1 },
    })
    expect(observation.ended).toBe(true)
  })

  it('keeps raw string arguments when JSON parsing fails', () => {
    const { controller, backend } = setup()
    const session = makeSession()
    controller.onSessionCreated(session)
    openStep(controller, session)
    const call = toolCall(controller, session, 'call-raw', 'read', 'not json')
    toolResult(controller, session, call, 'call-raw', 'done')
    expect(backend.find('read', 'tool').request.attributes?.input).toBe('not json')
  })

  it('marks failed tool results as errors with error metadata', () => {
    const { controller, backend } = setup()
    const session = makeSession()
    controller.onSessionCreated(session)
    openStep(controller, session)
    const call = toolCall(controller, session, 'call-fail', 'read', '{}')
    toolResult(controller, session, call, 'call-fail', 'tool failed', {
      isError: true,
      error: { name: 'ReadFileError', code: 'ENOENT', reason: 'missing' },
    })
    const first = backend.find('read', 'tool')
    expect(first.request.attributes).toEqual({
      input: {},
      output: 'tool failed',
      level: 'ERROR',
      statusMessage: 'missing',
      metadata: {
        call_id: 'call-fail', session_id: 'sess', turn: 1, step: 1,
        error_name: 'ReadFileError', error_code: 'ENOENT', error_reason: 'missing',
      },
    })

    const secondCall = toolCall(controller, session, 'call-fail-2', 'write', '{}')
    toolResult(controller, session, secondCall, 'call-fail-2', 'write failed', {
      isError: true,
      error: { name: 'WriteError', code: 'EACCES' },
    })
    const second = backend.started('write')[0]!
    expect(second.request.attributes).toMatchObject({
      level: 'ERROR', statusMessage: 'write failed',
      metadata: { error_name: 'WriteError', error_code: 'EACCES' },
    })
  })

  it('materializes multiple pending calls independently in reverse order', () => {
    const { controller, backend } = setup()
    const session = makeSession()
    controller.onSessionCreated(session)
    openStep(controller, session)
    const first = toolCall(controller, session, 'call-a', 'read', '{"path":"a"}')
    const second = toolCall(controller, session, 'call-b', 'read', '{"path":"b"}')
    toolResult(controller, session, second, 'call-b', 'B')
    toolResult(controller, session, first, 'call-a', 'A')
    const observations = backend.started('read')
    expect(observations).toHaveLength(2)
    expect(observations.map(item => item.request.attributes?.metadata)).toEqual([
      { call_id: 'call-b', session_id: 'sess', turn: 1, step: 1 },
      { call_id: 'call-a', session_id: 'sess', turn: 1, step: 1 },
    ])
    expect(observations[0]!.request.attributes?.output).toBe('B')
    expect(observations[1]!.request.attributes?.output).toBe('A')
    const turnRoot = backend.find('agent-turn', 'agent')
    for (const observation of observations) {
      expect(observation.request.parentSpanContext).toEqual(turnRoot.handle.spanContext)
    }
  })

  it.each([
    ['turn end', 'tool result missing (turn ended)'],
    ['session dispose', 'tool result missing (session disposed)'],
    ['controller dispose', 'tool result missing (tracing disposed)'],
  ] as const)('closes missing results on %s', (mode, status) => {
    const { controller, backend } = setup()
    const session = makeSession()
    controller.onSessionCreated(session)
    openStep(controller, session)
    const call = toolCall(controller, session, 'call-open', 'read', '{"path":"x"}')
    if (mode === 'turn end') {
      emit(controller, session, session.append('turn/end', { turn: 1, reason: { kind: 'completed' } }))
    } else if (mode === 'session dispose') {
      controller.onSessionDisposed(session)
    } else {
      controller.dispose()
    }
    const observation = backend.find('read', 'tool')
    expect(observation.request.startTime).toEqual(new Date(call.time))
    expect(observation.request.attributes).toMatchObject({
      input: { path: 'x' }, level: 'ERROR', statusMessage: status,
      metadata: { call_id: 'call-open', session_id: 'sess', turn: 1, step: 1 },
    })
    expect(observation.ended).toBe(true)
  })

  it('ignores orphan tool events and does not duplicate resolution', () => {
    const { controller, backend } = setup()
    const session = makeSession()
    controller.onSessionCreated(session)
    const orphanResult = session.append('tool/result', {
      turn: 1, step: 1,
      message: createToolResultMessage({
        callId: brandString<ToolCallId>('no-call'), content: [{ type: 'text', text: 'x' }], isError: false,
      }),
    }, { surfaceOp: 'append' })
    emit(controller, session, orphanResult)
    openStep(controller, session)
    const call = toolCall(controller, session, 'call-1', 'read', '{}')
    toolResult(controller, session, call, 'call-1', 'ok')
    const strayCall = toolCall(controller, session, 'call-2', 'read', '{}', 2, 1)
    const strayResult = session.append('tool/result', {
      turn: 2, step: 1,
      message: createToolResultMessage({
        callId: brandString<ToolCallId>('call-2'), content: [{ type: 'text', text: 'x' }], isError: false,
      }),
    }, { surfaceOp: 'append', sourceEventSeqs: [strayCall.seq] })
    emit(controller, session, strayResult)
    expect(backend.started('read')).toHaveLength(1)
  })
})
