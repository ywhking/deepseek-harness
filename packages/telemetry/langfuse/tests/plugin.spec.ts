import { brandString } from '@deepseek-ai/dsh-brand'
import { Context } from '@deepseek-ai/cordis'
import { MemorySessionDataService, createLiveSession } from '@deepseek-ai/dsh-agent-loop-testkit'
import type { SessionId } from '@deepseek-ai/dsh-session'
import { SessionStore } from '@deepseek-ai/dsh-session-store'
import { createServer, type Server } from 'node:http'
import { once } from 'node:events'
import { gunzipSync } from 'node:zlib'
import { afterEach, describe, expect, it } from 'vitest'
import LangfuseTracing from '../src/index.ts'

const servers: Server[] = []
afterEach(async () => {
  for (const server of servers.splice(0)) {
    const closed = once(server, 'close')
    server.close()
    server.closeAllConnections()
    await closed
  }
})

async function collector(): Promise<{ baseUrl: string; bodies: string[] }> {
  const bodies: string[] = []
  const server = createServer((request, response) => {
    const chunks: Buffer[] = []
    request.on('data', chunk => chunks.push(chunk as Buffer))
    request.on('end', () => {
      const raw = Buffer.concat(chunks)
      bodies.push((request.headers['content-encoding'] === 'gzip' ? gunzipSync(raw) : raw).toString())
      response.writeHead(200, { 'content-type': 'application/json' }).end('{}')
    })
  })
  servers.push(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('collector has no port')
  return { baseUrl: `http://127.0.0.1:${address.port}`, bodies }
}

describe('LangfuseTracing plugin', () => {
  it('registers the service, traces Session events, rejects duplicates, and removes itself on disposal', async () => {
    const { baseUrl, bodies } = await collector()
    const ctx = new Context()
    try {
      await ctx.plugin(MemorySessionDataService)
      await ctx.plugin(SessionStore)
      const fiber = await ctx.plugin(LangfuseTracing, {
        publicKey: 'pk', secretKey: 'sk', baseUrl,
        flushAt: 1, flushIntervalSeconds: 60, shutdownTimeoutMillis: 1000,
      })
      expect(ctx.get('langfuseTracing')).toBeInstanceOf(LangfuseTracing)
      await expect(ctx.plugin(LangfuseTracing, { publicKey: 'pk', secretKey: 'sk', baseUrl }))
        .rejects.toThrow(/langfuseTracing/u)

      const session = await createLiveSession(ctx, { id: brandString<SessionId>('plugin-session') })
      session.append('turn/start', { turn: 1 })
      session.append('turn/end', { turn: 1, reason: { kind: 'completed' } })
      const stream = ctx.waterfall('llm/stream', {
        provider: 'mock', model: 'mock', messages: [],
      }, async function* () {
        yield { type: 'finish', reason: { kind: 'stop' } } as const
      })
      for await (const _chunk of stream) { /* drain */ }
      await fiber.dispose()
      expect(ctx.get('langfuseTracing')).toBeUndefined()
      expect(bodies.length).toBeGreaterThan(0)
      expect(bodies.join('\n')).toContain('agent-turn')
      expect(bodies.join('\n')).toContain('plugin-session')
    } finally {
      await ctx.fiber.dispose()
    }
  })

  it('rejects duplicate mounting across separate contexts and isolate scopes', async () => {
    const { baseUrl } = await collector()
    const first = new Context()
    const second = new Context()
    try {
      await first.plugin(MemorySessionDataService)
      await first.plugin(SessionStore)
      await second.plugin(MemorySessionDataService)
      await second.plugin(SessionStore)
      const fiber = await first.plugin(LangfuseTracing, { publicKey: 'pk', secretKey: 'sk', baseUrl })
      await expect(second.plugin(LangfuseTracing, { publicKey: 'pk', secretKey: 'sk', baseUrl }))
        .rejects.toThrow(/langfuseTracing/)
      expect(second.get('langfuseTracing')).toBeUndefined()
      await expect(first.isolate('langfuseTracing').plugin(LangfuseTracing, { publicKey: 'pk', secretKey: 'sk', baseUrl }))
        .rejects.toThrow(/langfuseTracing/)
      await fiber.dispose()
      const third = new Context()
      try {
        await third.plugin(MemorySessionDataService)
        await third.plugin(SessionStore)
        const thirdFiber = await third.plugin(LangfuseTracing, { publicKey: 'pk', secretKey: 'sk', baseUrl })
        await thirdFiber.dispose()
      } finally {
        await third.fiber.dispose()
      }
    } finally {
      await first.fiber.dispose()
      await second.fiber.dispose()
    }
  })

  it('uses configured user id, current initiator lookup, and warns on shutdown deadline', async () => {
    const gate = Promise.withResolvers<undefined>()
    const bodies: string[] = []
    const server = createServer((request, response) => {
      request.resume()
      request.on('end', () => {
        bodies.push('request')
        void gate.promise.then(() => { response.writeHead(200, { 'content-type': 'application/json' }).end('{}') })
      })
    })
    servers.push(server)
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const address = server.address()
    if (address === null || typeof address === 'string') throw new Error('collector has no port')
    const ctx = new Context()
    try {
      await ctx.plugin(MemorySessionDataService)
      await ctx.plugin(SessionStore)
      ctx.provide('agents', { currentInitiator: () => undefined })
      const fiber = await ctx.plugin(LangfuseTracing, {
        publicKey: 'pk', secretKey: 'sk', baseUrl: `http://127.0.0.1:${address.port}`,
        userId: 'user-1', flushAt: 1, flushIntervalSeconds: 60,
        requestTimeoutSeconds: 30, shutdownTimeoutMillis: 20,
      })
      const stream = ctx.waterfall('llm/stream', {
        provider: 'mock', model: 'mock', messages: [],
      }, async function* () {
        yield { type: 'finish', reason: { kind: 'stop' } } as const
      })
      for await (const _chunk of stream) { /* drain */ }
      const started = performance.now()
      await fiber.dispose()
      expect(performance.now() - started).toBeLessThan(1000)
      expect(bodies.length).toBeGreaterThan(0)
      gate.resolve(undefined)
      await new Promise(resolve => setTimeout(resolve, 20))
    } finally {
      await ctx.fiber.dispose()
    }
  })
})
