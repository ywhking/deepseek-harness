/**
 * Session and subagent lineage for Langfuse session grouping and stable names.
 * @module @deepseek-ai/dsh-langfuse/lineage
 */

import type { SessionHeader, SessionId, SessionOrigin } from '@deepseek-ai/dsh-session'

/** Resolved Langfuse naming and grouping for one Session. */
export interface SessionLineage {
  readonly sessionId: SessionId
  readonly origin: SessionOrigin | undefined
  readonly parentSessionId: SessionId | undefined
  readonly delegationDepth: number | undefined
  readonly agentName: string
  readonly agentPath: string | undefined
  readonly langfuseSessionId: string
  readonly turnName: string
}

interface CatalogEntry {
  readonly parentSessionId: SessionId
  readonly name: string | undefined
}

/**
 * Tracks live Session headers and parent-owned subagent catalog names.
 */
export class LineageTracker {
  private readonly headers = new Map<SessionId, SessionHeader>()
  private readonly catalog = new Map<SessionId, CatalogEntry>()

  /**
   * Register one live Session header.
   * @param header - immutable Session header.
   */
  registerSession(header: SessionHeader): void {
    this.headers.set(header.id, header)
  }

  /**
   * Record a parent Session's catalog entry for one child.
   * @param parentSessionId - Session that owns the catalog entry.
   * @param childId - child Session or external execution id.
   * @param name - distinct child name when the catalog version carries one.
   */
  registerCatalogChild(parentSessionId: SessionId, childId: SessionId, name: string | undefined): void {
    this.catalog.set(childId, { parentSessionId, name })
  }

  /**
   * Drop one Session header and its catalog entry after disposal.
   * @param sessionId - disposed Session id.
   */
  removeSession(sessionId: SessionId): void {
    this.headers.delete(sessionId)
    this.catalog.delete(sessionId)
  }

  /**
   * Drop one child's catalog entry after an external activation ends.
   * @param childId - child Session or external execution id.
   */
  removeCatalogChild(childId: SessionId): void {
    this.catalog.delete(childId)
  }

  /**
   * Drop every header and catalog entry on plugin disposal.
   */
  clear(): void {
    this.headers.clear()
    this.catalog.clear()
  }

  /**
   * Report whether a child has a distinct catalog name.
   * @param childId - child Session or external execution id.
   * @returns whether the catalog recorded a non-empty name for the child.
   */
  hasCatalogName(childId: SessionId): boolean {
    return this.catalog.get(childId)?.name !== undefined
  }

  /**
   * Resolve the agent path for a child identified by a parent catalog entry.
   * @param parentSessionId - parent Session id.
   * @param childId - child Session or external execution id.
   * @returns full agent path, or undefined when no catalog name exists.
   */
  childPath(parentSessionId: SessionId, childId: SessionId): string | undefined {
    const name = this.catalog.get(childId)?.name
    if (name === undefined) return undefined
    if (!this.headers.has(parentSessionId)) return name
    const parent = this.resolve(parentSessionId)
    return parent.agentPath === undefined ? name : `${parent.agentPath}/${name}`
  }

  /**
   * Resolve Session grouping and names, following only subagent parent links.
   * @param sessionId - registered Session id.
   * @returns resolved Session lineage.
   * @throws Error when the Session header was never registered or was removed.
   */
  resolve(sessionId: SessionId): SessionLineage {
    return this.resolveInternal(sessionId, new Set())
  }

  private resolveInternal(sessionId: SessionId, visited: Set<SessionId>): SessionLineage {
    visited.add(sessionId)
    const header = this.headers.get(sessionId)
    if (header === undefined) throw new Error(`langfuse tracing: unknown session ${String(sessionId)}`)
    if (header.origin !== 'subagent') {
      return {
        sessionId: header.id,
        origin: header.origin,
        parentSessionId: header.parentSession,
        delegationDepth: header.delegationDepth,
        agentName: 'lead',
        agentPath: undefined,
        langfuseSessionId: String(header.id),
        turnName: 'agent-turn',
      }
    }
    const catalog = this.catalog.get(sessionId)
    const name = catalog?.name ?? String(sessionId)
    const parentId = header.parentSession ?? catalog?.parentSessionId
    const parent = parentId !== undefined && this.headers.has(parentId) && !visited.has(parentId)
      ? this.resolveInternal(parentId, visited)
      : undefined
    const agentPath = parent?.agentPath === undefined ? name : `${parent.agentPath}/${name}`
    return {
      sessionId: header.id,
      origin: header.origin,
      parentSessionId: parentId,
      delegationDepth: header.delegationDepth,
      agentName: name,
      agentPath,
      langfuseSessionId: parent?.langfuseSessionId ?? String(header.id),
      turnName: `subagent-turn:${agentPath}`,
    }
  }
}
