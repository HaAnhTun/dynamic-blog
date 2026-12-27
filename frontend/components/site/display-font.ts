import { Lexend } from 'next/font/google'

/**
 * The display font of the home page and the skills pages, for headings only (`font-display`). It lives in a module of its own that
 * only those pages import, so no other page downloads it: put `displayFont.variable` on a wrapper inside the page, never on <html>.
 * Two fixed weights, not the variable file: 500 for small headings, 600 for large ones.
 */
export const displayFont = Lexend({
  subsets: ['latin', 'vietnamese'],
  weight: ['500', '600'],
  display: 'swap',
  variable: '--font-lexend',
})
