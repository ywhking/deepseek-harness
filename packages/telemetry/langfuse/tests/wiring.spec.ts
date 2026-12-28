import { brandString } from '@deepseek-ai/dsh-brand'
import { Context } from '@deepseek-ai/cordis'
import type { GenerateOptions, StreamChunk } from '@deepseek-ai/dsh-llm'
import { SESSION_FORMAT_VERSION, type Session, type SessionEvent, type SessionId } from '@deepseek-ai/dsh-session'
import type { SubagentRunEndInfo, SubagentRunId, SubagentRunInfo } from '@deepseek-ai/dsh-subagent'
import type { ToolDispatchExecution, ToolExecution, ToolExecutionResult, ToolExecutionToken } from '@deepseek-ai/dsh-tools'
import { describe, expect, it, vi } from 'vitest'
import { wireTracing } from '../src/wiring.ts'
import { makeTestSession } from './session-fixture.ts'

function sid(value: string): SessionId {
  return brandString<SessionId>(value)
}

function fakeHandlers() {
  return {
    onSessionCreated: vi.fn<(session: Session) => void>(),
    onSessionEvent: vi.fn<(session: Session, event: SessionEvent) => void>(),
    onSessionDisposed: vi.fn<(session: Session) => void>(),
    onSubagentStart: vi.fn<(info: SubagentRunInfo) => void>(),
    onSubagentEnd: vi.fn<(info: SubagentRunEndInfo) => void>(),
    onToolResult: vi.fn<(exec: Readonly<ToolExecution>, result: Readonly<ToolExecutionResult>) => void>(),
    observeStream: vi.fn((_options: GenerateOptions, next: () => AsyncIterable<StreamChunk>) => next()),
    runTool: vi.fn((_exec: ToolDispatchExecution, next: () => Promise<ToolExecutionResult>) => next()),
  }
}

describe('wireTracing', () => {
  it('forwards every harness extension point to its handler', async () => {
    const ctx = new Context()
    try {
      const handlers = fakeHandlers()
      wireTracing(ctx, handlers)
      const session = makeTestSession({
        version: SESSION_FORMAT_VERSION, id: sid('s'), createdAt: 1, isSeeded: false,
      })
      const event = session.append('turn/start', { turn: 1 })
      ctx.emit('session/created', session)
      ctx.emit('session/event', session, event)
      ctx.emit('session/disposed', session)
      expect(handlers.onSessionCreated).toHaveBeenCalledWith(session)
      expect(handlers.onSessionEvent).toHaveBeenCalledWith(session, event)
      expect(handlers.onSessionDisposed).toHaveBeenCalledWith(session)

      const options: GenerateOptions = { provider: 'mock', model: 'm', messages: [] }
      const nextChunks = async function* (): AsyncIterable<StreamChunk> {
        yield { type: 'finish', reason: { kind: 'stop' } }
      }
      const next = vi.fn(nextChunks)
      const iterable = ctx.waterfall('llm/stream', options, next)
      for await (const _chunk of iterable) { /* consume */ }
      expect(handlers.observeStream).toHaveBeenCalledTimes(1)
      expect(handlers.observeStream.mock.calls[0]?.[0]).toBe(options)
      expect(typeof handlers.observeStream.mock.calls[0]?.[1]).toBe('function')

      const exec = {
        callId: brandString('call-1'), rootCallId: brandString('call-1'), token: Symbol('t') as ToolExecutionToken,
        name: 'read', arguments: {}, signal: new AbortController().signal,
      } as ToolDispatchExecution
      const outcome: ToolExecutionResult = { isError: false, content: [], value: null }
      const nextTool = vi.fn(async () => outcome)
      expect(await ctx.waterfall('tools/execute', exec, nextTool)).toEqual(outcome)
      expect(handlers.runTool).toHaveBeenCalledTimes(1)
      expect(handlers.runTool.mock.calls[0]?.[0]).toBe(exec)
      expect(typeof handlers.runTool.mock.calls[0]?.[1]).toBe('function')

      ctx.emit('tools/result', exec as ToolExecution, outcome)
      const info: SubagentRunInfo = {
        runId: brandString<SubagentRunId>('run-1'), provider: 'spawn', parentSessionId: sid('s'), id: sid('c'), local: true,
      }
      const endInfo: SubagentRunEndInfo = { ...info, stopReason: 'completed' }
      ctx.emit('subagent/start', info)
      ctx.emit('subagent/end', endInfo)
      expect(handlers.onToolResult).toHaveBeenCalledWith(exec, outcome)
      expect(handlers.onSubagentStart).toHaveBeenCalledWith(info)
      expect(handlers.onSubagentEnd).toHaveBeenCalledWith(endInfo)
    } finally {
      await ctx.fiber.dispose()
    }
  })
})
