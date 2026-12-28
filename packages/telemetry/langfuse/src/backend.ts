/**
 * Isolated Langfuse OpenTelemetry backend and observation handles.
 * @module @deepseek-ai/dsh-langfuse/backend
 */

import type { SpanContext } from '@opentelemetry/api'
import { resourceFromAttributes } from '@opentelemetry/resources'
import { NodeTracerProvider } from '@opentelemetry/sdk-trace-node'
import { LangfuseSpanProcessor } from '@langfuse/otel'
import {
  LangfuseOtelSpanAttributes,
  setLangfuseTracerProvider,
  startObservation,
  type LangfuseObservationAttributes,
} from '@langfuse/tracing'
import { APP_IDENTITY } from '@deepseek-ai/dsh-llm'
import type { ResolvedConfig } from './config.ts'
import { createMaskFunction } from './mask.ts'

/** Identity attributes shared by every observation in one trace. */
export interface TraceIdentity {
  readonly sessionId?: string
  readonly userId?: string
  readonly traceName: string
}

/** Minimal observation surface used by the trace controller. */
export interface ObservationHandle {
  readonly id: string
  readonly traceId: string
  readonly spanContext: SpanContext
  update(attributes: LangfuseObservationAttributes): void
  end(endTime?: Date): void
}

/** Observation types this plugin creates. */
export type TracedObservationType = 'agent' | 'generation' | 'tool'

/** One observation start request with explicit parent context and trace identity. */
export interface StartObservationRequest {
  readonly name: string
  readonly asType: TracedObservationType
  readonly attributes?: LangfuseObservationAttributes
  readonly parentSpanContext?: SpanContext
  readonly startTime?: Date
  readonly identity: TraceIdentity
  readonly isRoot: boolean
}

/** Backend abstraction owned by the trace controller. */
export interface TracingBackend {
  start(request: StartObservationRequest): ObservationHandle
  shutdown(deadlineMillis: number): Promise<void>
}

let activeProviderOwner: symbol | undefined

/**
 * Real Langfuse backend using an isolated tracer provider.
 */
export class LangfuseBackend implements TracingBackend {
  private readonly provider: NodeTracerProvider
  private readonly owner: symbol
  private readonly logger: { warn(message: string): void }

  /**
   * Create the isolated provider and Langfuse span processor.
   * @param config - resolved plugin configuration.
   * @param logger - warning sink for shutdown timeouts and cleanup failures.
   */
  constructor(config: ResolvedConfig, logger: { warn(message: string): void }) {
    this.logger = logger
    if (activeProviderOwner !== undefined) {
      throw new Error('langfuse tracing: another langfuseTracing instance already owns the process-wide Langfuse provider')
    }
    const mask = createMaskFunction({
      patterns: config.maskPatterns,
      replacement: config.maskReplacement,
      ...config.maxChars === undefined ? {} : { maxChars: config.maxChars },
    })
    const processor = new LangfuseSpanProcessor({
      publicKey: config.publicKey,
      secretKey: config.secretKey,
      baseUrl: config.baseUrl,
      flushAt: config.flushAt,
      flushInterval: config.flushIntervalSeconds,
      timeout: config.requestTimeoutSeconds,
      compression: 'gzip',
      mediaUploadEnabled: config.mediaUploadEnabled,
      ...config.environment === undefined ? {} : { environment: config.environment },
      ...config.release === undefined ? {} : { release: config.release },
      ...mask === undefined ? {} : { mask },
    })
    const provider = new NodeTracerProvider({
      resource: resourceFromAttributes({
        'service.name': APP_IDENTITY.product,
        'service.version': APP_IDENTITY.version,
      }),
      spanProcessors: [processor],
    })
    const owner = Symbol('langfuse-provider-owner')
    activeProviderOwner = owner
    this.owner = owner
    this.provider = provider
    setLangfuseTracerProvider(provider)
  }

  /**
   * Start one observation, attach trace attributes, and return its handle.
   * @param request - observation name/type, parent context, attributes, and identity.
   * @returns handle for updates and ending the observation.
   */
  start(request: StartObservationRequest): ObservationHandle {
    const options = {
      ...request.parentSpanContext === undefined ? {} : { parentSpanContext: request.parentSpanContext },
      ...request.startTime === undefined ? {} : { startTime: request.startTime },
    }
    const attributes = request.attributes ?? {}
    const observation = request.asType === 'generation'
      ? startObservation(request.name, attributes, { ...options, asType: 'generation' })
      : request.asType === 'tool'
        ? startObservation(request.name, attributes, { ...options, asType: 'tool' })
        : startObservation(request.name, attributes, { ...options, asType: 'agent' })
    const otelSpan = observation.otelSpan
    if (request.identity.sessionId !== undefined) {
      otelSpan.setAttribute(LangfuseOtelSpanAttributes.TRACE_SESSION_ID, request.identity.sessionId)
    }
    if (request.identity.userId !== undefined) {
      otelSpan.setAttribute(LangfuseOtelSpanAttributes.TRACE_USER_ID, request.identity.userId)
    }
    otelSpan.setAttribute(LangfuseOtelSpanAttributes.TRACE_NAME, request.identity.traceName)
    if (!request.isRoot) otelSpan.setAttribute(LangfuseOtelSpanAttributes.IS_APP_ROOT, false)
    const spanContext = otelSpan.spanContext()
    return {
      id: spanContext.spanId,
      traceId: spanContext.traceId,
      spanContext,
      update(updated) {
        observation.update(updated)
      },
      end(endTime) {
        observation.end(endTime)
      },
    }
  }

  /**
   * Flush and shut down the provider within the deadline, then clear the isolated provider slot.
   * @param deadlineMillis - maximum time to wait for provider shutdown.
   * @returns resolves after shutdown or deadline expiry; never rejects.
   */
  async shutdown(deadlineMillis: number): Promise<void> {
    /* v8 ignore next 3 -- provider shutdown rejects only on transport teardown failures; warning is best-effort */
    const shutdownPromise = this.provider.shutdown().catch((error: unknown) => {
      this.logger.warn(`langfuse tracing: provider shutdown failed: ${String(error)}`)
    })
    const deadline = Promise.withResolvers<void>()
    const timer = setTimeout(() => {
      this.logger.warn(`langfuse tracing: shutdown deadline of ${deadlineMillis}ms exceeded; pending spans may be lost`)
      deadline.resolve()
    }, deadlineMillis)
    try {
      await Promise.race([shutdownPromise, deadline.promise])
    } finally {
      clearTimeout(timer)
      if (activeProviderOwner === this.owner) {
        activeProviderOwner = undefined
        setLangfuseTracerProvider(null)
      }
    }
  }
}
