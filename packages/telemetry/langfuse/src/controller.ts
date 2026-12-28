/**
 * Event-driven trace controller mapping harness events to Langfuse observations.
 * @module @deepseek-ai/dsh-langfuse/controller
 */

import { AsyncLocalStorage } from 'node:async_hooks'
import { BlockAssembler, type GenerateOptions, type StreamChunk, type ToolCallId } from '@deepseek-ai/dsh-llm'
import type { Session, SessionEvent, SessionHeader, SessionId, ToolResultMessage, UserMessage } from '@deepseek-ai/dsh-session'
import type { SubagentRunEndInfo, SubagentRunId, SubagentRunInfo } from '@deepseek-ai/dsh-subagent'
import type { ToolDispatchExecution, ToolExecution, ToolExecutionResult, ToolExecutionToken } from '@deepseek-ai/dsh-tools'
import type { LangfuseObservationAttributes, ObservationLevel } from '@langfuse/tracing'
import type { ObservationHandle, TraceIdentity, TracingBackend } from './backend.ts'
import { formatAssistantMessage, formatRequestMessages, formatToolResultContent, formatUserMessage } from './format.ts'
import { LineageTracker } from './lineage.ts'
import { describeFinish, describeSubagentStop, describeThrownError, describeTurnEnd, toUsageDetails } from './mapping.ts'

/** Options for constructing the trace controller. */
export interface TraceControllerOptions {
  readonly backend: TracingBackend
  readonly userId?: string
  readonly log: (message: string) => void
  readonly currentSession?: () => SessionId | undefined
}

interface PendingToolCall {
  readonly callId: ToolCallId
  readonly name: string
  readonly arguments: string
  readonly turn: number
  readonly step: number
  readonly startTime: number
  readonly parentRoot: ObservationHandle
  readonly identity: TraceIdentity
  readonly sessionId: SessionId
  suppressed: boolean
}

interface SubagentCorrelation {
  readonly info: SubagentRunInfo
  readonly parentTurn?: { readonly root: ObservationHandle; readonly identity: TraceIdentity }
  readonly pendingCall?: PendingToolCall
  readonly input: unknown
  readonly startedAt: number
  fresh: boolean
  observation?: ObservationHandle
}

interface ToolExecutionContext {
  readonly sessionId: SessionId
  readonly callId: ToolCallId
  readonly arguments: unknown
  readonly catalogedChildren: Set<SessionId>
  readonly activations: Map<SessionId, SubagentCorrelation>
}

interface PendingInnerTool {
  readonly token: ToolExecutionToken
  readonly callId: ToolCallId
  readonly rootCallId: ToolCallId
  readonly name: string
  readonly arguments: unknown
  readonly parentToken: ToolExecutionToken
  readonly startTime: number
}

interface CompletedInnerTool extends PendingInnerTool {
  readonly endTime: number
  readonly result: ToolExecutionResult
}

interface OpenGeneration {
  readonly handle: ObservationHandle
  readonly sessionId: SessionId | undefined
  closed: boolean
}

interface StepState {
  readonly step: number
  conversationAttempts: number
}

interface TurnRoot {
  readonly root: ObservationHandle
  readonly identity: TraceIdentity
}

interface TurnState {
  readonly turn: number
  readonly startTime: number
  active?: TurnRoot
  firstStep?: number
  step: StepState | undefined
  readonly inputMessages: UserMessage[]
  readonly pendingTools: Map<ToolCallId, PendingToolCall>
}

interface SessionState {
  readonly sessionId: SessionId
  readonly header: SessionHeader
  turn: TurnState | undefined
  readonly innerPending: Map<ToolExecutionToken, PendingInnerTool>
  readonly innerCompleted: Map<ToolCallId, CompletedInnerTool[]>
}

interface TurnMetadataInput {
  readonly turn: number
  readonly sessionId: SessionId
  readonly lineage: ReturnType<LineageTracker['resolve']>
  readonly header: SessionHeader
}

function turnMetadata(input: TurnMetadataInput): Record<string, unknown> {
  const { turn, sessionId, lineage, header } = input
  return {
    turn,
    session_id: String(sessionId),
    agent_name: lineage.agentName,
    ...lineage.parentSessionId === undefined ? {} : { parent_session_id: String(lineage.parentSessionId) },
    ...lineage.origin === undefined ? {} : { origin: lineage.origin },
    ...lineage.delegationDepth === undefined ? {} : { delegation_depth: lineage.delegationDepth },
    ...lineage.agentPath === undefined ? {} : { agent_path: lineage.agentPath },
    ...header.agentPreset === undefined ? {} : { agent_preset: header.agentPreset },
    ...header.cwd === undefined ? {} : { cwd: header.cwd },
  }
}

