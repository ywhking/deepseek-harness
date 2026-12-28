import type { Agent } from '@deepseek-ai/dsh-agent'
import { brandString } from '@deepseek-ai/dsh-brand'
import { createToolResultMessage, type ToolCallId } from '@deepseek-ai/dsh-llm'
import { SESSION_FORMAT_VERSION, type Session, type SessionEvent, type SessionHeader, type SessionId } from '@deepseek-ai/dsh-session'
import type { ToolDispatchExecution, ToolExecutionResult, ToolExecutionToken } from '@deepseek-ai/dsh-tools'
import { describe, expect, it } from 'vitest'
import { TraceController } from '../src/controller.ts'
import { FakeTracingBackend } from './fake-backend.ts'
import { makeTestSession } from './session-fixture.ts'

function sid(value: string): SessionId {
  return brandString<SessionId>(value)
}

function token(label: string): ToolExecutionToken {
  return Symbol(label) as ToolExecutionToken
}

function makeSession(value = 'sess'): Session {
  const header: SessionHeader = { version: SESSION_FORMAT_VERSION, id: sid(value), createdAt: 1000, isSeeded: false }
  return makeTestSession(header)
}

function agentFor(session: Session): Agent {
  return { session } as Agent
}

function execOf(
  session: Session,
  callId: string,
  name: string,
  args: unknown,
  options: { rootCallId?: string; token?: ToolExecutionToken; parent?: ToolExecutionToken } = {},
): ToolDispatchExecution {
  return {
    callId: brandString<ToolCallId>(callId),
    rootCallId: brandString<ToolCallId>(options.rootCallId ?? callId),
    token: options.token ?? token(`token-${callId}`),
    name,
    arguments: args,
    agent: agentFor(session),
    signal: new AbortController().signal,
    ...options.parent === undefined ? {} : { parent: { token: options.parent, host: undefined } },
  }
}

function success(text: string): ToolExecutionResult {
  return { isError: false, content: [{ type: 'text', text }], value: text }
}

