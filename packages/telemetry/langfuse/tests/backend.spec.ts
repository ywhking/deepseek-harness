import { APP_IDENTITY } from '@deepseek-ai/dsh-llm'
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http'
import { once } from 'node:events'
import { gunzipSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveLangfuseConfig, type Config } from '../src/config.ts'
import { LangfuseBackend } from '../src/backend.ts'

interface OtlpAttribute {
  key: string
  value: {
    stringValue?: string
    boolValue?: boolean
    intValue?: string | number
    doubleValue?: number
  }
}

interface OtlpSpan {
  traceId: string
  spanId: string
  parentSpanId?: string
  name: string
  attributes?: OtlpAttribute[]
}

interface OtlpRequest {
  resourceSpans: {
    resource?: { attributes?: OtlpAttribute[] }
    scopeSpans?: { scope?: { name?: string }; spans?: OtlpSpan[] }[]
  }[]
}

interface Capture {
  url: string | undefined
  headers: IncomingHttpHeaders
  body: OtlpRequest
}

const servers: Server[] = []
const backends: LangfuseBackend[] = []
afterEach(async () => {
  for (const backend of backends.splice(0)) await backend.shutdown(200)
  for (const server of servers.splice(0)) {
    const closed = once(server, 'close')
    server.close()
    server.closeAllConnections()
    await closed
  }
  vi.restoreAllMocks()
})

async function collector(hold?: Promise<void>): Promise<{ baseUrl: string; captures: Capture[] }> {
  const captures: Capture[] = []
  const server = createServer((request, response) => {
    const chunks: Buffer[] = []
    request.on('data', chunk => chunks.push(chunk as Buffer))
    request.on('end', () => {
      void (async () => {
        await hold
        const raw = Buffer.concat(chunks)
        const decoded = request.headers['content-encoding'] === 'gzip' ? gunzipSync(raw) : raw
        captures.push({
          url: request.url,
          headers: request.headers,
          body: JSON.parse(decoded.toString()) as OtlpRequest,
        })
        response.writeHead(200, { 'content-type': 'application/json' }).end('{}')
      })()
    })
  })
  servers.push(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('collector has no port')
  return { baseUrl: `http://127.0.0.1:${address.port}`, captures }
}

function attributes(attrs: OtlpAttribute[] | undefined): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const { key, value } of attrs ?? []) {
    result[key] = value.stringValue ?? value.boolValue ?? value.intValue ?? value.doubleValue
  }
  return result
}

function allSpans(captures: Capture[]): OtlpSpan[] {
  return captures.flatMap(capture => capture.body.resourceSpans.flatMap(resource =>
    resource.scopeSpans?.flatMap(scope => scope.spans ?? []) ?? []))
}

function config(baseUrl: string, overrides: Partial<Config> = {}): Config {
  return { publicKey: 'pk-test', secretKey: 'sk-test', baseUrl, ...overrides }
}

function backend(configuration: Config): { backend: LangfuseBackend; warnings: string[] } {
  const warnings: string[] = []
  const instance = new LangfuseBackend(resolveLangfuseConfig(configuration), {
    warn: (message) => { warnings.push(message) },
  })
  backends.push(instance)
  return { backend: instance, warnings }
}