function requestPurpose(options: { readonly purpose?: unknown }): string | undefined {
  const purpose = options.purpose
  return typeof purpose === 'string' && purpose.length > 0 ? purpose : undefined
}

/**
 * Maps Session, model-stream, tool, and subagent activity to Langfuse observations.
 */
export class TraceController {
  private readonly backend: TracingBackend
  private readonly lineage = new LineageTracker()
  private readonly sessions = new Map<SessionId, SessionState>()
  private readonly activations = new Map<SessionId, SubagentCorrelation>()
  private readonly externalActivations = new Map<SubagentRunId, SubagentCorrelation>()
  private readonly openGenerations = new Set<OpenGeneration>()
  private readonly openExternal = new Map<ObservationHandle, SessionId>()
  private readonly toolContext = new AsyncLocalStorage<ToolExecutionContext>()
  private readonly log: (message: string) => void
  private readonly userId: string | undefined
  private readonly currentSession: (() => SessionId | undefined) | undefined
  private disposed = false

  /**
   * @param options - backend, identity, and containment hooks.
   */
  constructor(options: TraceControllerOptions) {
    this.backend = options.backend
    this.userId = options.userId
    this.log = options.log
    this.currentSession = options.currentSession
  }

  private contained(label: string, action: () => void): void {
    try {
      action()
    } catch (error) {
      this.log(`langfuse tracing: ${label}: ${describeThrownError(error)}`)
    }
  }

  private parseArguments(raw: string): unknown {
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch (_invalidJson) {
      return raw
    }
    return parsed
  }

  private materializeInnerTools(state: SessionState, pending: PendingToolCall, rootObservation: ObservationHandle): void {
    const records = state.innerCompleted.get(pending.callId)
    if (records === undefined || records.length === 0) return
    state.innerCompleted.delete(pending.callId)
    const sorted = [...records].sort((a, b) => a.startTime - b.startTime)
    const byToken = new Map(sorted.map(record => [record.token, record]))
    const handles = new Map<ToolExecutionToken, ObservationHandle>()
    const created = new Set<ToolExecutionToken>()
    const create = (record: CompletedInnerTool): void => {
      if (created.has(record.token)) return
      const parentRecord = byToken.get(record.parentToken)
      if (parentRecord !== undefined) create(parentRecord)
      const parent = handles.get(record.parentToken) ?? rootObservation
      const output = formatToolResultContent(record.result.content)
      const isError = record.result.isError
      const failure = isError ? record.result.error : undefined
      const info = failure?.info
      const metadata: Record<string, unknown> = {
        call_id: String(record.callId),
        session_id: String(pending.sessionId),
        turn: pending.turn,
        step: pending.step,
        ...info === undefined ? {} : {
          error_name: info.name,
          error_code: info.code,
          ...info.reason === undefined ? {} : { error_reason: info.reason },
        },
      }
      const observation = this.backend.start({
        name: record.name,
        asType: 'tool',
        isRoot: false,
        identity: pending.identity,
        parentSpanContext: parent.spanContext,
        startTime: new Date(record.startTime),
        attributes: {
          input: record.arguments,
          output,
          level: isError ? 'ERROR' : 'DEFAULT',
          ...failure === undefined ? {} : { statusMessage: failure.message },
          metadata,
        },
      })
      observation.end(new Date(record.endTime))
      handles.set(record.token, observation)
      created.add(record.token)
    }
    for (const record of sorted) create(record)
  }

