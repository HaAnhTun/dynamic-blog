import 'server-only'
import { apiBaseUrl } from './api-base-url'
import { rememberedAnswer } from './remembered-answer'

const TIMEOUT_MS = 3_000

/**
 * Whether this site offers the newsletter sign-up: `GET /api/v1/newsletter`, false on a public site whose backend sends no mail
 * (`NEWSLETTER_TRANSPORT=log`). Asked by the server while it renders, like lib/github-sign-in.ts; anything but a `open: true` or
 * `open: false` says nothing (lib/remembered-answer.ts).
 */
export const isNewsletterSignupOpen = rememberedAnswer(async () => {
  const res = await fetch(`${apiBaseUrl()}/api/v1/newsletter`, {
    // Kept in Next's data cache like the other public reads, so asking does not make a page dynamic.
    next: { revalidate: 300 },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) {
    await res.body?.cancel()
    return undefined
  }
  const open = ((await res.json()) as { data?: { open?: unknown } }).data?.open
  return typeof open === 'boolean' ? open : undefined
})
