/**
 * In-memory `sessionData` for host tests. Projection registration in 0.3 needs
 * this service; the published persistence plugin is heavier than these tests need.
 */
import { Context } from '@deepseek-ai/cordis'
import SessionStore from '@deepseek-ai/dsh-session-store'
import {
  ArraySessionData,
  SessionDataService,
  type SessionData,
  type SessionDataCreateOptions,
  type SessionDataReadOptions,
  type SessionDataWriteOptions,
} from '@deepseek-ai/dsh-session-data'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import {
  buildSessionHeader,
  checkSessionLog,
  SessionId,
  SessionLogOffset,
  type SessionHeader,
} from '@deepseek-ai/dsh-session'

/** Array-backed session data with no durable store. */
export class MemorySessionData extends SessionDataService {
  protected async createData(header: SessionHeader, options: SessionDataCreateOptions): Promise<SessionData> {
    const log = checkSessionLog(
      header.id,
      header,
      options.seed,
      options.inheritedEventCount ?? SessionLogOffset(0),
      'snapshot',
    )
    return new ArraySessionData(log, this)
  }

  async open(id: SessionId, options: SessionDataWriteOptions | SessionDataReadOptions): Promise<never> {
    this.assertLive(id)
    throw new Error(`memory session data has no stored session ${id} (${options.mode})`)
  }
}

/** Writable data for a fresh Session created through the store. */
export function liveData(service: MemorySessionData, id: string): ArraySessionData {
  const header = buildSessionHeader(SessionId(id))
  const log = checkSessionLog(header.id, header, [], SessionLogOffset(0), 'snapshot')
  return new ArraySessionData(log, service)
}

/** Mount session data, the session store, and the projection registry. */
export async function mountSessionStack(ctx: Context): Promise<MemorySessionData> {
  await ctx.plugin(MemorySessionData)
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  return ctx.sessionData as MemorySessionData
}