  private materializeTool(
    state: SessionState,
    pending: PendingToolCall,
    message: ToolResultMessage,
    error: { name: string; code: string; reason?: string } | undefined,
    endTime: number,
  ): void {
    const output = formatToolResultContent(message.content)
    const isError = message.isError
    const statusMessage = isError ? error?.reason ?? output : undefined
    const metadata: Record<string, unknown> = {
      call_id: String(pending.callId),
      session_id: String(pending.sessionId),
      turn: pending.turn,
      step: pending.step,
      ...error === undefined ? {} : {
        error_name: error.name,
        error_code: error.code,
        ...error.reason === undefined ? {} : { error_reason: error.reason },
      },
    }
    const observation = this.backend.start({
      name: pending.name,
      asType: 'tool',
      isRoot: false,
      identity: pending.identity,
      parentSpanContext: pending.parentRoot.spanContext,
      startTime: new Date(pending.startTime),
      attributes: {
        input: this.parseArguments(pending.arguments),
        output,
        level: isError ? 'ERROR' : 'DEFAULT',
        ...statusMessage === undefined ? {} : { statusMessage },
        metadata,
      },
    })
    this.materializeInnerTools(state, pending, observation)
    observation.end(new Date(endTime))
  }

  private closePendingTools(
    state: SessionState,
    turn: TurnState,
    statusMessage: string,
    endTime: number,
  ): void {
    const pending = [...turn.pendingTools.values()]
    turn.pendingTools.clear()
    for (const call of pending) {
      if (call.suppressed) {
        state.innerCompleted.delete(call.callId)
        continue
      }
      this.contained('tool close', () => {
        const observation = this.backend.start({
          name: call.name,
          asType: 'tool',
          isRoot: false,
          identity: call.identity,
          parentSpanContext: call.parentRoot.spanContext,
          startTime: new Date(call.startTime),
          attributes: {
            input: this.parseArguments(call.arguments),
            level: 'ERROR',
            statusMessage,
            metadata: {
              call_id: String(call.callId),
              session_id: String(call.sessionId),
              turn: call.turn,
              step: call.step,
            },
          },
        })
        this.materializeInnerTools(state, call, observation)
        observation.end(new Date(endTime))
      })
    }
  }

  private identityFor(lineage: ReturnType<LineageTracker['resolve']>, traceName: string): TraceIdentity {
    return {
      sessionId: lineage.langfuseSessionId,
      ...this.userId === undefined ? {} : { userId: this.userId },
      traceName,
    }
  }

  private emitTurnEnd(
    state: SessionState,
    turn: TurnState,
    level: ObservationLevel,
    statusMessage: string | undefined,
    metadata?: Record<string, unknown>,
    endTime?: Date,
  ): void {
    try {
      const active = this.activateTurn(state, turn)
      active.root.update({
        level,
        ...statusMessage === undefined ? {} : { statusMessage },
        ...metadata === undefined ? {} : { metadata },
      })
      active.root.end(endTime)
    } finally {
      state.turn = undefined
      state.innerPending.clear()
      state.innerCompleted.clear()
    }
  }

  private activateTurn(state: SessionState, turn: TurnState): TurnRoot {
    if (turn.active !== undefined) return turn.active
    const lineage = this.lineage.resolve(state.sessionId)
    const activation = this.activations.get(state.sessionId)
    const parentTurn = activation?.parentTurn
    const identity = parentTurn === undefined ? this.identityFor(lineage, lineage.turnName) : parentTurn.identity
    const metadata = {
      ...turnMetadata({ turn: turn.turn, sessionId: state.sessionId, lineage, header: state.header }),
      ...activation === undefined ? {} : {
        subagent_run_id: String(activation.info.runId),
        subagent_provider: activation.info.provider,
        subagent_local: activation.info.local,
      },
    }
    const root = this.backend.start({
      name: lineage.turnName,
      asType: 'agent',
      isRoot: parentTurn === undefined,
      identity,
      ...parentTurn === undefined ? {} : { parentSpanContext: parentTurn.root.spanContext },
      startTime: new Date(turn.startTime),
      attributes: { metadata },
    })
    const active = { root, identity }
    turn.active = active
    return active
  }

  private handleTurnStart(state: SessionState, turn: number, time: number): void {
    const lineage = this.lineage.resolve(state.sessionId)
    const next: TurnState = {
      turn,
      startTime: time,
      step: undefined,
      inputMessages: [],
      pendingTools: new Map(),
    }
    state.turn = next
    if (lineage.origin === 'subagent' && !this.lineage.hasCatalogName(state.sessionId)) return
    this.activateTurn(state, next)
  }

