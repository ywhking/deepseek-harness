/**
 * Cordis event wiring for the Langfuse trace controller.
 * @module @deepseek-ai/dsh-langfuse/wiring
 */

import type { Context } from '@deepseek-ai/cordis'
import type { GenerateOptions, StreamChunk } from '@deepseek-ai/dsh-llm'
import type { Session, SessionEvent } from '@deepseek-ai/dsh-session'
import type { SubagentRunEndInfo, SubagentRunInfo } from '@deepseek-ai/dsh-subagent'
import type { ToolDispatchExecution, ToolExecution, ToolExecutionResult } from '@deepseek-ai/dsh-tools'

/** Handler surface consumed by {@link wireTracing}. */
export interface TracingHandlers {
  onSessionCreated(session: Session): void
  onSessionEvent(session: Session, event: SessionEvent): void
  onSessionDisposed(session: Session): void
  onSubagentStart(info: SubagentRunInfo): void
  onSubagentEnd(info: SubagentRunEndInfo): void
  onToolResult(exec: Readonly<ToolExecution>, result: Readonly<ToolExecutionResult>): void
  observeStream(options: GenerateOptions, next: () => AsyncIterable<StreamChunk>): AsyncIterable<StreamChunk>
  runTool(exec: ToolDispatchExecution, next: () => Promise<ToolExecutionResult>): Promise<ToolExecutionResult>
}

/**
 * Register global tracing listeners on the given context.
 * @param ctx - owning Cordis context; listeners unwind with its fiber.
 * @param handlers - trace controller callbacks.
 */
export function wireTracing(ctx: Context, handlers: TracingHandlers): void {
  ctx.on('session/created', (session) => { handlers.onSessionCreated(session) }, { global: true })
  ctx.on('session/event', (session, event) => { handlers.onSessionEvent(session, event) }, { global: true })
  ctx.on('session/disposed', (session) => { handlers.onSessionDisposed(session) }, { global: true })
  ctx.on('llm/stream', (options, next) => handlers.observeStream(options, next), { global: true })
  ctx.on('tools/execute', (exec, next) => handlers.runTool(exec, next), { global: true })
  ctx.on('tools/result', (exec, result) => {
    handlers.onToolResult(exec, result)
    return undefined
  }, { global: true })
  ctx.on('subagent/start', (info) => { handlers.onSubagentStart(info) }, { global: true })
  ctx.on('subagent/end', (info) => { handlers.onSubagentEnd(info) }, { global: true })
}
