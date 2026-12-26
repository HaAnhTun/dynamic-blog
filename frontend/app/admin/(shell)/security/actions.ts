'use server'

import { runAdminAction } from '@/lib/admin-action'
import { endMySession } from '@/lib/admin-api'

/*
 * Ending one of the account's own OTHER sessions. A Server Action and not a route handler like the other changes of this page:
 * the answer hands back no new session, so there is no cookie to set. The backend takes the account from the token and answers 404 for
 * a session that is not its own.
 */
export async function endOwnSession(sessionId: string): Promise<{ done: true } | { error: string }> {
  const outcome = await runAdminAction(() => endMySession(sessionId))
  return outcome === null ? { done: true } : outcome
}
