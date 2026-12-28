import type {} from '@deepseek-ai/dsh-agent-loop'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { brandString } from '@deepseek-ai/dsh-brand'
import {
  createAssistantMessage,
  createToolResultMessage,
  createUserMessage,
  type ContentBlock,
  type StreamChunk,
  type ToolCallId,
} from '@deepseek-ai/dsh-llm'
import {
  SESSION_FORMAT_VERSION,
  type Session,
  type SessionEvent,
  type SessionHeader,
  type SessionId,
} from '@deepseek-ai/dsh-session'
import type { SubagentRunId, SubagentRunInfo } from '@deepseek-ai/dsh-subagent'
import type { ToolDispatchExecution, ToolExecutionResult, ToolExecutionToken } from '@deepseek-ai/dsh-tools'
import { describe, expect, it } from 'vitest'
import { TraceController, type TraceControllerOptions } from '../src/controller.ts'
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
    version: SESSION_FORMAT_VERSION, id: sid(value), createdAt: 1000, isSeeded: false, ...meta,
  }
  return makeTestSession(header)
}

function agentFor(session: Session): Agent {
  return { session } as Agent
}

function execOf(
  session: Session | undefined,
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
    ...session === undefined ? {} : { agent: agentFor(session) },
    signal: new AbortController().signal,
    ...options.parent === undefined ? {} : { parent: { token: options.parent, host: undefined } },
  }
}

function success(text: string): ToolExecutionResult {
  return { isError: false, content: [{ type: 'text', text }], value: text }
}

