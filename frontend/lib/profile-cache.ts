import 'server-only'
import { revalidateTag } from 'next/cache'
import { userTag } from './api'
import { isProfileSlug } from './profile'

/**
 * Clearing the cached public profiles when a reader writes or deletes a comment. The backend has a profile only for somebody who
 * shows in public (docs/SECURITY.md), so a first comment creates one and the last one going takes it away.
 *
 * What is cached: the backend answer behind `/u/<slug>` (`getUserProfile`, 300 seconds; the page itself is rendered per request).
 * Next 16 stores only a 200, so a "no such profile" is never cached. The other way round does not heal by itself: when a stored
 * profile is revalidated and the backend answers 404, nothing is stored and the old 200 keeps being served, however old it
 * gets (measured on a built app with Next 16.4). Hence these calls.
 * Route handlers only (`expire: 0`, the next request reads the backend); the moderation actions have their own call.
 */

/** A comment or reply was written: the profile of its writer, and no other. */
export async function clearProfileOfWriter(response: Response): Promise<void> {
  if (!response.ok) return
  const body = (await response
    .clone()
    .json()
    .catch(() => null)) as { data?: { author?: { profileSlug?: unknown } | null } } | null
  const slug = body?.data?.author?.profileSlug
  if (isProfileSlug(slug)) revalidateTag(userTag(slug), { expire: 0 })
}

/**
 * A reader deleted a comment: the 204 does not say whose profile it was, and it is rare enough that every profile is read again.
 */
export function clearProfilesAfterDelete(response: Response): void {
  if (response.ok) revalidateTag('users', { expire: 0 })
}
