import { NextResponse, type NextRequest } from 'next/server'
import { clearMfaChallengeCookie, clearSessionCookies } from '@/lib/auth-cookies'
import { forwardWrite } from '@/lib/bff-route'
import { PRIVATE_NO_STORE } from '@/lib/user-api'

/**
 * POST /api/auth/sessions/revoke-all: "Sign out everywhere" of the reader's account menu. Checks same origin and JSON,
 * refreshes a stale access token, and calls the backend's `revoke-all`, which ends every session of the account, this one
 * included; then both session cookies go and the answer is 204.
 *
 * Any other answer of the backend comes through as it is. Unlike a sign-out of this device (`/api/auth/logout`), the cookies
 * stay when the backend does not do it: the other devices are still signed in and the person can try again. A 401 is not
 * success either: a dead session ends nothing elsewhere (the refresh that found it dead has already cleared the cookies).
 */
export async function POST(request: NextRequest): Promise<Response> {
  const result = await forwardWrite(request, '/api/v1/auth/sessions/revoke-all', 'POST', { forwardBody: false })
  if (!result.ok) return result

  const response = new NextResponse(null, { status: 204, headers: { 'cache-control': PRIVATE_NO_STORE } })
  clearSessionCookies(response)
  clearMfaChallengeCookie(response)
  return response
}
