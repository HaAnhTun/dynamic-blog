import 'server-only'
import { apiBaseUrl } from './api-base-url'

/** How long one answer is trusted: a page that is rendered per request (/login) asks the backend once a minute at most. */
const TTL_MS = 60_000
const TIMEOUT_MS = 3_000

let known: { enabled: boolean; at: number } | null = null

/**
 * Whether this site has GitHub sign-in (the backend has `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`). Asked by the server while
 * it renders, never by a visitor's browser, and the answer is the same for everybody, so it may sit in a cached page.
 *
 * The signal is the one app/api/auth/github/start/route.ts reads: the authorization path answers 302 when GitHub sign-in is on
 * and 404 when it is off. Any other answer, or none (a build without a backend), says nothing: keep the last answer, and before
 * there is one keep the links, so that a configured site never loses its sign-in to a moment of the backend being away.
 */
export async function isGithubSignInEnabled(): Promise<boolean> {
  if (known !== null && Date.now() - known.at < TTL_MS) return known.enabled
  try {
    const res = await fetch(`${apiBaseUrl()}/api/v1/auth/oauth2/authorization/github`, {
      redirect: 'manual',
      // Not `no-store`, which would make every page that asks a dynamic one. Next's data cache keeps only a 200, never these.
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    await res.body?.cancel()
    if (res.status === 302 || res.status === 404) known = { enabled: res.status === 302, at: Date.now() }
  } catch {
    // Not reachable: nothing learned.
  }
  return known?.enabled ?? true
}