  private ensureExternalObservation(correlation: SubagentCorrelation, childPath: string | undefined): ObservationHandle {
    if (correlation.observation !== undefined) return correlation.observation
    const info = correlation.info
    const parentState = this.sessions.get(info.parentSessionId)
    const parentLineage = parentState === undefined ? undefined : this.lineage.resolve(parentState.sessionId)
    const name = childPath === undefined ? 'subagent-run' : `subagent-run:${childPath}`
    const parentTurn = correlation.parentTurn
    const identity: TraceIdentity = parentTurn?.identity ?? {
      ...parentLineage === undefined ? {} : { sessionId: parentLineage.langfuseSessionId },
      ...this.userId === undefined ? {} : { userId: this.userId },
      traceName: name,
    }
    const pathParts = childPath?.split('/')
    const agentName = pathParts === undefined ? undefined : pathParts[pathParts.length - 1]
    const metadata: Record<string, unknown> = {
      session_id: String(correlation.pendingCall?.sessionId ?? info.parentSessionId),
      parent_session_id: String(info.parentSessionId),
      ...childPath === undefined ? {} : { agent_path: childPath },
      ...agentName === undefined ? {} : { agent_name: agentName },
      subagent_run_id: String(info.runId),
      subagent_provider: info.provider,
      subagent_local: false,
    }
    const observation = this.backend.start({
      name,
      asType: 'agent',
      isRoot: parentTurn === undefined,
      identity,
      ...parentTurn === undefined ? {} : { parentSpanContext: parentTurn.root.spanContext },
      startTime: new Date(correlation.startedAt),
      attributes: {
        ...correlation.input === undefined ? {} : { input: correlation.input },
        metadata,
      },
    })
    correlation.observation = observation
    this.openExternal.set(observation, info.parentSessionId)
    return observation
  }

  private handleSubagentStart(info: SubagentRunInfo): void {
    const parentState = this.sessions.get(info.parentSessionId)
    const parentTurn = parentState?.turn
    const parentActive = parentState !== undefined && parentTurn !== undefined
      ? this.activateTurn(parentState, parentTurn)
      : undefined
    const store = this.toolContext.getStore()
    const pendingCall = store !== undefined && store.sessionId === info.parentSessionId && parentTurn !== undefined
      ? parentTurn.pendingTools.get(store.callId)
      : undefined
    const input = pendingCall !== undefined
      ? this.parseArguments(pendingCall.arguments)
      : store !== undefined && store.sessionId === info.parentSessionId
        ? store.arguments
        : undefined
    const correlation: SubagentCorrelation = {
      info,
      ...parentActive === undefined ? {} : { parentTurn: { root: parentActive.root, identity: parentActive.identity } },
      ...pendingCall === undefined ? {} : { pendingCall },
      input,
      startedAt: Date.now(),
      fresh: false,
    }
    this.activations.set(info.id, correlation)
    if (!info.local) this.externalActivations.set(info.runId, correlation)
    if (store !== undefined && store.sessionId === info.parentSessionId) {
      store.activations.set(info.id, correlation)
      if (store.catalogedChildren.has(info.id)) {
        correlation.fresh = true
        if (pendingCall !== undefined) pendingCall.suppressed = true
      }
    }
    if (!info.local && store !== undefined && store.catalogedChildren.has(info.id)) {
      this.ensureExternalObservation(correlation, this.lineage.childPath(info.parentSessionId, info.id))
    }
  }

  private handleSubagentEnd(info: SubagentRunEndInfo): void {
    if (info.local) {
      const activation = this.activations.get(info.id)
      if (activation?.info.runId === info.runId) this.activations.delete(info.id)
      return
    }
    const correlation = this.externalActivations.get(info.runId)
    if (correlation === undefined) return
    this.externalActivations.delete(info.runId)
    if (this.activations.get(info.id) === correlation) this.activations.delete(info.id)
    const observation = this.ensureExternalObservation(
      correlation, this.lineage.childPath(info.parentSessionId, info.id),
    )
    this.openExternal.delete(observation)
    const descriptor = describeSubagentStop(info.stopReason)
    const formatted = info.lastAssistantMessage === undefined
      ? undefined
      : formatAssistantMessage(info.lastAssistantMessage)
    observation.update({
      level: descriptor.level,
      ...descriptor.statusMessage === undefined ? {} : { statusMessage: descriptor.statusMessage },
      ...formatted === undefined ? {} : { output: [formatted] },
      metadata: { subagent_stop_reason: info.stopReason },
    })
    observation.end()
    this.lineage.removeCatalogChild(info.id)
  }

