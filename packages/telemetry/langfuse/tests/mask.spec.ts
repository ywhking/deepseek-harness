import { describe, expect, it } from 'vitest'
import { createMaskFunction } from '../src/mask.ts'

describe('Langfuse masking and truncation', () => {
  it('returns undefined when no pattern or length limit is configured', () => {
    expect(createMaskFunction({ patterns: [], replacement: '[REDACTED]' })).toBeUndefined()
  })

  it('masks and truncates plain strings', () => {
    const mask = createMaskFunction({ patterns: [/sk-[a-z0-9]+/g], replacement: '[MASKED]', maxChars: 8 })
    expect(mask).toBeDefined()
    expect(mask!({ data: 'key sk-abc123 end' })).toBe('key [MAS...[truncated]')
    expect(mask!({ data: 'short' })).toBe('short')
  })

  it('truncates without patterns when only maxChars is configured', () => {
    const mask = createMaskFunction({ patterns: [], replacement: '[REDACTED]', maxChars: 4 })
    expect(mask).toBeDefined()
    expect(mask!({ data: 'abcdefgh' })).toBe('abcd...[truncated]')
  })

  it('masks and truncates JSON-encoded input/output attributes while keeping valid JSON', () => {
    const mask = createMaskFunction({ patterns: [/sk-[a-z0-9]+/g], replacement: '[MASKED]', maxChars: 10 })
    const data = JSON.stringify({
      role: 'user',
      content: [{ type: 'text', text: 'secret sk-abc123456789 and more' }],
      count: 3,
      enabled: true,
      extra: null,
    })
    const masked = mask!({ data }) as string
    expect(JSON.parse(masked)).toEqual({
      role: 'user',
      content: [{ type: 'text', text: 'secret [MA...[truncated]' }],
      count: 3,
      enabled: true,
      extra: null,
    })
  })

  it('recursively processes decoded metadata objects without mutating the input', () => {
    const mask = createMaskFunction({ patterns: [/secret-\d+/g], replacement: '***' })
    const first = { value: 'secret-123 end' }
    const original = {
      nested: [first, 4, false, null],
      other: 'keep',
    }
    const masked: unknown = mask!({ data: original })
    expect(masked).toEqual({
      nested: [{ value: '*** end' }, 4, false, null],
      other: 'keep',
    })
    expect(first.value).toBe('secret-123 end')
  })

  it('leaves non-JSON strings and primitives unchanged except for masking', () => {
    const mask = createMaskFunction({ patterns: [/abc/g], replacement: 'x' })
    expect(mask!({ data: 'plain abc text' })).toBe('plain x text')
    expect(mask!({ data: 123 })).toBe(123)
    expect(mask!({ data: true })).toBe(true)
    expect(mask!({ data: null })).toBeNull()
    expect(mask!({ data: undefined })).toBeUndefined()
    expect(mask!({ data: { a: undefined } })).toEqual({ a: undefined })
  })

  it('treats replacement text literally and handles invalid JSON-like strings', () => {
    const literal = createMaskFunction({ patterns: [/secret/g], replacement: '$&-$1' })
    expect(literal!({ data: 'a secret here' })).toBe('a $&-$1 here')
    const invalid = createMaskFunction({ patterns: [/abc/g], replacement: 'x' })
    expect(invalid!({ data: '{not json abc' })).toBe('{not json x')
  })

  it('applies multiple patterns globally', () => {
    const mask = createMaskFunction({ patterns: [/token-[a-z]+/g, /mail@[a-z.]+/g], replacement: 'X' })
    expect(mask!({ data: 'token-abc token-def mail@example.com' })).toBe('X X X')
  })
})