function failure(text: string): ToolExecutionResult {
  return {
    isError: true,
    content: [{ type: 'text', text }],
    error: { message: text, info: { name: 'InnerError', code: 'E_FAIL', reason: 'inner failed' } },
  }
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

function openStep(controller: TraceController, session: Session): void {
  emit(controller, session, session.append('turn/start', { turn: 1 }))
  emit(controller, session, session.append('step/start', { turn: 1, step: 1 }))
}

function rootCall(controller: TraceController, session: Session, turn = 1): { call: SessionEvent; resultEvent: () => SessionEvent } {
  const call = emit(controller, session, session.append('tool/call', {
    turn, step: 1, callId: brandString<ToolCallId>('root-call'), name: 'run_code', arguments: '{"code":"x"}',
  }))
  return {
    call,
    resultEvent: () => emit(controller, session, session.append('tool/result', {
      turn, step: 1,
      message: createToolResultMessage({
        callId: brandString<ToolCallId>('root-call'), content: [{ type: 'text', text: 'root done' }], isError: false,
      }),
    }, { surfaceOp: 'append', sourceEventSeqs: [call.seq] })),
  }
}

describe('TraceController program-internal tools', () => {
  it('materializes a completed inner call under the model-direct tool observation without duplicating it', async () => {
    const { controller, backend } = setup()
    const session = makeSession()
    controller.onSessionCreated(session)
    openStep(controller, session)
    const root = rootCall(controller, session)
    const t0 = token('root-exec')
    const t1 = token('inner-exec')
    const rootExec = execOf(session, 'root-call', 'run_code', { code: 'x' }, { token: t0 })
    const innerExec = execOf(session, 'inner-1', 'read', { path: 'x' }, { rootCallId: 'root-call', token: t1, parent: t0 })
    await controller.runTool(rootExec, async () => {
      const innerResult = await controller.runTool(innerExec, async () => success('inner body'))
      controller.onToolResult(innerExec, innerResult)
      return success('root done')
    })
    expect(backend.started('run_code')).toHaveLength(0)
    expect(backend.started('read')).toHaveLength(0)
    root.resultEvent()

    const runCode = backend.find('run_code', 'tool')
    const read = backend.find('read', 'tool')
    expect(backend.started('run_code')).toHaveLength(1)
    const turnRoot = backend.find('agent-turn', 'agent')
    expect(runCode.request.parentSpanContext).toEqual(turnRoot.handle.spanContext)
    expect(read.request.isRoot).toBe(false)
    expect(read.request.parentSpanContext).toEqual(runCode.handle.spanContext)
    expect(read.request.attributes?.input).toEqual({ path: 'x' })
    expect(read.request.attributes?.output).toBe('inner body')
    expect(read.request.attributes?.level).toBe('DEFAULT')
    expect(read.request.attributes?.metadata).toEqual({
      call_id: 'inner-1', session_id: 'sess', turn: 1, step: 1,
    })
    expect(read.request.startTime).toBeInstanceOf(Date)
    expect(read.endTime).toBeInstanceOf(Date)
    expect(read.request.startTime!.getTime()).toBeLessThanOrEqual(read.endTime!.getTime())
    expect(read.ended).toBe(true)
  })

  it('nests deeper inner calls under their immediate inner parent', async () => {
    const { controller, backend } = setup()
    const session = makeSession()
    controller.onSessionCreated(session)
    openStep(controller, session)
    const root = rootCall(controller, session)
    const t0 = token('root-exec')
    const t1 = token('read-exec')
    const t2 = token('bash-exec')
    const rootExec = execOf(session, 'root-call', 'run_code', { code: 'x' }, { token: t0 })
    const readExec = execOf(session, 'inner-read', 'read', { path: 'x' }, { rootCallId: 'root-call', token: t1, parent: t0 })
    const bashExec = execOf(session, 'inner-bash', 'bash', { command: 'ls' }, { rootCallId: 'root-call', token: t2, parent: t1 })
    await controller.runTool(rootExec, async () => {
      const readResult = await controller.runTool(readExec, async () => {
        const bashResult = await controller.runTool(bashExec, async () => success('files'))
        controller.onToolResult(bashExec, bashResult)
        return success('listing')
      })
      controller.onToolResult(readExec, readResult)
      return success('root done')
    })
    root.resultEvent()
    const runCode = backend.find('run_code', 'tool')
    const read = backend.find('read', 'tool')
    const bash = backend.find('bash', 'tool')
    expect(read.request.parentSpanContext).toEqual(runCode.handle.spanContext)
    expect(bash.request.parentSpanContext).toEqual(read.handle.spanContext)
  })

  it('records failed inner calls from the final tools/result outcome', async () => {
    const { controller, backend } = setup()
    const session = makeSession()
    controller.onSessionCreated(session)
    openStep(controller, session)
    const root = rootCall(controller, session)
    const t0 = token('root-exec')
    const t1 = token('bash-exec')
    const rootExec = execOf(session, 'root-call', 'run_code', {}, { token: t0 })
    const bashExec = execOf(session, 'inner-bash', 'bash', { command: 'false' }, { rootCallId: 'root-call', token: t1, parent: t0 })
    await controller.runTool(rootExec, async () => {
      await controller.runTool(bashExec, async () => success('temporary'))
      controller.onToolResult(bashExec, failure('inner failed'))
      return success('root done')
    })
    root.resultEvent()
    const bash = backend.find('bash', 'tool')
    expect(bash.request.attributes).toMatchObject({
      input: { command: 'false' }, output: 'inner failed', level: 'ERROR', statusMessage: 'inner failed',
      metadata: { call_id: 'inner-bash', error_name: 'InnerError', error_code: 'E_FAIL', error_reason: 'inner failed' },
    })
  })

  it('materializes completed inner calls when the root closes without a result', async () => {
    const { controller, backend } = setup()
    const session = makeSession()
    controller.onSessionCreated(session)
    openStep(controller, session)
    rootCall(controller, session)
    const t0 = token('root-exec')
    const t1 = token('inner-exec')
    const rootExec = execOf(session, 'root-call', 'run_code', {}, { token: t0 })
    const innerExec = execOf(session, 'inner-1', 'read', {}, { rootCallId: 'root-call', token: t1, parent: t0 })
    await controller.runTool(rootExec, async () => {
      const innerResult = await controller.runTool(innerExec, async () => success('inner body'))
      controller.onToolResult(innerExec, innerResult)
      return success('root done')
    })
    emit(controller, session, session.append('turn/end', { turn: 1, reason: { kind: 'completed' } }))
    const runCode = backend.find('run_code', 'tool')
    const read = backend.find('read', 'tool')
    expect(runCode.request.attributes).toMatchObject({ level: 'ERROR', statusMessage: 'tool result missing (turn ended)' })
    expect(read.request.parentSpanContext).toEqual(runCode.handle.spanContext)
    expect(read.ended).toBe(true)
  })

  it('ignores unknown results, propagates inner rejections, and contains backend failures', async () => {
    const { controller, backend, warnings } = setup()
    const session = makeSession()
    controller.onSessionCreated(session)
    openStep(controller, session)
    const root = rootCall(controller, session)
    const unknown = execOf(session, 'unknown', 'read', {}, { token: token('unknown-exec'), parent: token('outer') })
    controller.onToolResult(unknown, success('ignored'))

    const rootExec = execOf(session, 'root-call', 'run_code', {}, { token: token('root-exec') })
    const failingInner = execOf(session, 'inner-fail', 'read', {}, { rootCallId: 'root-call', token: token('fail-exec'), parent: token('root-exec') })
    await controller.runTool(rootExec, async () => {
      await expect(controller.runTool(failingInner, async () => { throw new Error('inner boom') })).rejects.toThrow('inner boom')
      return success('root done')
    })
    backend.throwOnStart = true
    expect(() => root.resultEvent()).not.toThrow()
    expect(warnings.some(message => message.includes('fake start failure'))).toBe(true)
    expect(backend.started('read')).toHaveLength(0)
  })
})