  private handleSessionEvent(session: Session, event: SessionEvent): void {
    const state = this.sessions.get(session.id)
    if (state === undefined) return
    switch (event.type) {
      case 'subagent/catalog': {
        this.lineage.registerCatalogChild(
          session.id,
          event.data.childId,
          'name' in event.data ? event.data.name : undefined,
        )
        const store = this.toolContext.getStore()
        const activation = (store !== undefined && store.sessionId === session.id
          ? store.activations.get(event.data.childId)
          : undefined) ?? this.activations.get(event.data.childId)
        if (store !== undefined && store.sessionId === session.id) {
          store.catalogedChildren.add(event.data.childId)
          if (activation !== undefined) {
            activation.fresh = true
            if (activation.pendingCall !== undefined) activation.pendingCall.suppressed = true
          }
        }
        const childState = this.sessions.get(event.data.childId)
        if (childState?.turn !== undefined) this.activateTurn(childState, childState.turn)
        if (activation !== undefined && !activation.info.local) {
          this.ensureExternalObservation(activation, this.lineage.childPath(session.id, event.data.childId))
        }
        return
      }
      case 'turn/start':
        this.handleTurnStart(state, event.data.turn, event.time)
        return
      case 'step/start': {
        const turn = state.turn
        if (turn === undefined || turn.turn !== event.data.turn) return
        this.activateTurn(state, turn)
        turn.firstStep ??= event.data.step
        turn.step = { step: event.data.step, conversationAttempts: 0 }
        return
      }
      case 'step/end': {
        const turn = state.turn
        if (turn === undefined || turn.step?.step !== event.data.step) return
        turn.step = undefined
        return
      }
      case 'user/message': {
        const turn = state.turn
        if (turn === undefined || turn.step === undefined || turn.step.step !== turn.firstStep) return
        const sourceKind: string = event.data.source.kind
        if (sourceKind === 'runtime-context') return
        const active = this.activateTurn(state, turn)
        turn.inputMessages.push(event.data)
        active.root.update({ input: turn.inputMessages.map(formatUserMessage) })
        return
      }
      case 'assistant/message': {
        const turn = state.turn
        if (turn === undefined || turn.turn !== event.data.turn) return
        const formatted = formatAssistantMessage(event.data.message.content)
        if (formatted !== undefined) this.activateTurn(state, turn).root.update({ output: [formatted] })
        return
      }
      case 'tool/call': {
        const turn = state.turn
        if (turn === undefined || turn.turn !== event.data.turn) return
        const active = this.activateTurn(state, turn)
        turn.pendingTools.set(event.data.callId, {
          callId: event.data.callId,
          name: event.data.name,
          arguments: event.data.arguments,
          turn: event.data.turn,
          step: event.data.step,
          startTime: event.time,
          parentRoot: active.root,
          identity: active.identity,
          sessionId: state.sessionId,
          suppressed: false,
        })
        return
      }
      case 'tool/result': {
        const turn = state.turn
        if (turn === undefined || turn.turn !== event.data.turn) return
        const callId = event.data.message.toolCallId
        const pending = turn.pendingTools.get(callId)
        if (pending === undefined) return
        turn.pendingTools.delete(callId)
        if (pending.suppressed) {
          state.innerCompleted.delete(pending.callId)
          return
        }
        this.materializeTool(state, pending, event.data.message, event.data.error, event.time)
        return
      }
      case 'turn/end': {
        const turn = state.turn
        if (turn === undefined || turn.turn !== event.data.turn) return
        this.closePendingTools(state, turn, 'tool result missing (turn ended)', event.time)
        const descriptor = describeTurnEnd(event.data.reason)
        const errorCode = event.data.reason.kind === 'error' ? event.data.reason.error.code : undefined
        this.emitTurnEnd(
          state,
          turn,
          descriptor.level,
          descriptor.statusMessage,
          {
            turn_end_reason: descriptor.reasonKind,
            ...errorCode === undefined ? {} : { error_code: errorCode },
          },
          new Date(event.time),
        )
        return
      }
      default:
        return
    }
  }

  private generationName(options: GenerateOptions): string {
    const purpose = requestPurpose(options)
    return purpose === undefined ? 'generate-response' : `generate-${purpose}`
  }

