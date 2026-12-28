import { brandString } from '@deepseek-ai/dsh-brand'
import {
  type GenerateOptions,
  type ProviderRequestId,
  type ReasoningEffortId,
  type StreamChunk,
  type ToolCallId,
  type ToolSchema,
} from '@deepseek-ai/dsh-llm'
import { SESSION_FORMAT_VERSION, type Session, type SessionEvent, type SessionHeader, type SessionId } from '@deepseek-ai/dsh-session'
import { describe, expect, it } from 'vitest'
import { TraceController } from '../src/controller.ts'
import { formatAssistantMessage, formatRequestMessages } from '../src/format.ts'
import { FakeTracingBackend } from './fake-backend.ts'
import { makeTestSession } from './session-fixture.ts'

function sid(value: string): SessionId {
  return brandString<SessionId>(value)
}

function makeSession(value = 'sess'): Session {
  const header: SessionHeader = { version: SESSION_FORMAT_VERSION, id: sid(value), createdAt: 1000, isSeeded: false }
  return makeTestSession(header)
}

function setup(currentSession?: () => SessionId | undefined): {
  controller: TraceController
  backend: FakeTracingBackend
  warnings: string[]
} {
  const backend = new FakeTracingBackend()
  const warnings: string[] = []
  const controller = new TraceController({
    backend, log: (message) => { warnings.push(message) },
    ...currentSession === undefined ? {} : { currentSession },
  })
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

const toolSchema: ToolSchema = { name: 'read', description: 'Read a file', parameters: { type: 'object' } }

function request(session: Session, overrides: Partial<GenerateOptions> = {}): GenerateOptions {
  return {
    provider: 'mock', model: 'mock-model',
    messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
    sessionId: session.id,
    ...overrides,
  }
}

describe('TraceController generations', () => {
  it('traces a conversation generation inside the open turn', async () => {
    const { controller, backend } = setup()
    const session = makeSession()
    controller.onSessionCreated(session)
    openStep(controller, session)
    const options = request(session, {
      temperature: 0.2, maxTokens: 50, reasoningEffort: brandString<ReasoningEffortId>('high'), tools: [toolSchema],
      messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
    })
    const toolCallId = brandString<ToolCallId>('call-1')
    const chunks: StreamChunk[] = [
      { type: 'block-start', index: 0, blockType: 'reasoning' },
      { type: 'reasoning-delta', index: 0, text: 'plan' },
      { type: 'block-end', index: 0, block: { type: 'reasoning', text: 'plan' } },
      { type: 'block-start', index: 1, blockType: 'tool-call' },
      { type: 'tool-call-delta', index: 1, id: toolCallId, name: 'read', argumentsDelta: '{"path":"a"}' },
      { type: 'block-end', index: 1, block: { type: 'tool-call', id: toolCallId, name: 'read', arguments: '{"path":"a"}' } },
      { type: 'usage', usage: { inputTokens: 11, outputTokens: 3, cacheReadTokens: 2 } },
      { type: 'finish', reason: { kind: 'tool-calls' } },
    ]
    const output = await collect(controller.observeStream(options, streamOf(chunks)))
    expect(output).toEqual(chunks)

    const turnRoot = backend.find('agent-turn', 'agent')
    const generation = backend.find('generate-response', 'generation')
    expect(generation.request.isRoot).toBe(false)
    expect(generation.request.parentSpanContext).toEqual(turnRoot.handle.spanContext)
    expect(generation.request.identity).toEqual(turnRoot.request.identity)
    expect(generation.request.startTime).toBeInstanceOf(Date)
    expect(generation.request.attributes?.input).toEqual(formatRequestMessages(options))
    expect(generation.request.attributes?.model).toBe('mock-model')
    expect(generation.request.attributes?.modelParameters).toEqual({ temperature: 0.2, maxTokens: 50, reasoningEffort: 'high' })
    expect(generation.request.attributes?.metadata).toEqual({
      provider: 'mock', turn: 1, step: 1, attempt: 1, session_id: 'sess',
      reasoningEffort: 'high', temperature: 0.2, maxTokens: 50, tools: [toolSchema],
    })
    const final = generation.updates.at(-1)!
    expect(final.usageDetails).toEqual({ input: 11, output: 3, cache_read: 2, total: 16 })
    expect(final.output).toEqual([formatAssistantMessage([
      { type: 'reasoning', text: 'plan' },
      { type: 'tool-call', id: toolCallId, name: 'read', arguments: '{"path":"a"}' },
    ])])
    const completion = generation.updates.find(update => 'completionStartTime' in update)
    expect(completion?.completionStartTime).toBeInstanceOf(Date)
    expect(final).toMatchObject({ level: 'DEFAULT', metadata: { finish_reason: 'tool-calls' } })
    expect(generation.ended).toBe(true)
    expect(generation.endCalls).toBe(1)
  })

  it('traces retries as separate attempts with partial output and error metadata', async () => {
    const { controller, backend } = setup()
    const session = makeSession()
    controller.onSessionCreated(session)
    openStep(controller, session)
    await collect(controller.observeStream(request(session), streamOf([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text: 'partial' },
      { type: 'finish', reason: { kind: 'error', failure: { message: 'boom', code: 'SERVER', status: 503, requestId: brandString<ProviderRequestId>('req-1') } } },
    ])))
    await collect(controller.observeStream(request(session), streamOf([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text: 'complete' },
      { type: 'block-end', index: 0, block: { type: 'text', text: 'complete' } },
      { type: 'finish', reason: { kind: 'stop' } },
    ])))
    const generations = backend.started('generate-response')
    expect(generations).toHaveLength(2)
    expect(generations[0]!.request.attributes?.metadata).toMatchObject({ attempt: 1 })
    expect(generations[1]!.request.attributes?.metadata).toMatchObject({ attempt: 2 })
    const failed = generations[0]!.updates.at(-1)!
    expect(failed).toMatchObject({
      level: 'ERROR', statusMessage: 'boom',
      metadata: { finish_reason: 'error', error_code: 'SERVER', http_status: 503, request_id: 'req-1' },
      output: [{ role: 'assistant', content: 'partial' }],
    })
    const succeeded = generations[1]!.updates.at(-1)!
    expect(succeeded).toMatchObject({ level: 'DEFAULT', output: [{ role: 'assistant', content: 'complete' }] })
    expect(backend.observations.filter(observation => observation.request.asType === 'generation')).toHaveLength(2)
  })

  it('traces auxiliary calls inside a step without consuming the conversation attempt ordinal', async () => {
    const { controller, backend } = setup()
    const session = makeSession()
    controller.onSessionCreated(session)
    openStep(controller, session)
    await collect(controller.observeStream(request(session, { purpose: 'auto-review' }), streamOf([
      { type: 'block-end', index: 0, block: { type: 'text', text: 'allow' } },
      { type: 'finish', reason: { kind: 'stop' } },
    ])))
    await collect(controller.observeStream(request(session, { purpose: 'compaction' }), streamOf([
      { type: 'block-end', index: 0, block: { type: 'text', text: 'summary' } },
      { type: 'finish', reason: { kind: 'stop' } },
    ])))
    await collect(controller.observeStream(request(session), streamOf([
      { type: 'block-end', index: 0, block: { type: 'text', text: 'answer' } },
      { type: 'finish', reason: { kind: 'stop' } },
    ])))
    const review = backend.find('generate-auto-review', 'generation')
    expect(review.request.attributes?.metadata).toEqual({
      provider: 'mock', purpose: 'auto-review', turn: 1, step: 1, session_id: 'sess',
    })
    expect(backend.find('generate-compaction', 'generation').request.attributes?.metadata).toMatchObject({ purpose: 'compaction' })
    expect(backend.find('generate-response', 'generation').request.attributes?.metadata).toMatchObject({ attempt: 1 })
  })

  it('creates standalone root traces for auxiliary calls outside turns', async () => {
    const { controller, backend } = setup(() => sid('sess'))
    const session = makeSession()
    controller.onSessionCreated(session)
    await collect(controller.observeStream(request(session, { purpose: 'session-title' }), streamOf([
      { type: 'block-end', index: 0, block: { type: 'text', text: 'Title' } },
      { type: 'finish', reason: { kind: 'stop' } },
    ])))
    const standalone = backend.find('generate-session-title', 'generation')
    expect(standalone.request.isRoot).toBe(true)
    expect(standalone.request.parentSpanContext).toBeUndefined()
    expect(standalone.request.identity).toEqual({ sessionId: 'sess', traceName: 'generate-session-title' })
    expect(standalone.request.attributes?.metadata).toEqual({
      provider: 'mock', purpose: 'session-title', session_id: 'sess',
    })

    const anonymousSetup = setup()
    await collect(anonymousSetup.controller.observeStream({
      provider: 'mock', model: 'mock-model', messages: [{ role: 'user', content: [{ type: 'text', text: 'x' }] }],
    }, streamOf([{ type: 'finish', reason: { kind: 'stop' } }])))
    const anonymous = anonymousSetup.backend.find('generate-response', 'generation')
    expect(anonymous.request.identity).toEqual({ traceName: 'generate-response' })
    expect(anonymous.request.isRoot).toBe(true)

    const other = setup()
    const otherSession = makeSession('other')
    other.controller.onSessionCreated(otherSession)
    await collect(other.controller.observeStream({
      provider: 'mock', model: 'mock-model',
      messages: [{ role: 'user', content: [{ type: 'text', text: 'x' }] }],
      sessionId: otherSession.id,
    }, streamOf([{ type: 'finish', reason: { kind: 'stop' } }])))
    expect(other.backend.find('generate-response', 'generation').request.identity)
      .toEqual({ sessionId: 'other', traceName: 'generate-response' })
  })

  it('records thrown stream errors and rethrows them unchanged', async () => {
    const { controller, backend } = setup()
    const session = makeSession()
    controller.onSessionCreated(session)
    openStep(controller, session)
    const failure = new Error('stream crashed')
    const seen: StreamChunk[] = []
    await expect((async () => {
      for await (const chunk of controller.observeStream(request(session), () => (async function* () {
        yield { type: 'block-start', index: 0, blockType: 'text' } satisfies StreamChunk
        yield { type: 'text-delta', index: 0, text: 'half' } satisfies StreamChunk
        throw failure
      })())) seen.push(chunk)
    })()).rejects.toBe(failure)
    expect(seen).toHaveLength(2)
    const generation = backend.find('generate-response', 'generation')
    expect(generation.updates.at(-1)).toMatchObject({
      level: 'ERROR', statusMessage: 'stream crashed', metadata: { finish_reason: 'thrown' },
      output: [{ role: 'assistant', content: 'half' }],
    })
    expect(generation.endCalls).toBe(1)
  })

  it('keeps streams transparent when instrumentation fails', async () => {
    const { controller, backend, warnings } = setup()
    const session = makeSession()
    controller.onSessionCreated(session)
    openStep(controller, session)
    const chunks: StreamChunk[] = [
      { type: 'block-end', index: 0, block: { type: 'text', text: 'hello' } },
      { type: 'usage', usage: { inputTokens: 2, outputTokens: 1 } },
      { type: 'finish', reason: { kind: 'stop' } },
    ]
    backend.throwOnStart = true
    expect(await collect(controller.observeStream(request(session), streamOf(chunks)))).toEqual(chunks)
    expect(warnings.some(message => message.includes('fake start failure'))).toBe(true)

    backend.throwOnStart = false
    backend.throwOnUpdate = true
    expect(await collect(controller.observeStream(request(session), streamOf(chunks)))).toEqual(chunks)
    expect(warnings.length).toBeGreaterThanOrEqual(2)
    backend.throwOnUpdate = false
    backend.throwOnEnd = true
    expect(await collect(controller.observeStream(request(session), streamOf(chunks)))).toEqual(chunks)
    expect(warnings.length).toBeGreaterThanOrEqual(3)
  })

  it('ends an observation with a warning when a consumer stops iterating early', async () => {
    const { controller, backend } = setup()
    const session = makeSession()
    controller.onSessionCreated(session)
    openStep(controller, session)
    const iterable = controller.observeStream(request(session), streamOf([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text: 'one' },
      { type: 'text-delta', index: 0, text: 'two' },
      { type: 'finish', reason: { kind: 'stop' } },
    ]))
    for await (const _chunk of iterable) break
    const generation = backend.find('generate-response', 'generation')
    expect(generation.ended).toBe(true)
    expect(generation.endCalls).toBe(1)
    expect(generation.updates.at(-1)).toMatchObject({ level: 'WARNING', statusMessage: 'stream ended early' })
  })

  it('ends an empty stream with a default finish and no completion time', async () => {
    const { controller, backend } = setup()
    const session = makeSession()
    controller.onSessionCreated(session)
    openStep(controller, session)
    expect(await collect(controller.observeStream(request(session), () => (async function* () {})()))).toEqual([])
    const generation = backend.find('generate-response', 'generation')
    expect(generation.ended).toBe(true)
    expect(generation.updates.at(-1)).toMatchObject({ level: 'DEFAULT', metadata: { finish_reason: 'stop' } })
    expect(generation.updates.some(update => 'completionStartTime' in update)).toBe(false)
  })
})