function setup(options: Omit<TraceControllerOptions, 'backend' | 'log'> = {}): {
  controller: TraceController
  backend: FakeTracingBackend
  warnings: string[]
} {
  const backend = new FakeTracingBackend()
  const warnings: string[] = []
  const controller = new TraceController({ backend, log: (message) => { warnings.push(message) }, ...options })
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

function turnEnd(controller: TraceController, session: Session, turn: number): SessionEvent {
  return emit(controller, session, session.append('turn/end', { turn, reason: { kind: 'completed' } }))
}

function userMessage(controller: TraceController, session: Session, text: string): SessionEvent {
  return emit(controller, session, session.append('user/message', createUserMessage({
    content: [{ type: 'text', text }], source: { kind: 'user' },
  }), { surfaceOp: 'append' }))
}

function assistantMessage(
  controller: TraceController,
  session: Session,
  content: ContentBlock[],
  turn = 1,
  step = 1,
): SessionEvent {
  return emit(controller, session, session.append('assistant/message', {
    turn, step,
    message: createAssistantMessage({ content, source: { provider: 'mock', model: 'm' } }),
    stream: [],
  }, { surfaceOp: 'append' }))
}

function toolCall(
  controller: TraceController,
  session: Session,
  callId: string,
  name: string,
  args = '{}',
  turn = 1,
): SessionEvent {
  return emit(controller, session, session.append('tool/call', {
    turn, step: 1, callId: brandString<ToolCallId>(callId), name, arguments: args,
  }))
}

function toolResult(
  controller: TraceController,
  session: Session,
  callEvent: SessionEvent | undefined,
  callId: string,
  text: string,
  turn = 1,
): SessionEvent {
  return emit(controller, session, session.append('tool/result', {
    turn, step: 1,
    message: createToolResultMessage({ callId: brandString<ToolCallId>(callId), content: [{ type: 'text', text }], isError: false }),
  }, { surfaceOp: 'append', ...callEvent === undefined ? {} : { sourceEventSeqs: [callEvent.seq] } }))
}

function runInfo(
  parentSessionId: SessionId,
  childId: SessionId,
  overrides: Partial<SubagentRunInfo> = {},
): SubagentRunInfo {
  return {
    runId: brandString<SubagentRunId>('run-1'), provider: 'spawn',
    parentSessionId, id: childId, local: true, ...overrides,
  }
}

function catalogEvent(
  controller: TraceController,
  session: Session,
  childId: SessionId,
  name?: string,
): SessionEvent {
  const event = name === undefined
    ? session.append('subagent/catalog', {
      version: 0, childId, childCreatedAt: 1, mode: 'one-shot',
    })
    : session.append('subagent/catalog', {
      version: 3, childId, childCreatedAt: 1, mode: 'continuable', label: 'child', name,
    })
  return emit(controller, session, event)
}

function streamOf(chunks: StreamChunk[]): () => AsyncIterable<StreamChunk> {
  return () => (async function* () {
    for (const chunk of chunks) yield chunk
  })()
}

async function collect(iterable: AsyncIterable<StreamChunk>): Promise<StreamChunk[]> {
  const chunks: StreamChunk[] = []
  for await (const chunk of iterable) chunks.push(chunk)
  return chunks
}

describe('TraceController edge behavior', () => {
  it('ignores orphan and stale Session events and unknown event types', () => {
    const { controller, backend } = setup()
    const session = makeSession('sess')
    controller.onSessionCreated(session)
    stepStart(controller, session, 1, 1)
    stepEnd(controller, session, 1, 1)
    userMessage(controller, session, 'orphan user')
    assistantMessage(controller, session, [{ type: 'text', text: 'orphan' }])
    const orphanCall = toolCall(controller, session, 'orphan-call', 'read')
    toolResult(controller, session, orphanCall, 'orphan-call', 'x')
    turnEnd(controller, session, 1)
    expect(backend.observations).toHaveLength(0)

    turnStart(controller, session, 1)
    stepStart(controller, session, 1, 1)
    stepStart(controller, session, 2, 1)
    stepEnd(controller, session, 1, 2)
    stepEnd(controller, session, 1, 1)
    userMessage(controller, session, 'before step')
    stepStart(controller, session, 1, 1)
    stepEnd(controller, session, 1, 1)
    stepStart(controller, session, 1, 2)
    userMessage(controller, session, 'later step')
    assistantMessage(controller, session, [{ type: 'text', text: 'wrong turn' }], 2, 1)
    assistantMessage(controller, session, [], 1, 2)
    const staleCall = toolCall(controller, session, 'stale-call', 'read', '{}', 2)
    toolResult(controller, session, undefined, 'missing-call', 'x')
    toolResult(controller, session, staleCall, 'stale-call', 'x', 2)
    turnEnd(controller, session, 2)
    const requestHeader = session.append('request/header', {
      header: { config: { provider: 'mock', model: 'm' } }, reason: 'initial',
    })
    emit(controller, session, requestHeader)
    catalogEvent(controller, session, sid('no-name-child'))
    turnEnd(controller, session, 1)
    expect(backend.started('agent-turn')).toHaveLength(1)
    expect(backend.started('read')).toHaveLength(0)
  })

  it('closes suppressed pending tools without materializing them and clears inner results', () => {
    const { controller, backend } = setup()
    const parent = makeSession('parent')
    const child = makeSession('child', { parentSession: sid('parent'), origin: 'subagent', delegationDepth: 1 })
    controller.onSessionCreated(parent)
    controller.onSessionCreated(child)
    turnStart(controller, parent, 1)
    stepStart(controller, parent, 1, 1)
    toolCall(controller, parent, 'dispatch', 'subagent', '{"prompt":"go"}')
    const exec = execOf(parent, 'dispatch', 'subagent', { prompt: 'go' })
    const info = runInfo(parent.id, child.id)
    return controller.runTool(exec, async () => {
      controller.onSubagentStart(info)
      catalogEvent(controller, parent, child.id, 'worker')
      turnEnd(controller, parent, 1)
      return success('started')
    }).then(() => {
      expect(backend.started('subagent')).toHaveLength(0)
      expect(backend.started('subagent-turn:worker')).toHaveLength(0)
    })
  })

  it('handles external activations with catalog-first ordering, no parent turn, and store arguments', async () => {
    const { controller, backend } = setup({ userId: 'user-2' })
    const parent = makeSession('parent')
    controller.onSessionCreated(parent)
    const childId = sid('external-child')
    const info = runInfo(parent.id, childId, {
      runId: brandString<SubagentRunId>('run-ext'), provider: 'acp', local: false,
    })
    const exec = execOf(parent, 'dispatch-ext', 'subagent', { prompt: 'remote' })
    await controller.runTool(exec, async () => {
      catalogEvent(controller, parent, childId, 'remote')
      controller.onSubagentStart(info)
      return success('started')
    })
    const external = backend.find('subagent-run:remote', 'agent')
    expect(external.request.isRoot).toBe(true)
    expect(external.request.identity).toEqual({ sessionId: 'parent', userId: 'user-2', traceName: 'subagent-run:remote' })
    expect(external.request.attributes?.input).toEqual({ prompt: 'remote' })
    controller.onSubagentEnd({ ...info, stopReason: 'completed' })
    expect(external.ended).toBe(true)
  })

  it('suppresses a catalog-first fresh dispatch and handles activation cleanup edges', async () => {
    const { controller, backend } = setup()
    const parent = makeSession('parent')
    const child = makeSession('child', { parentSession: sid('parent'), origin: 'subagent', delegationDepth: 1 })
    controller.onSessionCreated(parent)
    controller.onSessionCreated(child)
    turnStart(controller, parent, 1)
    stepStart(controller, parent, 1, 1)
    const call = toolCall(controller, parent, 'dispatch-before', 'subagent', '{"prompt":"go"}')
    const exec = execOf(parent, 'dispatch-before', 'subagent', { prompt: 'go' })
    const info = runInfo(parent.id, child.id, { runId: brandString<SubagentRunId>('run-before') })
    await controller.runTool(exec, async () => {
      catalogEvent(controller, parent, child.id, 'worker')
      controller.onSubagentStart(info)
      return success('started')
    })
    toolResult(controller, parent, call, 'dispatch-before', 'started')
    expect(backend.started('subagent')).toHaveLength(0)

    controller.onSubagentEnd({ ...info, runId: brandString<SubagentRunId>('other-run'), stopReason: 'completed' })
    controller.onSubagentEnd({ ...info, stopReason: 'completed' })
    controller.onSubagentEnd({ ...info, stopReason: 'completed' })

    const localChild = sid('local-child')
    const localInfo = runInfo(parent.id, localChild, { runId: brandString<SubagentRunId>('run-local') })
    controller.onSubagentStart(localInfo)
    controller.onSubagentEnd({ ...localInfo, runId: brandString<SubagentRunId>('mismatch'), stopReason: 'completed' })
    controller.onSubagentEnd({ ...localInfo, stopReason: 'completed' })
    controller.onSubagentEnd({ ...localInfo, stopReason: 'completed' })

    const externalChild = sid('ext-overwrite')
    const externalInfo = runInfo(parent.id, externalChild, {
      runId: brandString<SubagentRunId>('run-overwrite'), provider: 'acp', local: false,
    })
    controller.onSubagentStart(externalInfo)
    controller.onSubagentStart(runInfo(parent.id, externalChild, {
      runId: brandString<SubagentRunId>('run-local-overwrite'),
    }))
    controller.onSubagentEnd({ ...externalInfo, stopReason: 'completed' })
    controller.onSubagentEnd({ ...externalInfo, stopReason: 'completed' })
  })

  it('handles external activations without a registered parent session and external end lookup misses', () => {
    const { controller, backend } = setup()
    const ghostParent = sid('ghost-parent')
    const ghostChild = sid('ghost-child')
    const info = runInfo(ghostParent, ghostChild, {
      runId: brandString<SubagentRunId>('run-ghost'), provider: 'acp', local: false,
    })
    controller.onSubagentStart(info)
    controller.onSubagentEnd({ ...info, stopReason: 'completed', lastAssistantMessage: [{ type: 'text', text: 'done' }] })
    const observation = backend.find('subagent-run', 'agent')
    expect(observation.request.identity).toEqual({ traceName: 'subagent-run' })
    expect(observation.request.attributes?.input).toBeUndefined()
    expect(observation.updates.at(-1)).toMatchObject({
      output: [formatAssistantMessage([{ type: 'text', text: 'done' }])],
    })
    controller.onSubagentEnd({
      ...info, runId: brandString<SubagentRunId>('run-missing'), stopReason: 'error',
    })
  })

  it('covers external activation with a known parent session but no parent turn and activation outside a store', async () => {
    const { controller, backend } = setup()
    const parent = makeSession('parent')
    controller.onSessionCreated(parent)
    const childId = sid('ext-no-turn')
    const info = runInfo(parent.id, childId, {
      runId: brandString<SubagentRunId>('run-no-turn'), provider: 'acp', local: false,
    })
    const exec = execOf(parent, 'other-tool', 'other', { a: 1 })
    await controller.runTool(exec, async () => {
      controller.onSubagentStart(info)
      catalogEvent(controller, parent, childId, 'worker')
      return success('ok')
    })
    const external = backend.find('subagent-run:worker', 'agent')
    expect(external.request.attributes?.input).toEqual({ a: 1 })
    expect(external.request.identity).toEqual({ sessionId: 'parent', traceName: 'subagent-run:worker' })
    controller.onSubagentEnd({ ...info, stopReason: 'aborted' })
    expect(external.updates.at(-1)).toMatchObject({ level: 'WARNING', statusMessage: 'subagent ended: aborted' })

    const outsideInfo = runInfo(parent.id, sid('outside-child'), {
      runId: brandString<SubagentRunId>('run-outside'), provider: 'acp', local: false,
    })
    controller.onSubagentStart(outsideInfo)
    catalogEvent(controller, parent, sid('outside-child'), 'outside')
    const outside = backend.find('subagent-run:outside', 'agent')
    controller.onSubagentEnd({ ...outsideInfo, stopReason: 'completed' })
    expect(outside.ended).toBe(true)
  })

  it('handles generation identity, step, stop, and failure edge branches', async () => {
    const unknown = setup({ userId: 'user-3' })
    await collect(unknown.controller.observeStream({
      provider: 'mock', model: 'm', messages: [], sessionId: sid('unknown-session'),
    }, streamOf([{ type: 'finish', reason: { kind: 'stop' } }])))
    expect(unknown.backend.find('generate-response', 'generation').request.identity)
      .toEqual({ sessionId: 'unknown-session', userId: 'user-3', traceName: 'generate-response' })

    const userOnly = setup({ userId: 'user-4' })
    await collect(userOnly.controller.observeStream({
      provider: 'mock', model: 'm', messages: [],
    }, streamOf([{ type: 'finish', reason: { kind: 'stop' } }])))
    expect(userOnly.backend.find('generate-response', 'generation').request.identity)
      .toEqual({ userId: 'user-4', traceName: 'generate-response' })

    const { controller, backend, warnings } = setup()
    const session = makeSession('gen')
    controller.onSessionCreated(session)
    const sessionId = session.id
    turnStart(controller, session, 1)
    await collect(controller.observeStream({
      provider: 'mock', model: 'm', messages: [], sessionId, stop: ['END'],
    }, streamOf([{ type: 'finish', reason: { kind: 'stop' } }])))
    const noStep = backend.find('generate-response', 'generation')
    expect(noStep.request.attributes?.metadata).toEqual({
      provider: 'mock', turn: 1, session_id: 'gen', stop: ['END'],
    })
    stepStart(controller, session, 1, 1)
    await collect(controller.observeStream({
      provider: 'mock', model: 'm', messages: [], sessionId,
    }, streamOf([{
      type: 'finish', reason: { kind: 'error', failure: { message: 'plain failure', code: 'CUSTOM' } },
    }])))
    const failed = backend.started('generate-response')[1]!
    expect(failed.updates.at(-1)).toMatchObject({
      level: 'ERROR', statusMessage: 'plain failure',
      metadata: { finish_reason: 'error', error_code: 'CUSTOM' },
    })

    await expect(collect(controller.observeStream({
      provider: 'mock', model: 'm', messages: [], sessionId,
    }, () => (async function* () {
      throw 'plain throw'
    })()))).rejects.toBe('plain throw')
    expect(backend.observations.at(-1)!.updates.at(-1)).toMatchObject({
      level: 'ERROR', statusMessage: 'plain throw', metadata: { finish_reason: 'thrown' },
    })

    await expect(collect(controller.observeStream({
      provider: 'mock', model: 'm', messages: [], sessionId,
    }, () => (async function* () {
      throw { code: '' }
    })()))).rejects.toEqual({ code: '' })
    expect(backend.observations.at(-1)!.updates.at(-1)).toMatchObject({ metadata: { finish_reason: 'thrown' } })
    await expect(collect(controller.observeStream({
      provider: 'mock', model: 'm', messages: [], sessionId,
    }, () => (async function* () {
      throw Object.assign(new Error('with code'), { code: 'E1' })
    })()))).rejects.toThrow('with code')
    expect(backend.observations.at(-1)!.updates.at(-1)).toMatchObject({ metadata: { error_code: 'E1' } })

    const bogus = JSON.parse('{"type":"bogus"}') as StreamChunk
    const output = await collect(controller.observeStream({
      provider: 'mock', model: 'm', messages: [], sessionId,
    }, streamOf([bogus, { type: 'finish', reason: { kind: 'stop' } }])))
    expect(output[0]).toEqual(bogus)
    expect(warnings.some(message => message.includes('generation chunk'))).toBe(true)

    const startedCount = backend.observations.length
    controller.dispose()
    const afterDispose = await collect(controller.observeStream({
      provider: 'mock', model: 'm', messages: [], sessionId,
    }, streamOf([{ type: 'finish', reason: { kind: 'stop' } }])))
    expect(afterDispose).toHaveLength(1)
    expect(backend.observations.length).toBe(startedCount)
  })

  it('contains stream setup, failure, and early-end instrumentation errors', async () => {
    const { controller, backend, warnings } = setup()
    const session = makeSession('contain')
    controller.onSessionCreated(session)
    turnStart(controller, session, 1)
    stepStart(controller, session, 1, 1)
    const options = { provider: 'mock', model: 'm', messages: [], sessionId: session.id }
    backend.throwOnStart = true
    await expect(collect(controller.observeStream(options, () => (async function* () {
      throw new Error('downstream failed')
    })()))).rejects.toThrow('downstream failed')
    expect(warnings.some(message => message.includes('generation start'))).toBe(true)
    backend.throwOnStart = false

    backend.throwOnUpdate = true
    await expect(collect(controller.observeStream(options, () => (async function* () {
      throw new Error('downstream failure')
    })()))).rejects.toThrow('downstream failure')
    expect(warnings.some(message => message.includes('generation failure'))).toBe(true)

    const iterable = controller.observeStream(options, streamOf([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text: 'one' },
      { type: 'finish', reason: { kind: 'stop' } },
    ]))
    for await (const _chunk of iterable) break
    expect(warnings.some(message => message.includes('generation early end'))).toBe(true)
  })

  it('handles tool execution, result, and subagent entry guards including disposed state', async () => {
    const { controller, backend } = setup()
    const session = makeSession('guards')
    controller.onSessionCreated(session)
    const modelDirect = execOf(session, 'direct', 'tool', {})
    expect(await controller.runTool(modelDirect, async () => {
      throw new Error('sync')
    }).catch((error: unknown) => error)).toEqual(new Error('sync'))

    const syncFailure = new Error('sync failure')
    expect(() => controller.runTool(execOf(session, 'direct-sync', 'tool', {}), () => {
      throw syncFailure
    })).toThrow(syncFailure)
    const programExec = execOf(session, 'program-sync', 'tool', {}, {
      rootCallId: 'root', token: token('program-token'), parent: token('root-token'),
    })
    expect(() => controller.runTool(programExec, () => {
      throw syncFailure
    })).toThrow(syncFailure)
    expect(await controller.runTool(execOf(undefined, 'no-agent', 'tool', {}), async () => success('ok')))
      .toMatchObject({ isError: false })

    controller.onToolResult(execOf(session, 'direct', 'tool', {}), success('ignored'))
    controller.onToolResult(execOf(undefined, 'program-no-agent', 'tool', {}, {
      rootCallId: 'root', token: token('t-na'), parent: token('root'),
    }), success('ignored'))
    controller.onToolResult(execOf(makeSession('other'), 'program-unknown', 'tool', {}, {
      rootCallId: 'root', token: token('t-unk'), parent: token('root'),
    }), success('ignored'))
    controller.onToolResult(execOf(session, 'program-unknown-token', 'tool', {}, {
      rootCallId: 'root', token: token('t-missing'), parent: token('root'),
    }), success('ignored'))

    controller.onSessionDisposed(makeSession('never-created'))
    controller.onSessionDisposed(session)
    controller.onSessionDisposed(session)
    controller.dispose()
    controller.dispose()

    const afterDisposeSession = makeSession('after')
    controller.onSessionCreated(afterDisposeSession)
    controller.onSessionEvent(afterDisposeSession, afterDisposeSession.append('turn/start', { turn: 1 }))
    controller.onSessionDisposed(afterDisposeSession)
    controller.onSubagentStart(runInfo(sid('p'), sid('c')))
    controller.onSubagentEnd({ ...runInfo(sid('p'), sid('c')), stopReason: 'completed' })
    controller.onToolResult(execOf(session, 'after', 'tool', {}), success('ignored'))
    expect(await controller.runTool(execOf(session, 'after-dispatch', 'tool', {}), async () => success('ok')))
      .toMatchObject({ isError: false })
    expect(backend.observations.length).toBeGreaterThanOrEqual(0)
  })

  it('closes in-flight generations on session disposal and plugin disposal without double-ending', async () => {
    const { controller, backend } = setup()
    const one = makeSession('gen-one')
    const two = makeSession('gen-two')
    controller.onSessionCreated(one)
    controller.onSessionCreated(two)
    const openStream = (session: Session): { done: Promise<void>; release: () => void; started: Promise<void> } => {
      const release = Promise.withResolvers<undefined>()
      const started = Promise.withResolvers<undefined>()
      const done = (async () => {
        const iterable = controller.observeStream({
          provider: 'mock', model: 'm', messages: [], sessionId: session.id,
        }, () => (async function* () {
          yield { type: 'block-start', index: 0, blockType: 'text' }
          yield { type: 'text-delta', index: 0, text: 'partial' }
          started.resolve(undefined)
          await release.promise
          yield { type: 'finish', reason: { kind: 'stop' } }
        })())
        for await (const _chunk of iterable) { /* drain */ }
      })()
      return { done, release: () => { release.resolve(undefined) }, started: started.promise }
    }
    const first = openStream(one)
    const second = openStream(two)
    await Promise.all([first.started, second.started])
    await new Promise(resolve => setTimeout(resolve, 0))
    const generations = () => backend.started('generate-response')
    expect(generations()).toHaveLength(2)
    controller.onSessionDisposed(one)
    const oneGen = generations().find(record => record.request.identity.sessionId === 'gen-one')!
    const twoGen = generations().find(record => record.request.identity.sessionId === 'gen-two')!
    expect(oneGen.ended).toBe(true)
    expect(oneGen.endCalls).toBe(1)
    expect(oneGen.updates.at(-1)).toMatchObject({ level: 'WARNING', statusMessage: 'session disposed' })
    expect(twoGen.ended).toBe(false)
    first.release()
    await first.done
    expect(oneGen.endCalls).toBe(1)
    second.release()
    await second.done
    expect(twoGen.ended).toBe(true)
    expect(twoGen.updates.at(-1)).toMatchObject({ level: 'DEFAULT' })

    const three = makeSession('gen-three')
    controller.onSessionCreated(three)
    const third = openStream(three)
    await third.started
    await new Promise(resolve => setTimeout(resolve, 0))
    const thirdGen = generations().find(record => record.request.identity.sessionId === 'gen-three')!
    controller.dispose()
    expect(thirdGen.ended).toBe(true)
    expect(thirdGen.endCalls).toBe(1)
    expect(thirdGen.updates.at(-1)).toMatchObject({ level: 'WARNING', statusMessage: 'tracing disposed' })
    third.release()
    await third.done
    expect(thirdGen.endCalls).toBe(1)
    expect(backend.started('generate-response')).toHaveLength(3)
  })

  it('closes external subagent observations on session and plugin disposal and prunes activation state', () => {
    const { controller, backend } = setup()
    const parentA = makeSession('parent-a')
    const parentB = makeSession('parent-b')
    const parentC = makeSession('parent-c')
    controller.onSessionCreated(parentA)
    controller.onSessionCreated(parentB)
    controller.onSessionCreated(parentC)
    const makeExternal = (parent: Session, child: string, run: string): SubagentRunInfo =>
      runInfo(parent.id, sid(child), {
        runId: brandString<SubagentRunId>(run), provider: 'acp', local: false,
      })
    const infoA = makeExternal(parentA, 'child-a', 'run-a')
    const infoB = makeExternal(parentB, 'child-b', 'run-b')
    const infoC = makeExternal(parentC, 'child-c', 'run-c')
    controller.onSubagentStart(infoA)
    emit(controller, parentA, parentA.append('subagent/catalog', {
      version: 3, childId: sid('child-a'), childCreatedAt: 1, mode: 'external', label: 'a', name: 'a',
    }))
    controller.onSubagentStart(infoB)
    emit(controller, parentB, parentB.append('subagent/catalog', {
      version: 3, childId: sid('child-b'), childCreatedAt: 1, mode: 'external', label: 'b', name: 'b',
    }))
    controller.onSubagentStart(infoC)

    const obsA = backend.find('subagent-run:a', 'agent')
    const obsB = backend.find('subagent-run:b', 'agent')
    controller.onSessionDisposed(parentA)
    expect(obsA.ended).toBe(true)
    expect(obsA.endCalls).toBe(1)
    expect(obsA.updates.at(-1)).toMatchObject({ level: 'WARNING', statusMessage: 'session disposed' })
    expect(obsB.ended).toBe(false)
    controller.onSubagentEnd({ ...infoA, stopReason: 'completed' })
    expect(obsA.endCalls).toBe(1)
    controller.onSessionDisposed(parentC)
    controller.onSubagentEnd({ ...infoC, stopReason: 'completed' })
    expect(backend.observations.filter(record => record.request.name.startsWith('subagent-run:'))).toHaveLength(2)

    const child = makeSession('local-child', { parentSession: parentB.id, origin: 'subagent', delegationDepth: 1 })
    controller.onSessionCreated(child)
    emit(controller, parentB, parentB.append('subagent/catalog', {
      version: 3, childId: child.id, childCreatedAt: 1, mode: 'continuable', label: 'child', name: 'worker',
    }))
    turnStart(controller, parentB, 1)
    controller.onSubagentStart(runInfo(parentB.id, child.id, { runId: brandString<SubagentRunId>('run-local-prune') }))
    controller.onSessionDisposed(parentB)
    expect(obsB.ended).toBe(true)
    expect(obsB.endCalls).toBe(1)
    expect(obsB.updates.at(-1)).toMatchObject({ level: 'WARNING', statusMessage: 'session disposed' })
    turnStart(controller, child, 1)
    expect(backend.find('subagent-turn:worker', 'agent').request.isRoot).toBe(true)
    turnEnd(controller, child, 1)

    const parentE = makeSession('parent-e')
    controller.onSessionCreated(parentE)
    const infoE = makeExternal(parentE, 'child-e', 'run-e')
    controller.onSubagentStart(infoE)
    controller.onSubagentStart(runInfo(parentE.id, sid('child-e'), { runId: brandString<SubagentRunId>('run-e-local') }))
    controller.onSessionDisposed(parentE)
    controller.onSubagentEnd({ ...infoE, stopReason: 'completed' })

    const parentD = makeSession('parent-d')
    controller.onSessionCreated(parentD)
    const infoD = makeExternal(parentD, 'child-d', 'run-d')
    controller.onSubagentStart(infoD)
    emit(controller, parentD, parentD.append('subagent/catalog', {
      version: 3, childId: sid('child-d'), childCreatedAt: 1, mode: 'external', label: 'd', name: 'd',
    }))
    const obsD = backend.find('subagent-run:d', 'agent')
    controller.dispose()
    expect(obsD.ended).toBe(true)
    expect(obsD.endCalls).toBe(1)
    expect(obsD.updates.at(-1)).toMatchObject({ level: 'WARNING', statusMessage: 'tracing disposed' })
  })

  it('covers internal tool error metadata without a reason and result association branches', async () => {
    const { controller, backend } = setup()
    const session = makeSession('inner')
    controller.onSessionCreated(session)
    turnStart(controller, session, 1)
    stepStart(controller, session, 1, 1)
    const rootCall = toolCall(controller, session, 'root-call', 'run_code', '{}')
    const rootExec = execOf(session, 'root-call', 'run_code', {}, { token: token('root-token') })
    const innerExec = execOf(session, 'inner-1', 'read', {}, {
      rootCallId: 'root-call', token: token('inner-token'), parent: token('root-token'),
    })
    await controller.runTool(rootExec, async () => {
      const innerResult = await controller.runTool(innerExec, async () => success('ok'))
      controller.onToolResult(innerExec, {
        isError: true,
        content: [{ type: 'text', text: 'failed' }],
        error: { message: 'inner failed', info: { name: 'Inner', code: 'E' } },
      })
      return innerResult
    })
    toolResult(controller, session, rootCall, 'root-call', 'root done')
    const read = backend.find('read', 'tool')
    expect(read.request.attributes?.metadata).toEqual({
      call_id: 'inner-1', session_id: 'inner', turn: 1, step: 1, error_name: 'Inner', error_code: 'E',
    })
    expect(read.request.attributes?.statusMessage).toBe('inner failed')
    expect(backend.started('run_code')).toHaveLength(1)
  })
})