  private startGeneration(
    options: GenerateOptions,
    startTime: Date,
  ): OpenGeneration {
    const sessionId = options.sessionId ?? this.currentSession?.()
    const state = sessionId === undefined ? undefined : this.sessions.get(sessionId)
    const turn = state?.turn
    const active = state !== undefined && turn !== undefined ? this.activateTurn(state, turn) : undefined
    const name = this.generationName(options)
    const purpose = requestPurpose(options)
    const identity = active !== undefined
      ? active.identity
      : state !== undefined
        ? this.identityFor(this.lineage.resolve(state.sessionId), name)
        : {
          ...sessionId === undefined ? {} : { sessionId: String(sessionId) },
          ...this.userId === undefined ? {} : { userId: this.userId },
          traceName: name,
        }
    const metadata: Record<string, unknown> = {
      provider: options.provider,
      ...purpose === undefined ? {} : { purpose },
      ...state === undefined ? {} : { session_id: String(state.sessionId) },
    }
    if (turn !== undefined) {
      metadata.turn = turn.turn
      if (turn.step !== undefined) {
        metadata.step = turn.step.step
        if (purpose === undefined) {
          turn.step.conversationAttempts += 1
          metadata.attempt = turn.step.conversationAttempts
        }
      }
    }
    if (options.reasoningEffort !== undefined) metadata.reasoningEffort = String(options.reasoningEffort)
    if (options.temperature !== undefined) metadata.temperature = options.temperature
    if (options.maxTokens !== undefined) metadata.maxTokens = options.maxTokens
    if (options.stop !== undefined) metadata.stop = options.stop
    if (options.tools !== undefined && options.tools.length > 0) metadata.tools = options.tools
    const modelParameters: Record<string, string | number> = {
      ...options.temperature === undefined ? {} : { temperature: options.temperature },
      ...options.maxTokens === undefined ? {} : { maxTokens: options.maxTokens },
      ...options.reasoningEffort === undefined ? {} : { reasoningEffort: String(options.reasoningEffort) },
    }
    const attributes: LangfuseObservationAttributes = {
      input: formatRequestMessages(options),
      model: options.model,
      ...Object.keys(modelParameters).length === 0 ? {} : { modelParameters },
      metadata,
    }
    const handle = this.backend.start({
      name,
      asType: 'generation',
      isRoot: active === undefined,
      identity,
      startTime,
      attributes,
      ...active === undefined ? {} : { parentSpanContext: active.root.spanContext },
    })
    const record: OpenGeneration = { handle, sessionId, closed: false }
    this.openGenerations.add(record)
    return record
  }

  private settleGeneration(record: OpenGeneration, update: LangfuseObservationAttributes): void {
    if (record.closed) return
    record.closed = true
    this.openGenerations.delete(record)
    record.handle.update(update)
    record.handle.end()
  }

  private closeOpenGenerations(sessionId: SessionId | undefined, statusMessage: string): void {
    for (const record of [...this.openGenerations]) {
      if (sessionId !== undefined && record.sessionId !== sessionId) continue
      this.contained('generation close', () => {
        this.settleGeneration(record, { level: 'WARNING', statusMessage })
      })
    }
  }

  private closeOpenExternal(sessionId: SessionId | undefined, statusMessage: string): void {
    for (const [observation, ownerSessionId] of [...this.openExternal]) {
      if (sessionId !== undefined && ownerSessionId !== sessionId) continue
      this.openExternal.delete(observation)
      this.contained('external close', () => {
        observation.update({ level: 'WARNING', statusMessage })
        observation.end()
      })
    }
  }

  private finishGeneration(
    record: OpenGeneration,
    assembler: BlockAssembler,
    completionStartTime: Date | undefined,
  ): void {
    const finish = assembler.finish
    const descriptor = describeFinish(finish)
    const blocks = finish.kind === 'error' || finish.kind === 'aborted'
      ? assembler.interruptedBlocks()
      : assembler.blocks()
    const formatted = formatAssistantMessage(blocks)
    const metadata: Record<string, unknown> = { finish_reason: descriptor.reasonKind }
    if (finish.kind === 'error' || finish.kind === 'aborted') {
      metadata.error_code = finish.failure.code
      if (finish.failure.status !== undefined) metadata.http_status = finish.failure.status
      if (finish.failure.requestId !== undefined) metadata.request_id = String(finish.failure.requestId)
    }
    const update: LangfuseObservationAttributes = {
      level: descriptor.level,
      ...descriptor.statusMessage === undefined ? {} : { statusMessage: descriptor.statusMessage },
      metadata,
      ...formatted === undefined ? {} : { output: [formatted] },
      ...assembler.usage === undefined ? {} : { usageDetails: toUsageDetails(assembler.usage) },
      ...completionStartTime === undefined ? {} : { completionStartTime },
    }
    this.settleGeneration(record, update)
  }

