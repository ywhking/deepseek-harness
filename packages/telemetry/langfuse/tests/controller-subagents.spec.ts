import type {} from '@deepseek-ai/dsh-agent-loop'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { brandString } from '@deepseek-ai/dsh-brand'
import { createToolResultMessage, createUserMessage, type ToolCallId } from '@deepseek-ai/dsh-llm'
import {
  SESSION_FORMAT_VERSION,
  type Session,
  type SessionEvent,
  type SessionHeader,
  type SessionId,
} from '@deepseek-ai/dsh-session'
import type { SubagentRunEndInfo, SubagentRunId, SubagentRunInfo } from '@deepseek-ai/dsh-subagent'
import type { ToolDispatchExecution, ToolExecutionResult, ToolExecutionToken } from '@deepseek-ai/dsh-tools'
import { describe, expect, it } from 'vitest'
import { TraceController } from '../src/controller.ts'
import { formatAssistantMessage } from '../src/format.ts'
import { FakeTracingBackend } from './fake-backend.ts'
import { makeTestSession } from './session-fixture.ts'

function sid(value: string): SessionId {
  return brandString<SessionId>(value)
}

function token(label: string): ToolExecutionToken {
  return Symbol(label) as ToolExecutionToken
}

function makeSession(
  value: string,
  meta: { parentSession?: SessionId; origin?: 'subagent' | 'side'; delegationDepth?: number } = {},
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

function result(text: string, isError = false): ToolExecutionResult {
  return isError
    ? { isError: true, content: [{ type: 'text', text }], error: { message: text } }
    : { isError: false, content: [{ type: 'text', text }], value: text }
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

function openParentStep(controller: TraceController, session: Session): void {
  emit(controller, session, session.append('turn/start', { turn: 1 }))
  emit(controller, session, session.append('step/start', { turn: 1, step: 1 }))
}

function runInfo(
  parent: Session,
  childId: SessionId,
  overrides: Partial<SubagentRunInfo> = {},
): SubagentRunInfo {
  return {
    runId: brandString<SubagentRunId>('run-1'),
    provider: 'spawn',
    parentSessionId: parent.id,
    id: childId,
    local: true,
    ...overrides,
  }
}

function catalogEvent(
  parent: Session,
  childId: SessionId,
  name: string,
): SessionEvent {
  return parent.append('subagent/catalog', {
    version: 3, childId, childCreatedAt: 2, mode: 'continuable', label: 'child', name,
  })
}

describe('TraceController subagents', () => {
  it('suppresses a fresh dispatch tool and nests child turns under the parent turn', async () => {
    const { controller, backend } = setup()
    const parent = makeSession('parent')
    const child = makeSession('child', { parentSession: sid('parent'), origin: 'subagent', delegationDepth: 1 })
    controller.onSessionCreated(parent)
    controller.onSessionCreated(child)
    openParentStep(controller, parent)
    const call = emit(controller, parent, parent.append('tool/call', {
      turn: 1, step: 1, callId: brandString<ToolCallId>('dispatch-1'), name: 'subagent', arguments: '{"prompt":"go"}',
    }))
    const exec = execOf(parent, 'dispatch-1', 'subagent', { prompt: 'go' })
    const info = runInfo(parent, child.id)
    const outcome = await controller.runTool(exec, async () => {
      controller.onSubagentStart(info)
      emit(controller, parent, catalogEvent(parent, child.id, 'worker'))
      return result('started subagent worker')
    })
    expect(outcome.isError).toBe(false)
    emit(controller, parent, parent.append('tool/result', {
      turn: 1, step: 1,
      message: createToolResultMessage({ callId: brandString<ToolCallId>('dispatch-1'), content: [{ type: 'text', text: 'started subagent worker' }], isError: false }),
    }, { surfaceOp: 'append', sourceEventSeqs: [call.seq] }))
    expect(backend.started('subagent')).toHaveLength(0)

    const parentRoot = backend.find('agent-turn', 'agent')
    emit(controller, child, child.append('turn/start', { turn: 1 }))
    emit(controller, child, child.append('step/start', { turn: 1, step: 1 }))
    emit(controller, child, child.append('user/message', createUserMessage({ content: [{ type: 'text', text: 'child task' }], source: { kind: 'user' } }), { surfaceOp: 'append' }))
    emit(controller, child, child.append('turn/end', { turn: 1, reason: { kind: 'completed' } }))
    const childRoot = backend.find('subagent-turn:worker', 'agent')
    expect(childRoot.request.isRoot).toBe(false)
    expect(childRoot.request.parentSpanContext).toEqual(parentRoot.handle.spanContext)
    expect(childRoot.request.identity).toEqual(parentRoot.request.identity)
    expect(childRoot.request.attributes?.metadata).toMatchObject({
      session_id: 'child', parent_session_id: 'parent', agent_name: 'worker', agent_path: 'worker',
      origin: 'subagent', delegation_depth: 1, subagent_run_id: 'run-1', subagent_provider: 'spawn', subagent_local: true,
    })
    expect(childRoot.endTime).toBeDefined()

    emit(controller, child, child.append('turn/start', { turn: 2 }))
    emit(controller, child, child.append('turn/end', { turn: 2, reason: { kind: 'completed' } }))
    const secondTurn = backend.started('subagent-turn:worker')[1]!
    expect(secondTurn.request.parentSpanContext).toEqual(parentRoot.handle.spanContext)
  })

  it('keeps the send_message tool observation on a cold-resume continuation', async () => {
    const { controller, backend } = setup()
    const parent = makeSession('parent')
    const child = makeSession('child', { parentSession: sid('parent'), origin: 'subagent', delegationDepth: 1 })
    controller.onSessionCreated(parent)
    controller.onSessionCreated(child)
    emit(controller, parent, catalogEvent(parent, child.id, 'worker'))
    openParentStep(controller, parent)
    const call = emit(controller, parent, parent.append('tool/call', {
      turn: 1, step: 1, callId: brandString<ToolCallId>('resume-1'), name: 'send_message', arguments: '{"message":"again"}',
    }))
    const exec = execOf(parent, 'resume-1', 'send_message', { message: 'again' })
    const info = runInfo(parent, child.id, { runId: brandString<SubagentRunId>('run-2') })
    await controller.runTool(exec, async () => {
      controller.onSubagentStart(info)
      return result('delivered')
    })
    emit(controller, parent, parent.append('tool/result', {
      turn: 1, step: 1,
      message: createToolResultMessage({ callId: brandString<ToolCallId>('resume-1'), content: [{ type: 'text', text: 'delivered' }], isError: false }),
    }, { surfaceOp: 'append', sourceEventSeqs: [call.seq] }))
    const tool = backend.find('send_message', 'tool')
    expect(tool.request.attributes?.output).toBe('delivered')

    const parentRoot = backend.find('agent-turn', 'agent')
    emit(controller, child, child.append('turn/start', { turn: 1 }))
    emit(controller, child, child.append('turn/end', { turn: 1, reason: { kind: 'completed' } }))
    expect(backend.find('subagent-turn:worker', 'agent').request.parentSpanContext)
      .toEqual(parentRoot.handle.spanContext)
  })

  it('traces external subagent activations and their terminal output', async () => {
    const { controller, backend } = setup()
    const parent = makeSession('parent')
    controller.onSessionCreated(parent)
    openParentStep(controller, parent)
    const call = emit(controller, parent, parent.append('tool/call', {
      turn: 1, step: 1, callId: brandString<ToolCallId>('ext-1'), name: 'subagent', arguments: '{"prompt":"remote"}',
    }))
    const exec = execOf(parent, 'ext-1', 'subagent', { prompt: 'remote' })
    const info = runInfo(parent, sid('external-child'), {
      runId: brandString<SubagentRunId>('run-ext'), provider: 'acp', local: false,
    })
    await controller.runTool(exec, async () => {
      controller.onSubagentStart(info)
      emit(controller, parent, catalogEvent(parent, sid('external-child'), 'remote-worker'))
      return result('started')
    })
    emit(controller, parent, parent.append('tool/result', {
      turn: 1, step: 1,
      message: createToolResultMessage({ callId: brandString<ToolCallId>('ext-1'), content: [{ type: 'text', text: 'started' }], isError: false }),
    }, { surfaceOp: 'append', sourceEventSeqs: [call.seq] }))
    expect(backend.started('subagent')).toHaveLength(0)
    const parentRoot = backend.find('agent-turn', 'agent')
    const external = backend.find('subagent-run:remote-worker', 'agent')
    expect(external.request.isRoot).toBe(false)
    expect(external.request.parentSpanContext).toEqual(parentRoot.handle.spanContext)
    expect(external.request.attributes?.input).toEqual({ prompt: 'remote' })
    expect(external.request.attributes?.metadata).toMatchObject({
      session_id: 'parent', parent_session_id: 'parent', agent_path: 'remote-worker',
      subagent_run_id: 'run-ext', subagent_provider: 'acp', subagent_local: false,
    })
    expect(external.ended).toBe(false)

    const endInfo: SubagentRunEndInfo = {
      ...info, stopReason: 'completed', lastAssistantMessage: [{ type: 'text', text: 'external answer' }],
    }
    controller.onSubagentEnd(endInfo)
    expect(external.ended).toBe(true)
    expect(external.updates.at(-1)).toMatchObject({
      level: 'DEFAULT',
      output: [formatAssistantMessage([{ type: 'text', text: 'external answer' }])],
      metadata: { subagent_stop_reason: 'completed' },
    })
  })

  it('marks external failures and uses the fallback name without a catalog entry', async () => {
    const { controller, backend } = setup()
    const parent = makeSession('parent')
    controller.onSessionCreated(parent)
    openParentStep(controller, parent)
    const info = runInfo(parent, sid('external-2'), {
      runId: brandString<SubagentRunId>('run-err'), provider: 'acp', local: false,
    })
    controller.onSubagentStart(info)
    controller.onSubagentEnd({ ...info, stopReason: 'error' })
    const observation = backend.find('subagent-run', 'agent')
    expect(observation.request.attributes?.input).toBeUndefined()
    expect(observation.updates.at(-1)).toMatchObject({
      level: 'ERROR', statusMessage: 'subagent ended: error',
    })
  })

  it('deferred child turns wait for the catalog name before materializing the agent observation', () => {
    const { controller, backend } = setup()
    const parent = makeSession('parent')
    const child = makeSession('child', { parentSession: sid('parent'), origin: 'subagent', delegationDepth: 1 })
    controller.onSessionCreated(parent)
    controller.onSessionCreated(child)
    openParentStep(controller, parent)
    controller.onSubagentStart(runInfo(parent, child.id, { runId: brandString<SubagentRunId>('run-late') }))
    const turn = child.append('turn/start', { turn: 1 })
    emit(controller, child, turn)
    expect(backend.started('subagent-turn:child')).toHaveLength(0)
    emit(controller, parent, catalogEvent(parent, child.id, 'worker'))
    const root = backend.find('subagent-turn:worker', 'agent')
    expect(root.request.startTime).toEqual(new Date(turn.time))
    expect(root.request.attributes?.metadata).toMatchObject({ agent_name: 'worker', agent_path: 'worker' })
    expect(backend.started('subagent-turn:child')).toHaveLength(0)
    emit(controller, child, child.append('turn/end', { turn: 1, reason: { kind: 'completed' } }))
    expect(root.ended).toBe(true)
  })

  it('starts an own trace when a subagent activation has no parent turn', () => {
    const { controller, backend } = setup()
    const parent = makeSession('parent')
    const child = makeSession('child', { parentSession: sid('parent'), origin: 'subagent', delegationDepth: 1 })
    controller.onSessionCreated(parent)
    controller.onSessionCreated(child)
    emit(controller, parent, catalogEvent(parent, child.id, 'solo'))
    controller.onSubagentStart(runInfo(parent, child.id, { runId: brandString<SubagentRunId>('run-solo') }))
    emit(controller, child, child.append('turn/start', { turn: 1 }))
    emit(controller, child, child.append('turn/end', { turn: 1, reason: { kind: 'completed' } }))
    const childRoot = backend.find('subagent-turn:solo', 'agent')
    expect(childRoot.request.isRoot).toBe(true)
    expect(childRoot.request.parentSpanContext).toBeUndefined()
    expect(childRoot.request.identity).toEqual({ sessionId: 'parent', traceName: 'subagent-turn:solo' })
  })

  it('runs next once and propagates results and errors when no session is attached', async () => {
    const { controller } = setup()
    let calls = 0
    const value = await controller.runTool(
      { callId: brandString<ToolCallId>('none'), name: 'x', arguments: {}, signal: new AbortController().signal, token: token('none'), rootCallId: brandString<ToolCallId>('none') },
      async () => {
        calls += 1
        return result('ok')
      },
    )
    expect(value.isError).toBe(false)
    expect(calls).toBe(1)
    const failure = new Error('tool boom')
    await expect(controller.runTool(
      { callId: brandString<ToolCallId>('none2'), name: 'x', arguments: {}, signal: new AbortController().signal, token: token('none2'), rootCallId: brandString<ToolCallId>('none2') },
      async () => {
        calls += 1
        throw failure
      },
    )).rejects.toBe(failure)
    expect(calls).toBe(2)
  })
})
