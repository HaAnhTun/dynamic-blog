import 'server-only'

/** How long one answer is trusted: a page that is rendered per request asks the backend once a minute at most. */
const TTL_MS = 60_000

/**
 * A yes/no about the site that the server asks the backend while it renders (GitHub sign-in, newsletter sign-up), the same for
 * every visitor. `ask` returns what it learned, or nothing when the backend could not say (an error, a build without a backend):
 * the last answer is kept then, and before there is one the answer is yes, so that a configured site never loses a feature to a
 * moment of the backend being away.
 */
export function rememberedAnswer(ask: () => Promise<boolean | undefined>): () => Promise<boolean> {
  let known: { value: boolean; at: number } | null = null
  return async () => {
    if (known !== null && Date.now() - known.at < TTL_MS) return known.value
    try {
      const value = await ask()
      if (value !== undefined) known = { value, at: Date.now() }
    } catch {
      // Not reachable: nothing learned.
    }
    return known?.value ?? true
  }
}
