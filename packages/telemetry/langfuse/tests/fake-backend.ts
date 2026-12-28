import type { SpanContext } from '@opentelemetry/api'
import type { LangfuseObservationAttributes } from '@langfuse/tracing'
import type {
  ObservationHandle,
  StartObservationRequest,
  TracingBackend,
  TracedObservationType,
} from '../src/backend.ts'

/** Recorded observation activity for controller assertions. */
export interface RecordedObservation {
  readonly request: StartObservationRequest
  readonly handle: ObservationHandle
  readonly updates: LangfuseObservationAttributes[]
  endTime?: Date | undefined
  ended: boolean
  endCalls: number
}

/** Deterministic in-memory backend with optional failure injection. */
export class FakeTracingBackend implements TracingBackend {
  readonly observations: RecordedObservation[] = []
  readonly shutdownCalls: number[] = []
  throwOnStart = false
  throwOnUpdate = false
  throwOnEnd = false

  start(request: StartObservationRequest): ObservationHandle {
    if (this.throwOnStart) throw new Error('fake start failure')
    const names = new Map<string, string>()
    for (const existing of this.observations) {
      names.set(existing.handle.id, existing.handle.traceId)
    }
    const parentTrace = request.parentSpanContext === undefined
      ? undefined
      : names.get(request.parentSpanContext.spanId)
    const sequence = this.observations.length + 1
    const traceId = request.parentSpanContext?.traceId ?? parentTrace ?? `trace-${sequence}`
    const spanId = `obs-${sequence}`
    const spanContext: SpanContext = { traceId, spanId, traceFlags: 1 }
    const state = {
      updates: [] as LangfuseObservationAttributes[],
      ended: false,
      endCalls: 0,
      endTime: undefined as Date | undefined,
    }
    const handle: ObservationHandle = {
      id: spanId,
      traceId,
      spanContext,
      update: (attributes) => {
        if (this.throwOnUpdate) throw new Error('fake update failure')
        state.updates.push(attributes)
      },
      end: (endTime) => {
        if (this.throwOnEnd) throw new Error('fake end failure')
        state.ended = true
        state.endCalls += 1
        if (endTime !== undefined) state.endTime = endTime
      },
    }
    const record: RecordedObservation = {
      request,
      handle,
      updates: state.updates,
      get ended() { return state.ended },
      get endCalls() { return state.endCalls },
      get endTime() { return state.endTime },
    }
    this.observations.push(record)
    return handle
  }

  shutdown(deadlineMillis: number): Promise<void> {
    this.shutdownCalls.push(deadlineMillis)
    return Promise.resolve()
  }

  started(name: string): RecordedObservation[] {
    return this.observations.filter(record => record.request.name === name)
  }

  find(name: string, type?: TracedObservationType): RecordedObservation {
    const found = this.observations.find(record =>
      record.request.name === name && (type === undefined || record.request.asType === type))
    if (found === undefined) throw new Error(`observation ${name}${type === undefined ? '' : ` (${type})`} not found`)
    return found
  }
}