  private failGeneration(
    record: OpenGeneration,
    assembler: BlockAssembler,
    error: unknown,
  ): void {
    const blocks = assembler.interruptedBlocks()
    const formatted = formatAssistantMessage(blocks)
    const code = typeof error === 'object' && error !== null && 'code' in error
      ? (error as { code?: unknown }).code
      : undefined
    const metadata: Record<string, unknown> = {
      finish_reason: 'thrown',
      ...typeof code === 'string' && code.length > 0 ? { error_code: code } : {},
    }
    this.settleGeneration(record, {
      level: 'ERROR',
      statusMessage: describeThrownError(error),
      metadata,
      ...formatted === undefined ? {} : { output: [formatted] },
    })
  }

  /**
   * Wrap one model stream attempt in a Langfuse generation observation.
   * @param options - full model request observed at `llm/stream`.
   * @param next - downstream stream factory; called exactly once when iterated.
   * @returns an iterable yielding the downstream chunks unchanged.
   */
  observeStream(
    options: GenerateOptions,
    next: () => AsyncIterable<StreamChunk>,
  ): AsyncIterable<StreamChunk> {
    return this.streamObservation(options, next)
  }

  private async *streamObservation(
    options: GenerateOptions,
    next: () => AsyncIterable<StreamChunk>,
  ): AsyncIterable<StreamChunk> {
    let observation: OpenGeneration | undefined
    let assembler: BlockAssembler | undefined
    try {
      if (!this.disposed) {
        observation = this.startGeneration(options, new Date())
        assembler = new BlockAssembler()
      }
    } catch (error) {
      this.log(`langfuse tracing: generation start: ${describeThrownError(error)}`)
    }
    let settled = false
    let completionStartTime: Date | undefined
    try {
      const stream = next()
      let first = true
      for await (const chunk of stream) {
        if (first) {
          first = false
          completionStartTime = new Date()
        }
        if (observation !== undefined && assembler !== undefined) {
          try {
            assembler.push(chunk)
          } catch (error) {
            this.log(`langfuse tracing: generation chunk: ${describeThrownError(error)}`)
          }
        }
        yield chunk
      }
      if (observation !== undefined && assembler !== undefined) {
        try {
          this.finishGeneration(observation, assembler, completionStartTime)
        } catch (error) {
          this.log(`langfuse tracing: generation finish: ${describeThrownError(error)}`)
        }
      }
      settled = true
    } catch (error) {
      if (observation !== undefined && assembler !== undefined) {
        try {
          this.failGeneration(observation, assembler, error)
        } catch (tracingError) {
          this.log(`langfuse tracing: generation failure: ${describeThrownError(tracingError)}`)
        }
      }
      settled = true
      throw error
    } finally {
      if (!settled && observation !== undefined) {
        try {
          this.settleGeneration(observation, { level: 'WARNING', statusMessage: 'stream ended early' })
        } catch (error) {
          this.log(`langfuse tracing: generation early end: ${describeThrownError(error)}`)
        }
      }
    }
  }

  /**
   * Run one tool execution inside its tracing correlation scope.
   * @param exec - tool execution about to dispatch.
   * @param next - downstream dispatch; called exactly once.
   * @returns the downstream result or thrown error unchanged.
   */
  runTool(
    exec: ToolDispatchExecution,
    next: () => Promise<ToolExecutionResult>,
  ): Promise<ToolExecutionResult> {
    if (this.disposed) return next()
    const sessionId = exec.agent?.session.id
    if (sessionId === undefined) return next()
    const state = this.sessions.get(sessionId)
    const parentToken = exec.parent?.token
    if (parentToken !== undefined && state !== undefined) {
      state.innerPending.set(exec.token, {
        token: exec.token,
        callId: exec.callId,
        rootCallId: exec.rootCallId,
        name: exec.name,
        arguments: exec.arguments,
        parentToken,
        startTime: Date.now(),
      })
    }
    const store: ToolExecutionContext = {
      sessionId,
      callId: exec.callId,
      arguments: exec.arguments,
      catalogedChildren: new Set(),
      activations: new Map(),
    }
    let pendingResult: Promise<ToolExecutionResult>
    try {
      pendingResult = this.toolContext.run(store, next)
    } catch (error) {
      if (parentToken !== undefined && state !== undefined) state.innerPending.delete(exec.token)
      throw error
    }
    if (parentToken === undefined || state === undefined) return pendingResult
    return pendingResult.catch((error: unknown) => {
      state.innerPending.delete(exec.token)
      throw error
    })
  }