describe('LangfuseBackend', () => {
  it('exports a nested trace with Langfuse attributes, headers, and resource identity', async () => {
    const { baseUrl, captures } = await collector()
    const { backend: tracing } = backend(config(baseUrl, {
      environment: 'test', release: 'r1', userId: 'user-7', flushAt: 1, flushIntervalSeconds: 60,
      requestTimeoutSeconds: 2, shutdownTimeoutMillis: 2000,
    }))
    const identity = { sessionId: 'root-session', userId: 'user-7', traceName: 'agent-turn' }
    const root = tracing.start({
      name: 'agent-turn', asType: 'agent', isRoot: true, identity,
      attributes: { input: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }] },
    })
    const child = tracing.start({
      name: 'generate-response', asType: 'generation', isRoot: false, identity,
      parentSpanContext: root.spanContext,
      attributes: {
        model: 'mock-model',
        input: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
        output: [{ role: 'assistant', content: 'hello' }],
      },
    })
    child.update({ usageDetails: { input: 1, output: 2, total: 3 } })
    child.end()
    root.update({ output: [{ role: 'assistant', content: 'hello' }] })
    root.end()
    await tracing.shutdown(2000)

    expect(captures.length).toBeGreaterThan(0)
    for (const capture of captures) {
      expect(capture.url).toBe('/api/public/otel/v1/traces')
      expect(capture.headers.authorization).toBe(`Basic ${Buffer.from('pk-test:sk-test').toString('base64')}`)
      expect(capture.headers['x-langfuse-public-key']).toBe('pk-test')
      expect(capture.headers['content-encoding']).toBe('gzip')
    }
    const resource = attributes(captures[0]!.body.resourceSpans[0]!.resource?.attributes)
    expect(resource['service.name']).toBe(APP_IDENTITY.product)
    expect(resource['service.version']).toBe(APP_IDENTITY.version)

    const spans = allSpans(captures)
    const rootSpan = spans.find(span => span.name === 'agent-turn')
    const childSpan = spans.find(span => span.name === 'generate-response')
    expect(rootSpan).toBeDefined()
    expect(childSpan).toBeDefined()
    expect(childSpan!.traceId).toBe(rootSpan!.traceId)
    expect(childSpan!.parentSpanId).toBe(rootSpan!.spanId)

    const rootAttrs = attributes(rootSpan!.attributes)
    expect(rootAttrs['langfuse.observation.type']).toBe('agent')
    expect(rootAttrs['session.id']).toBe('root-session')
    expect(rootAttrs['user.id']).toBe('user-7')
    expect(rootAttrs['langfuse.trace.name']).toBe('agent-turn')
    expect(rootAttrs['langfuse.environment']).toBe('test')
    expect(rootAttrs['langfuse.release']).toBe('r1')
    expect(rootAttrs['langfuse.internal.is_app_root']).toBe(true)
    expect(JSON.parse(rootAttrs['langfuse.observation.output'] as string)).toEqual([{ role: 'assistant', content: 'hello' }])

    const childAttrs = attributes(childSpan!.attributes)
    expect(childAttrs['langfuse.observation.type']).toBe('generation')
    expect(childAttrs['langfuse.observation.model.name']).toBe('mock-model')
    expect(childAttrs['langfuse.internal.is_app_root']).toBe(false)
    expect(JSON.parse(childAttrs['langfuse.observation.usage_details'] as string)).toEqual({ input: 1, output: 2, total: 3 })
  })

  it('applies configured masking and truncation through the real processor', async () => {
    const { baseUrl, captures } = await collector()
    const { backend: tracing } = backend(config(baseUrl, {
      maskPatterns: ['sk-[a-z0-9]+'], maskReplacement: '[MASKED]', maxChars: 20,
      flushAt: 1, flushIntervalSeconds: 60, shutdownTimeoutMillis: 2000,
    }))
    const identity = { sessionId: 's', traceName: 'generate-response' }
    const observation = tracing.start({
      name: 'generate-response', asType: 'generation', isRoot: true, identity,
      attributes: {
        input: [{ role: 'user', content: [{ type: 'text', text: 'secret sk-abc123 end' }] }],
        output: 'x'.repeat(30),
        metadata: { note: 'sk-abc123', long: 'y'.repeat(30) },
      },
    })
    observation.end()
    await tracing.shutdown(2000)
    const wire = JSON.stringify(captures)
    expect(wire).toContain('[MASKED]')
    expect(wire).toContain('...[truncated]')
    expect(wire).not.toContain('sk-abc123')
    const span = allSpans(captures)[0]!
    const attrs = attributes(span.attributes)
    const parsedInput = JSON.parse(attrs['langfuse.observation.input'] as string) as Array<{ content: Array<{ text: string }> }>
    expect(parsedInput[0]!.content[0]!.text).toBe('secret [MASKED] end')
    expect(attrs['langfuse.observation.output']).toBe('xxxxxxxxxxxxxxxxxxxx...[truncated]')
    const metadata: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(attrs)) {
      if (!key.startsWith('langfuse.observation.metadata.')) continue
      const name = key.slice('langfuse.observation.metadata.'.length)
      metadata[name] = typeof value === 'string' && /^[\[{"]/u.test(value) ? JSON.parse(value) : value
    }
    expect(metadata).toEqual({ note: '[MASKED]', long: 'yyyyyyyyyyyyyyyyyyyy...[truncated]' })
  })

  it('supports tool observations and identities without session or user id', async () => {
    const { baseUrl, captures } = await collector()
    const { backend: tracing } = backend(config(baseUrl, { flushAt: 1, flushIntervalSeconds: 60 }))
    const observation = tracing.start({
      name: 'read', asType: 'tool', isRoot: true,
      identity: { traceName: 'read' },
      attributes: { input: { path: 'a' }, metadata: { call_id: 'c1' } },
    })
    observation.end()
    await tracing.shutdown(2000)
    const span = allSpans(captures)[0]!
    const attrs = attributes(span.attributes)
    expect(attrs['langfuse.observation.type']).toBe('tool')
    expect(attrs['session.id']).toBeUndefined()
    expect(attrs['user.id']).toBeUndefined()
    expect(attrs['langfuse.trace.name']).toBe('read')
  })

  it('bounds shutdown by the configured deadline and logs the loss', async () => {
    const gate = Promise.withResolvers<undefined>()
    const { baseUrl } = await collector(gate.promise)
    const { backend: tracing, warnings } = backend(config(baseUrl, {
      flushAt: 1, flushIntervalSeconds: 60, requestTimeoutSeconds: 30, shutdownTimeoutMillis: 50,
    }))
    const observation = tracing.start({
      name: 'agent-turn', asType: 'agent', isRoot: true,
      identity: { sessionId: 's', traceName: 'agent-turn' },
    })
    observation.end()
    const started = performance.now()
    await tracing.shutdown(50)
    expect(performance.now() - started).toBeLessThan(1000)
    expect(warnings.some(message => /shutdown deadline/u.test(message))).toBe(true)
    gate.resolve(undefined)
    await new Promise(resolve => setTimeout(resolve, 20))
  })

  it('enforces one live backend owner process-wide and releases it only on owner shutdown', async () => {
    const first = await collector()
    const one = backend(config(first.baseUrl, { flushAt: 1, flushIntervalSeconds: 60 }))
    const warnings: string[] = []
    expect(() => new LangfuseBackend(resolveLangfuseConfig(config(first.baseUrl)), {
      warn: (message) => { warnings.push(message) },
    })).toThrow(/langfuseTracing/)
    expect(warnings).toEqual([])

    one.backend.start({
      name: 'agent-turn', asType: 'agent', isRoot: true,
      identity: { sessionId: 'owner-one', traceName: 'agent-turn' },
    }).end()
    await one.backend.shutdown(2000)

    const second = await collector()
    const two = backend(config(second.baseUrl, { flushAt: 1, flushIntervalSeconds: 60 }))
    await one.backend.shutdown(2000)
    two.backend.start({
      name: 'agent-turn', asType: 'agent', isRoot: true,
      identity: { sessionId: 'owner-two', traceName: 'agent-turn' },
    }).end()
    await two.backend.shutdown(2000)
    expect(allSpans(first.captures)).toHaveLength(1)
    expect(attributes(allSpans(second.captures)[0]!.attributes)['session.id']).toBe('owner-two')
  })

  it('clears the isolated provider so sequential backends export independently', async () => {
    const first = await collector()
    const one = backend(config(first.baseUrl, { flushAt: 1, flushIntervalSeconds: 60 }))
    one.backend.start({
      name: 'agent-turn', asType: 'agent', isRoot: true,
      identity: { sessionId: 'one', traceName: 'agent-turn' },
    }).end()
    await one.backend.shutdown(2000)
    const second = await collector()
    const two = backend(config(second.baseUrl, { flushAt: 1, flushIntervalSeconds: 60 }))
    two.backend.start({
      name: 'agent-turn', asType: 'agent', isRoot: true,
      identity: { sessionId: 'two', traceName: 'agent-turn' },
    }).end()
    await two.backend.shutdown(2000)
    expect(allSpans(first.captures)).toHaveLength(1)
    expect(allSpans(second.captures)).toHaveLength(1)
    expect(attributes(allSpans(second.captures)[0]!.attributes)['session.id']).toBe('two')
  })
})
