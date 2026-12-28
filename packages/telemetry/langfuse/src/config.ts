/**
 * Langfuse tracing configuration schema and resolution.
 * @module @deepseek-ai/dsh-langfuse/config
 */

import z from '@deepseek-ai/schemastery'

/** Plugin configuration fields validated by Cordis before the service starts. */
export interface Config {
  /** Langfuse project public key; required and non-empty. */
  publicKey: string
  /** Langfuse project secret key; required and non-empty. */
  secretKey: string
  /** Langfuse or self-hosted v4 base URL; defaults to `https://cloud.langfuse.com`. */
  baseUrl?: string
  /** Langfuse environment label; omitted when unset. */
  environment?: string
  /** Langfuse release label; omitted when unset. */
  release?: string
  /** Value attached as Langfuse `user.id` on observations when set. */
  userId?: string
  /** Maximum spans per export batch; defaults to 512. */
  flushAt?: number
  /** Delay before exporting a partial batch in seconds; defaults to 5. */
  flushIntervalSeconds?: number
  /** Exporter HTTP timeout in seconds; defaults to 5. */
  requestTimeoutSeconds?: number
  /** Outer deadline in milliseconds for draining queued spans during disposal; defaults to 5000. */
  shutdownTimeoutMillis?: number
  /** Regular-expression sources applied to strings in captured input, output, and metadata. */
  maskPatterns?: string[]
  /** Replacement text for matches of `maskPatterns`; defaults to `[REDACTED]`. */
  maskReplacement?: string
  /** Optional per-string length limit on captured content; omission keeps full strings. */
  maxChars?: number
  /** Whether the Langfuse processor may extract and upload base64 media; defaults to false. */
  mediaUploadEnabled?: boolean
}

/** Validated, defaulted configuration consumed by the backend and controller. */
export interface ResolvedConfig {
  readonly publicKey: string
  readonly secretKey: string
  readonly baseUrl: string
  readonly environment?: string
  readonly release?: string
  readonly userId?: string
  readonly flushAt: number
  readonly flushIntervalSeconds: number
  readonly requestTimeoutSeconds: number
  readonly shutdownTimeoutMillis: number
  readonly maskPatterns: readonly RegExp[]
  readonly maskReplacement: string
  readonly maxChars?: number
  readonly mediaUploadEnabled: boolean
}

/** Schemastery runtime schema for {@link Config}. */
export const ConfigSchema: z<Partial<Config>, Config> = z.object({
  publicKey: z.string().min(1).required(),
  secretKey: z.string().min(1).required(),
  baseUrl: z.string().default('https://cloud.langfuse.com'),
  environment: z.string(),
  release: z.string(),
  userId: z.string(),
  flushAt: z.number().step(1).min(1).default(512),
  flushIntervalSeconds: z.number().min(Number.MIN_VALUE).default(5),
  requestTimeoutSeconds: z.number().min(Number.MIN_VALUE).default(5),
  shutdownTimeoutMillis: z.number().step(1).min(1).max(2_147_483_647).default(5000),
  maskPatterns: z.array(z.string()).default([]),
  maskReplacement: z.string().default('[REDACTED]'),
  maxChars: z.number().step(1).min(1),
  mediaUploadEnabled: z.boolean().default(false),
})

function nonBlank(name: string, value: string): string {
  if (value.trim().length === 0) throw new Error(`langfuse tracing: ${name} must be a non-empty string`)
  return value
}

function positiveNumber(name: string, value: number): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`langfuse tracing: ${name} must be a positive finite number`)
  return value
}

function positiveInteger(name: string, value: number): number {
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`langfuse tracing: ${name} must be a positive safe integer`)
  return value
}

/**
 * Validate, normalize, and compile one plugin configuration.
 * @param config - schema-validated configuration from Cordis or a direct caller.
 * @returns resolved configuration with compiled mask patterns.
 * @throws Error naming the invalid field or mask pattern.
 */
export function resolveLangfuseConfig(config: Config): ResolvedConfig {
  const publicKey = nonBlank('publicKey', config.publicKey)
  const secretKey = nonBlank('secretKey', config.secretKey)
  let parsedBase: URL
  try {
    parsedBase = new URL(config.baseUrl ?? 'https://cloud.langfuse.com')
  } catch (cause) {
    throw new Error('langfuse tracing: baseUrl must be a valid HTTP(S) URL', { cause })
  }
  if (parsedBase.protocol !== 'http:' && parsedBase.protocol !== 'https:') {
    throw new Error('langfuse tracing: baseUrl must be a valid HTTP(S) URL')
  }
  const baseUrl = (config.baseUrl ?? 'https://cloud.langfuse.com').replace(/\/+$/u, '')
  const environment = config.environment === undefined ? undefined : nonBlank('environment', config.environment)
  const release = config.release === undefined ? undefined : nonBlank('release', config.release)
  const userId = config.userId === undefined ? undefined : nonBlank('userId', config.userId)
  const flushAt = positiveInteger('flushAt', config.flushAt ?? 512)
  const flushIntervalSeconds = positiveNumber('flushIntervalSeconds', config.flushIntervalSeconds ?? 5)
  const requestTimeoutSeconds = positiveNumber('requestTimeoutSeconds', config.requestTimeoutSeconds ?? 5)
  const shutdownTimeoutMillis = positiveInteger('shutdownTimeoutMillis', config.shutdownTimeoutMillis ?? 5000)
  if (shutdownTimeoutMillis > 2_147_483_647) {
    throw new Error('langfuse tracing: shutdownTimeoutMillis must be at most 2147483647')
  }
  const maxChars = config.maxChars === undefined ? undefined : positiveInteger('maxChars', config.maxChars)
  const maskPatterns: RegExp[] = []
  for (const source of config.maskPatterns ?? []) {
    try {
      maskPatterns.push(new RegExp(source, 'g'))
    } catch (error) {
      throw new Error(`langfuse tracing: invalid mask pattern ${JSON.stringify(source)}: ${String(error)}`)
    }
  }
  return {
    publicKey,
    secretKey,
    baseUrl,
    ...environment === undefined ? {} : { environment },
    ...release === undefined ? {} : { release },
    ...userId === undefined ? {} : { userId },
    flushAt,
    flushIntervalSeconds,
    requestTimeoutSeconds,
    shutdownTimeoutMillis,
    maskPatterns,
    maskReplacement: config.maskReplacement ?? '[REDACTED]',
    ...maxChars === undefined ? {} : { maxChars },
    mediaUploadEnabled: config.mediaUploadEnabled ?? false,
  }
}
