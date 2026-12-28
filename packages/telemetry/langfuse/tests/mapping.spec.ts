import type { FinishReason, TokenUsage } from '@deepseek-ai/dsh-llm'
import type { TurnEndReason } from '@deepseek-ai/dsh-session'
import type { SubagentStopReason } from '@deepseek-ai/dsh-subagent'
import { describe, expect, it } from 'vitest'
import {
  describeFinish,
  describeSubagentStop,
  describeThrownError,
  describeTurnEnd,
  toUsageDetails,
} from '../src/mapping.ts'

declare module '@deepseek-ai/dsh-llm' {
  interface FinishReasonMap {
    'custom-finish': { kind: 'custom-finish' }
  }
}

declare module '@deepseek-ai/dsh-session/types' {
  interface TurnEndReasonMap {
    'custom-turn': { kind: 'custom-turn' }
  }
}

declare module '@deepseek-ai/dsh-subagent' {
  interface SubagentStopReasonMap {
    custom: 'custom'
  }
}

describe('Langfuse status and usage mapping', () => {
  it('maps turn end reasons to levels and statuses', () => {
    expect(describeTurnEnd({ kind: 'completed' })).toEqual({ level: 'DEFAULT', reasonKind: 'completed' })
    expect(describeTurnEnd({ kind: 'error', error: { message: 'boom', code: 'SERVER' } }))
      .toEqual({ level: 'ERROR', statusMessage: 'boom (SERVER)', reasonKind: 'error' })
    expect(describeTurnEnd({ kind: 'aborted', reason: { kind: 'user' } }))
      .toEqual({ level: 'WARNING', statusMessage: 'aborted by user', reasonKind: 'aborted' })
    expect(describeTurnEnd({ kind: 'aborted', reason: { kind: 'parent' } }).statusMessage).toBe('aborted by parent')
    expect(describeTurnEnd({ kind: 'aborted', reason: { kind: 'disposed' } }).statusMessage).toBe('aborted by disposal')
    expect(describeTurnEnd({ kind: 'aborted', reason: { kind: 'hook', reason: 'scope' } }).statusMessage).toBe('aborted by hook: scope')
    expect(describeTurnEnd({ kind: 'aborted', reason: { kind: 'legacy' } }).statusMessage).toBe('aborted')
    expect(describeTurnEnd({ kind: 'blocked' })).toEqual({ level: 'WARNING', statusMessage: 'blocked', reasonKind: 'blocked' })
    expect(describeTurnEnd({ kind: 'max-tokens' }))
      .toEqual({ level: 'WARNING', statusMessage: 'reached max tokens', reasonKind: 'max-tokens' })
    expect(describeTurnEnd({ kind: 'interrupted' }))
      .toEqual({ level: 'WARNING', statusMessage: 'interrupted', reasonKind: 'interrupted' })
    expect(describeTurnEnd({ kind: 'forked' }))
      .toEqual({ level: 'WARNING', statusMessage: 'closed by fork', reasonKind: 'forked' })
    const custom = { kind: 'custom-turn' } as TurnEndReason
    expect(describeTurnEnd(custom)).toEqual({ level: 'WARNING', statusMessage: 'turn ended: custom-turn', reasonKind: 'custom-turn' })
  })

  it('maps finish reasons to levels and statuses', () => {
    expect(describeFinish({ kind: 'stop' })).toEqual({ level: 'DEFAULT', reasonKind: 'stop' })
    expect(describeFinish({ kind: 'tool-calls' })).toEqual({ level: 'DEFAULT', reasonKind: 'tool-calls' })
    expect(describeFinish({ kind: 'max-tokens' }))
      .toEqual({ level: 'WARNING', statusMessage: 'reached max tokens', reasonKind: 'max-tokens' })
    expect(describeFinish({ kind: 'aborted', failure: { message: 'cancelled', code: 'ABORTED' } }))
      .toEqual({ level: 'WARNING', statusMessage: 'cancelled', reasonKind: 'aborted' })
    expect(describeFinish({ kind: 'error', failure: { message: 'boom', code: 'SERVER' } }))
      .toEqual({ level: 'ERROR', statusMessage: 'boom', reasonKind: 'error' })
    const custom = { kind: 'custom-finish' } as FinishReason
    expect(describeFinish(custom)).toEqual({ level: 'DEFAULT', reasonKind: 'custom-finish' })
  })

  it('maps subagent stop reasons to levels and statuses', () => {
    expect(describeSubagentStop('completed')).toEqual({ level: 'DEFAULT', reasonKind: 'completed' })
    expect(describeSubagentStop('aborted'))
      .toEqual({ level: 'WARNING', statusMessage: 'subagent ended: aborted', reasonKind: 'aborted' })
    expect(describeSubagentStop('max-tokens'))
      .toEqual({ level: 'WARNING', statusMessage: 'subagent ended: max-tokens', reasonKind: 'max-tokens' })
    expect(describeSubagentStop('refusal'))
      .toEqual({ level: 'WARNING', statusMessage: 'subagent ended: refusal', reasonKind: 'refusal' })
    expect(describeSubagentStop('error'))
      .toEqual({ level: 'ERROR', statusMessage: 'subagent ended: error', reasonKind: 'error' })
    const custom = 'custom' as SubagentStopReason
    expect(describeSubagentStop(custom))
      .toEqual({ level: 'WARNING', statusMessage: 'subagent ended: custom', reasonKind: 'custom' })
  })

  it('maps token usage to Langfuse usage details without losing totals', () => {
    expect(toUsageDetails({ inputTokens: 10, outputTokens: 5 })).toEqual({ input: 10, output: 5, total: 15 })
    const usage: TokenUsage = {
      inputTokens: 10, outputTokens: 5, reasoningTokens: 3, cacheReadTokens: 2, cacheWriteTokens: 1, totalTokens: 99,
    }
    expect(toUsageDetails(usage)).toEqual({
      input: 10, output: 5, reasoning: 3, cache_read: 2, cache_write: 1, total: 99,
    })
    expect(toUsageDetails({ inputTokens: 1, outputTokens: 2, reasoningTokens: 3, cacheReadTokens: 4, cacheWriteTokens: 5 }))
      .toEqual({ input: 1, output: 2, reasoning: 3, cache_read: 4, cache_write: 5, total: 15 })
  })

  it('describes thrown values', () => {
    expect(describeThrownError(new Error('boom'))).toBe('boom')
    expect(describeThrownError('plain')).toBe('plain')
    expect(describeThrownError({ code: 'X' })).toBe('[object Object]')
  })
})
