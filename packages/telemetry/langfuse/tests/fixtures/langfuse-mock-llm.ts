import type { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import {
  LlmAdapter,
  type GenerateOptions,
  type LlmResolvedModelInfo,
  type ReasoningEffortId,
  type StreamChunk,
  type ToolCallId,
} from '@deepseek-ai/dsh-llm'

const OFF = brandString<ReasoningEffortId>('off')
const HIGH = brandString<ReasoningEffortId>('high')

function textResponse(text: string, usage: { inputTokens: number; outputTokens: number; cacheReadTokens?: number }): StreamChunk[] {
  return [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text },
    { type: 'block-end', index: 0, block: { type: 'text', text } },
    { type: 'usage', usage },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
}

function toolCallResponse(
  callId: string,
  name: string,
  args: Record<string, unknown>,
  includeReasoning: boolean,
): StreamChunk[] {
  const chunks: StreamChunk[] = []
  let index = 0
  if (includeReasoning) {
    chunks.push(
      { type: 'block-start', index, blockType: 'reasoning' },
      { type: 'reasoning-delta', index, text: 'Deciding the next tool call.' },
      { type: 'block-end', index, block: { type: 'reasoning', text: 'Deciding the next tool call.' } },
    )
    index += 1
  }
  const argumentsText = JSON.stringify(args)
  chunks.push(
    { type: 'block-start', index, blockType: 'tool-call' },
    { type: 'tool-call-delta', index, id: brandString<ToolCallId>(callId), name, argumentsDelta: argumentsText },
    { type: 'block-end', index, block: { type: 'tool-call', id: brandString<ToolCallId>(callId), name, arguments: argumentsText } },
    { type: 'usage', usage: { inputTokens: 5, outputTokens: 2 } },
    { type: 'finish', reason: { kind: 'tool-calls' } },
  )
  return chunks
}

class LangfuseMockAdapter extends LlmAdapter {
  private rootSession: string | undefined
  private rootRequests = 0

  override async resolveModel(provider: string, model: string): Promise<LlmResolvedModelInfo> {
    return {
      provider,
      id: model,
      name: model,
      reasoning: {
        efforts: [
          { id: OFF, name: 'Off' },
          { id: HIGH, name: 'High' },
        ],
        defaultEffort: OFF,
      },
    }
  }

  async * stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    if (options.purpose !== undefined) {
      yield* textResponse(`Auxiliary ${options.purpose}`, { inputTokens: 2, outputTokens: 2 })
      return
    }
    const sessionId = String(options.sessionId ?? 'anonymous')
    if (this.rootSession === undefined) this.rootSession = sessionId
    if (sessionId !== this.rootSession) {
      yield* textResponse('Child complete.', { inputTokens: 3, outputTokens: 2 })
      return
    }
    this.rootRequests += 1
    if (this.rootRequests === 1) {
      yield {
        type: 'finish',
        reason: { kind: 'error', failure: { message: 'simulated failure', code: 'SERVER' } },
      }
      return
    }
    if (this.rootRequests === 2) {
      yield* toolCallResponse('call-fail-tool', 'read', { file_path: 'missing-langfuse-e2e-file.txt' }, false)
      return
    }
    if (this.rootRequests === 3) {
      yield* toolCallResponse('call-subagent', 'subagent', {
        description: 'delegate child work',
        name: 'worker',
        prompt: 'child task',
      }, true)
      return
    }
    yield* textResponse('Root complete.', { inputTokens: 4, outputTokens: 2, cacheReadTokens: 1 })
  }
}

export const name = 'langfuse-mock-llm'
export const inject = ['llm']

/** Register the deterministic `langfuse-mock` provider route. */
export function apply(ctx: Context): void {
  ctx.llm.registerAdapter(['langfuse-mock'], new LangfuseMockAdapter())
}
