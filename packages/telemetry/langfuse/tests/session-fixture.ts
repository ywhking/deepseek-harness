/** Detached writable Session fixtures for Langfuse controller tests. */
import { checkSessionLog, SessionLogOffset } from '@deepseek-ai/dsh-session'
import type { SessionHeader } from '@deepseek-ai/dsh-session'
import { ArraySessionData } from '@deepseek-ai/dsh-session-data'
import { Session } from '@deepseek-ai/dsh-session-store'

const dataService = {
  getState: () => undefined,
  getStates: () => ({ asOfSeq: 0, states: {}, meta: {} }),
} as never

/**
 * Build a writable detached Session over an empty array-backed log.
 * @param header - validated Session header.
 * @returns the detached Session.
 */
export function makeTestSession(header: SessionHeader): Session {
  const log = checkSessionLog(header.id, header, [], SessionLogOffset(0), 'snapshot')
  return Session.fromData(new ArraySessionData(log, dataService), { mode: 'create' })
}
