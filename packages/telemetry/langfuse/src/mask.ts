/**
 * Redaction and length limiting for captured Langfuse observation data.
 * @module @deepseek-ai/dsh-langfuse/mask
 */

import type { MaskFunction } from '@langfuse/otel'

const TRUNCATION_MARKER = '...[truncated]'

/** Patterns, replacement, and optional length limit for captured content. */
export interface RedactionOptions {
  readonly patterns: readonly RegExp[]
  readonly replacement: string
  readonly maxChars?: number
}

function processString(value: string, options: RedactionOptions): string {
  let result = value
  for (const pattern of options.patterns) result = result.replace(pattern, () => options.replacement)
  if (options.maxChars !== undefined && result.length > options.maxChars) {
    return result.slice(0, options.maxChars) + TRUNCATION_MARKER
  }
  return result
}

function processValue(value: unknown, options: RedactionOptions): unknown {
  if (typeof value === 'string') return processString(value, options)
  if (Array.isArray(value)) return value.map(item => processValue(item, options))
  if (typeof value === 'object' && value !== null) {
    const result: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value)) result[key] = processValue(item, options)
    return result
  }
  return value
}

/**
 * Build the Langfuse span-processor mask hook for the configured patterns and length limit.
 * @param options - compiled pattern list, replacement text, and optional per-string limit.
 * @returns mask function, or undefined when nothing needs masking or truncation.
 */
export function createMaskFunction(options: RedactionOptions): MaskFunction | undefined {
  if (options.patterns.length === 0 && options.maxChars === undefined) return undefined
  return ({ data }) => {
    if (typeof data === 'string') {
      const trimmed = data.trimStart()
      if (trimmed.startsWith('{') || trimmed.startsWith('[') || trimmed.startsWith('"')) {
        let parsed: unknown
        try {
          parsed = JSON.parse(data)
        } catch (_notJson) {
          // Plain text that merely begins with a JSON delimiter is processed as a string.
          return processString(data, options)
        }
        return JSON.stringify(processValue(parsed, options))
      }
      return processString(data, options)
    }
    return processValue(data, options)
  }
}
