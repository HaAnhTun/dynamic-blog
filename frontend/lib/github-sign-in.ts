import 'server-only'
import { apiBaseUrl } from './api-base-url'
import { rememberedAnswer } from './remembered-answer'

const TIMEOUT_MS = 3_000

/**
 * Whether this site has GitHub sign-in (the backend has `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`). Asked by the server while
 * it renders, never by a visitor's browser, and the answer is the same for everybody, so it may sit in a cached page.
 *
 * The signal is the one app/api/auth/github/start/route.ts reads: the authorization path answers 302 when GitHub sign-in is on
 * and 404 when it is off. Any other answer says nothing (lib/remembered-answer.ts).
 */
export const isGithubSignInEnabled = rememberedAnswer(async () => {
  const res = await fetch(`${apiBaseUrl()}/api/v1/auth/oauth2/authorization/github`, {
    redirect: 'manual',
    // Not `no-store`, which would make every page that asks a dynamic one. Next's data cache keeps only a 200, never these.
    next: { revalidate: 300 },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  await res.body?.cancel()
  return res.status === 302 || res.status === 404 ? res.status === 302 : undefined
})
