'use server'

import { revalidateTag } from 'next/cache'
import { adminErrorMessage, runAdminAction } from '@/lib/admin-action'
import { deleteAdminComment, setCommentStatus } from '@/lib/admin-api'
import type { Translator } from '@/i18n/translator'
import type { ApiError } from '@/lib/api'
import type { AdminComment } from '@/lib/types'

/*
 * The three actions of the Comments page: hide, show again, delete. The backend is where permission
 * is checked (ADMIN only) and the state rules live (each change is a conditional UPDATE, DELETED is the final state).
 *
 * The comments themselves are in no cached public data — the post page loads them in the browser, through a no-store route
 * handler. The public profiles are: a reader has one only while a comment of theirs shows (lib/profile-cache.ts), so every change
 * here clears them all (the answer of a delete says nobody's handle, and moderation is rare). `revalidateTag` with one second and not
 * `updateTag`: `updateTag` also renders this page again, and the row would leave a filtered list under the focus of the button just
 * pressed. The admin screen applies the action result to the row itself (CommentModeration).
 */

export type ModerationOutcome = AdminComment | { error: string }

/**
 * A 409 on hide or show again has only one meaning: the comment is no longer in the state the button
 * saw. Usually its author just deleted it (DELETED is the final state), or another tab just changed it.
 * RESOURCE_CONFLICT's generic sentence talks about "duplicate name or path", which is plainly wrong here
 * (`Errors.admin.commentStatusChanged` replaces it).
 */
function moderationMessage(e: ApiError, t: Translator): string {
  return e.code === 'RESOURCE_CONFLICT' ? t('commentStatusChanged') : adminErrorMessage(e, t)
}

/** Passes the outcome on, after clearing the cached profiles when the backend made the change. */
function clearingProfiles<T>(outcome: T): T {
  const failed = outcome !== null && typeof outcome === 'object' && 'error' in outcome
  if (!failed) revalidateTag('users', { expire: 1 })
  return outcome
}

/** Taken off the post page but kept; can be shown again. Already hidden changes nothing. */
export async function hideComment(id: string): Promise<ModerationOutcome> {
  return clearingProfiles(await runAdminAction(() => setCommentStatus(id, 'HIDDEN'), moderationMessage))
}

export async function restoreComment(id: string): Promise<ModerationOutcome> {
  return clearingProfiles(await runAdminAction(() => setCommentStatus(id, 'VISIBLE'), moderationMessage))
}

/** null means deleted (soft delete: the content remains for the admin, readers no longer see it). */
export async function deleteComment(id: string): Promise<{ error: string } | null> {
  return clearingProfiles(await runAdminAction(() => deleteAdminComment(id)))
}
