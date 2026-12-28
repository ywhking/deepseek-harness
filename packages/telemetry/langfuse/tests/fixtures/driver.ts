#!/usr/bin/env node
/**
 * Test driver: boot the shipped headless profile with the Langfuse overlay,
 * drive a turn through the mock model (retry, failed tool, subagent, final
 * answer), issue one auxiliary model request, dispose to flush spans, and
 * persist captured OTLP traces for the e2e assertions.
 */

import { writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import { once } from 'node:events'
import { gunzipSync } from 'node:zlib'
import type { Context } from '@deepseek-ai/cordis'
import { resolveConfigPath } from '@deepseek-ai/dsh-app-boot'
import { runFixtureTurn } from '@deepseek-ai/dsh-loader-smoke'
import type {} from '@deepseek-ai/dsh-session-title-llm'
import { bootProductionProfile } from '../../../../test-support/loader-smoke/tests/fixtures/production-profile.ts'

const configPath = process.argv[2]
if (configPath === undefined) throw new Error('langfuse e2e driver requires a config path')

const externalUrl = process.env.LANGFUSE_E2E_EXTERNAL_URL
const captures: unknown[] = []
let server: Server | undefined

if (externalUrl !== undefined && externalUrl !== '') {
  process.env.LANGFUSE_E2E_URL = externalUrl
} else {
  server = createServer((request, response) => {
    const chunks: Buffer[] = []
    request.on('data', chunk => chunks.push(chunk as Buffer))
    request.on('end', () => {
      const raw = Buffer.concat(chunks)
      const decoded = request.headers['content-encoding'] === 'gzip' ? gunzipSync(raw) : raw
      captures.push(JSON.parse(decoded.toString()))
      response.writeHead(200, { 'content-type': 'application/json' }).end('{}')
    })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('collector has no port')
  process.env.LANGFUSE_E2E_URL = `http://127.0.0.1:${address.port}`
}

function waitFor(predicate: (ctx: Context) => boolean, timeoutMs = 20_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + timeoutMs
    const check = (): void => {
      const ctx = activeCtx
      if (ctx !== undefined && predicate(ctx)) {
        resolve()
        return
      }
      if (Date.now() > deadline) {
        const agents = ctx?.get('agents')?.list() ?? []
        const summary = agents.map(agent => ({
          id: agent.session.id, origin: agent.session.header.origin, status: agent.status,
          events: agent.session.snapshotEvents().map(event => event.type),
        }))
        reject(new Error(`langfuse e2e driver timed out waiting for subagent settlement: ${JSON.stringify(summary)}`))
        return
      }
      setTimeout(check, 50)
    }
    check()
  })
}

let activeCtx: Context | undefined

try {
  const ctx = await bootProductionProfile({
    binName: 'langfuse-e2e',
    profile: 'headless',
    overlayPaths: [resolveConfigPath(configPath, undefined)],
  })
  activeCtx = ctx
  let childTurnEnded = false
  let settlementSeen = false
  let rootTurnEndedAfterSettlement = false
  const stopEvents = ctx.on('session/event', (session, event) => {
    if (session.header.origin === 'subagent') {
      if (event.type === 'turn/end') childTurnEnded = true
      return
    }
    if (event.type === 'user/message') {
      const sourceKind: string = event.data.source.kind
      if (sourceKind === 'subagent-settled') settlementSeen = true
    } else if (event.type === 'turn/end' && settlementSeen) {
      rootTurnEndedAfterSettlement = true
    }
  })
  try {
    await runFixtureTurn(ctx, { task: 'trace this turn' })
    await waitFor((context) => {
      const agents = context.get('agents')?.list() ?? []
      const root = agents.find(agent => agent.session.header.origin !== 'subagent')
      if (root === undefined) return false
      return childTurnEnded && settlementSeen && rootTurnEndedAfterSettlement && root.status === 'idle'
    })
    const [rootAgent] = ctx.get('agents')?.list().filter(agent => agent.session.header.origin !== 'subagent') ?? []
    if (rootAgent === undefined) throw new Error('langfuse e2e driver requires one root agent')
    const auxiliary = ctx.llm.stream({
      provider: 'langfuse-mock',
      model: 'langfuse-mock',
      sessionId: rootAgent.session.id,
      purpose: 'session-title',
      messages: [{ role: 'user', content: [{ type: 'text', text: 'Name this session' }] }],
    })
    for await (const _chunk of auxiliary) { /* drain */ }
  } finally {
    stopEvents()
    await ctx.fiber.dispose()
  }
  if (server !== undefined) await writeFile('./otlp-captures.json', JSON.stringify(captures))
} finally {
  if (server !== undefined) {
    const owned = server
    await new Promise<void>((resolve, reject) => {
      owned.close((error) => {
        if (error === undefined) resolve()
        else reject(error)
      })
      owned.closeAllConnections()
    })
  }
}
