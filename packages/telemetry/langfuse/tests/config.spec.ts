import { Context } from '@deepseek-ai/cordis'
import { describe, expect, it } from 'vitest'
import { ConfigSchema, resolveLangfuseConfig } from '../src/config.ts'
import LangfuseTracing from '../src/index.ts'

describe('Langfuse tracing configuration', () => {
  it('resolves defaults and normalizes trailing slashes on baseUrl', () => {
    expect(resolveLangfuseConfig({ publicKey: 'pk-lf-1', secretKey: 'sk-lf-1', baseUrl: 'https://cloud.langfuse.com/' }))
      .toEqual({
        publicKey: 'pk-lf-1', secretKey: 'sk-lf-1', baseUrl: 'https://cloud.langfuse.com',
        flushAt: 512, flushIntervalSeconds: 5, requestTimeoutSeconds: 5, shutdownTimeoutMillis: 5000,
        maskPatterns: [], maskReplacement: '[REDACTED]', mediaUploadEnabled: false,
      })
  })

  it('compiles mask patterns and preserves optional identity labels', () => {
    const resolved = resolveLangfuseConfig({
      publicKey: 'pk', secretKey: 'sk', maskPatterns: ['sk-[a-z0-9]+'], maxChars: 100,
      environment: 'staging', release: 'v1', userId: 'user-1',
    })
    expect(resolved.maskPatterns[0]!.test('sk-abc')).toBe(true)
    expect(resolved.maxChars).toBe(100)
    expect(resolved.environment).toBe('staging')
    expect(resolved.release).toBe('v1')
    expect(resolved.userId).toBe('user-1')
  })

  it('rejects invalid configuration with field names', () => {
    expect(() => resolveLangfuseConfig({ publicKey: ' ', secretKey: 'sk' })).toThrow(/publicKey/)
    expect(() => resolveLangfuseConfig({ publicKey: 'pk', secretKey: '' })).toThrow(/secretKey/)
    expect(() => resolveLangfuseConfig({ publicKey: 'pk', secretKey: 'sk', baseUrl: 'ftp://host' })).toThrow(/baseUrl/)
    expect(() => resolveLangfuseConfig({ publicKey: 'pk', secretKey: 'sk', baseUrl: 'not a url' })).toThrow(/baseUrl/)
    expect(() => resolveLangfuseConfig({ publicKey: 'pk', secretKey: 'sk', flushAt: 0 })).toThrow(/flushAt/)
    expect(() => resolveLangfuseConfig({ publicKey: 'pk', secretKey: 'sk', flushAt: 1.5 })).toThrow(/flushAt/)
    expect(() => resolveLangfuseConfig({ publicKey: 'pk', secretKey: 'sk', flushIntervalSeconds: 0 })).toThrow(/flushIntervalSeconds/)
    expect(() => resolveLangfuseConfig({ publicKey: 'pk', secretKey: 'sk', requestTimeoutSeconds: Number.NaN })).toThrow(/requestTimeoutSeconds/)
    expect(() => resolveLangfuseConfig({ publicKey: 'pk', secretKey: 'sk', shutdownTimeoutMillis: 1.2 })).toThrow(/shutdownTimeoutMillis/)
    expect(() => resolveLangfuseConfig({ publicKey: 'pk', secretKey: 'sk', shutdownTimeoutMillis: 2_147_483_648 })).toThrow(/shutdownTimeoutMillis/)
    expect(() => resolveLangfuseConfig({ publicKey: 'pk', secretKey: 'sk', maxChars: 0 })).toThrow(/maxChars/)
    expect(() => resolveLangfuseConfig({ publicKey: 'pk', secretKey: 'sk', environment: '  ' })).toThrow(/environment/)
    expect(() => resolveLangfuseConfig({ publicKey: 'pk', secretKey: 'sk', maskPatterns: ['('] })).toThrow(/mask pattern/)
  })

  it('validates required fields through the runtime schema', () => {
    expect(() => ConfigSchema({ secretKey: 'sk' })).toThrow()
    expect(() => ConfigSchema({ publicKey: 'pk' })).toThrow()
    expect(ConfigSchema({ publicKey: 'pk', secretKey: 'sk' }).publicKey).toBe('pk')
  })

  it('mounts as service langfuseTracing and rejects a duplicate mount', async () => {
    const ctx = new Context()
    try {
      await ctx.plugin(LangfuseTracing, { publicKey: 'pk', secretKey: 'sk' })
      expect(ctx.langfuseTracing).toBeInstanceOf(LangfuseTracing)
      await expect(ctx.plugin(LangfuseTracing, { publicKey: 'pk', secretKey: 'sk' }))
        .rejects.toThrow(/langfuseTracing/)
    } finally {
      await ctx.fiber.dispose()
    }
  })
})