  /**
   * Record the final outcome of one program-internal tool execution.
   * @param exec - tool execution whose final result settled.
   * @param result - final lossless tool outcome.
   */
  onToolResult(exec: Readonly<ToolExecution>, result: Readonly<ToolExecutionResult>): void {
    if (this.disposed) return
    this.contained('tool result', () => {
      if (exec.parent === undefined) return
      const sessionId = exec.agent?.session.id
      if (sessionId === undefined) return
      const state = this.sessions.get(sessionId)
      if (state === undefined) return
      const pending = state.innerPending.get(exec.token)
      if (pending === undefined) return
      state.innerPending.delete(exec.token)
      const completed: CompletedInnerTool = { ...pending, endTime: Date.now(), result }
      const list = state.innerCompleted.get(pending.rootCallId)
      if (list === undefined) state.innerCompleted.set(pending.rootCallId, [completed])
      else list.push(completed)
    })
  }

  /**
   * Record one subagent activation start.
   * @param info - activation identity and provider facts.
   */
  onSubagentStart(info: SubagentRunInfo): void {
    if (this.disposed) return
    this.contained('subagent start', () => { this.handleSubagentStart(info) })
  }

  /**
   * Record one subagent activation end.
   * @param info - activation identity and terminal outcome.
   */
  onSubagentEnd(info: SubagentRunEndInfo): void {
    if (this.disposed) return
    this.contained('subagent end', () => { this.handleSubagentEnd(info) })
  }

  /**
   * Register a newly created Session.
   * @param session - live Session entering the store.
   */
  onSessionCreated(session: Session): void {
    if (this.disposed) return
    this.contained('session created', () => {
      this.lineage.registerSession(session.header)
      this.sessions.set(session.id, {
        sessionId: session.id,
        header: session.header,
        turn: undefined,
        innerPending: new Map(),
        innerCompleted: new Map(),
      })
    })
  }

  /**
   * Consume one Session event.
   * @param session - Session that appended the event.
   * @param event - appended event.
   */
  onSessionEvent(session: Session, event: SessionEvent): void {
    if (this.disposed) return
    this.contained('session event', () => { this.handleSessionEvent(session, event) })
  }

  /**
   * Close a disposed Session's open turn observations.
   * @param session - Session leaving the store.
   */
  onSessionDisposed(session: Session): void {
    if (this.disposed) return
    this.contained('session disposed', () => {
      this.closeOpenGenerations(session.id, 'session disposed')
      this.closeOpenExternal(session.id, 'session disposed')
      for (const [runId, correlation] of [...this.externalActivations]) {
        if (correlation.info.parentSessionId !== session.id) continue
        this.externalActivations.delete(runId)
        if (this.activations.get(correlation.info.id) === correlation) this.activations.delete(correlation.info.id)
        this.lineage.removeCatalogChild(correlation.info.id)
      }
      for (const [childId, correlation] of [...this.activations]) {
        if (correlation.info.parentSessionId === session.id) this.activations.delete(childId)
      }
      this.activations.delete(session.id)
      const state = this.sessions.get(session.id)
      if (state === undefined) return
      if (state.turn !== undefined) {
        this.closePendingTools(state, state.turn, 'tool result missing (session disposed)', Date.now())
        this.emitTurnEnd(state, state.turn, 'WARNING', 'session disposed')
      }
      this.sessions.delete(session.id)
      this.lineage.removeSession(session.id)
    })
  }

  /**
   * Close all open observations on plugin disposal.
   */
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.closeOpenGenerations(undefined, 'tracing disposed')
    this.closeOpenExternal(undefined, 'tracing disposed')
    for (const state of this.sessions.values()) {
      this.contained('dispose turn', () => {
        if (state.turn !== undefined) {
          this.closePendingTools(state, state.turn, 'tool result missing (tracing disposed)', Date.now())
          this.emitTurnEnd(state, state.turn, 'WARNING', 'tracing disposed')
        }
      })
    }
    this.sessions.clear()
    this.activations.clear()
    this.externalActivations.clear()
    this.lineage.clear()
  }
}
