import type { AdminUser } from '@/lib/types'

/** The name printed in HTML with whitespace collapsed; NFC so Vietnamese typed with any input method matches. One leading "@" removed. */
function clean(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim().replace(/^@/, '')
}

/**
 * Whether the administrator retyped the account they are about to change: the login, compared case-insensitively like GitHub itself, or
 * the display name when there is none, letter for letter.
 */
export function confirmsAccount(typed: string, user: AdminUser): boolean {
  const value = clean(typed)
  if (value === '') return false
  return user.githubLogin !== null ? value.toLowerCase() === user.githubLogin.toLowerCase() : value === clean(user.displayName)
}
