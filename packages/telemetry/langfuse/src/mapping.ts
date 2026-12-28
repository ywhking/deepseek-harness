/**
 * Map harness outcomes and token counts to Langfuse observation fields.
 * @module @deepseek-ai/dsh-langfuse/mapping
 */

import type { FinishReason, TokenUsage } from '@deepseek-ai/dsh-llm'
import type { TurnEndReason } from '@deepseek-ai/dsh-session'
import type { SubagentStopReason } from '@deepseek-ai/dsh-subagent'
import type { ObservationLevel } from '@langfuse/tracing'

/** Observation level, status text, and machine reason for one outcome. */
export interface StatusDescriptor {
  readonly level: ObservationLevel
  readonly statusMessage?: string
  readonly reasonKind: string
}

function abortReason(reason: Extract<TurnEndReason, { kind: 'aborted' }>['reason']): string {
  switch (reason.kind) {
    case 'user':
      return 'aborted by user'
    case 'parent':
      return 'aborted by parent'
    case 'disposed':
      return 'aborted by disposal'
    case 'hook':
      return `aborted by hook: ${reason.reason}`
    case 'legacy':
      return 'aborted'
  }
}

/**
 * Describe why an agent turn ended.
 * @param reason - durable turn-end reason.
 * @returns observation level, optional status message, and reason kind.
 */
export function describeTurnEnd(reason: TurnEndReason): StatusDescriptor {
  switch (reason.kind) {
    case 'completed':
      return { level: 'DEFAULT', reasonKind: 'completed' }
    case 'error':
      return { level: 'ERROR', statusMessage: `${reason.error.message} (${reason.error.code})`, reasonKind: 'error' }
    case 'aborted':
      return { level: 'WARNING', statusMessage: abortReason(reason.reason), reasonKind: 'aborted' }
    case 'blocked':
      return { level: 'WARNING', statusMessage: 'blocked', reasonKind: 'blocked' }
    case 'max-tokens':
      return { level: 'WARNING', statusMessage: 'reached max tokens', reasonKind: 'max-tokens' }
    case 'interrupted':
      return { level: 'WARNING', statusMessage: 'interrupted', reasonKind: 'interrupted' }
    case 'forked':
      return { level: 'WARNING', statusMessage: 'closed by fork', reasonKind: 'forked' }
    default: {
      const kind = (reason as { kind: string }).kind
      return { level: 'WARNING', statusMessage: `turn ended: ${kind}`, reasonKind: kind }
    }
  }
}

/**
 * Describe how one model stream finished.
 * @param finish - terminal stream finish reason.
 * @returns observation level, optional status message, and finish kind.
 */
export function describeFinish(finish: FinishReason): StatusDescriptor {
  switch (finish.kind) {
    case 'stop':
    case 'tool-calls':
      return { level: 'DEFAULT', reasonKind: finish.kind }
    case 'max-tokens':
      return { level: 'WARNING', statusMessage: 'reached max tokens', reasonKind: 'max-tokens' }
    case 'aborted':
      return { level: 'WARNING', statusMessage: finish.failure.message, reasonKind: 'aborted' }
    case 'error':
      return { level: 'ERROR', statusMessage: finish.failure.message, reasonKind: 'error' }
    default: {
      const kind = (finish as { kind: string }).kind
      return { level: 'DEFAULT', reasonKind: kind }
    }
  }
}

/**
 * Describe how a subagent activation stopped.
 * @param stopReason - terminal subagent stop reason.
 * @returns observation level, optional status message, and reason kind.
 */
export function describeSubagentStop(stopReason: SubagentStopReason): StatusDescriptor {
  switch (stopReason) {
    case 'completed':
      return { level: 'DEFAULT', reasonKind: 'completed' }
    case 'error':
      return { level: 'ERROR', statusMessage: 'subagent ended: error', reasonKind: 'error' }
    case 'aborted':
    case 'max-tokens':
    case 'refusal':
      return { level: 'WARNING', statusMessage: `subagent ended: ${stopReason}`, reasonKind: stopReason }
    default: {
      const kind = stopReason as string
      return { level: 'WARNING', statusMessage: `subagent ended: ${kind}`, reasonKind: kind }
    }
  }
}

/**
 * Convert harness token accounting to Langfuse usage details.
 * @param usage - provider-reported disjoint token counts.
 * @returns Langfuse usage details including total.
 */
export function toUsageDetails(usage: TokenUsage): Record<string, number> {
  const details: Record<string, number> = {
    input: usage.inputTokens,
    output: usage.outputTokens,
  }
  if (usage.reasoningTokens !== undefined) details.reasoning = usage.reasoningTokens
  if (usage.cacheReadTokens !== undefined) details.cache_read = usage.cacheReadTokens
  if (usage.cacheWriteTokens !== undefined) details.cache_write = usage.cacheWriteTokens
  details.total = usage.totalTokens
    ?? usage.inputTokens + usage.outputTokens
      + (usage.cacheReadTokens ?? 0) + (usage.cacheWriteTokens ?? 0) + (usage.reasoningTokens ?? 0)
  return details
}

/**
 * Render an unknown thrown value as a concise status message.
 * @param error - caught error or arbitrary rejection value.
 * @returns human-readable error message.
 */
export function describeThrownError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
