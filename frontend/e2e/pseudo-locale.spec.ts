import { POSTS, SERIES, SKILL } from './fixtures/vi/dataset.mjs'
import { expect, test } from './support/fixtures'
import { E2E_LOCALE } from './support/i18n'
import { expectNoOverflowNow } from './support/page'

/**
 * The layout holds with longer, accented text: against a stack whose frontend runs with `PSEUDO_LOCALE=1` (i18n/pseudo.ts: every
 * letter accented, about 30 percent longer, padded with `ẋ`), no route scrolls horizontally at 320 and 390 px, in both locales.
 * Runs only when `E2E_PSEUDO=1` and only in the mobile project (the widths below are phone widths).
 */
const PSEUDO = process.env.E2E_PSEUDO === '1'

/** A representative route of each kind of page. */
const ROUTES = [
  '/',
  '/writing',
  '/topics',
  '/archive',
  '/series',
  `/series/${SERIES.balcony.slug}`,
  '/start-here',
  '/about',
  '/gallery',
  '/case-studies',
  '/skills',
  `/skills/${SKILL.slug}`,
  '/search',
  '/login',
  '/newsletter',
  `/posts/${POSTS.long}`,
  '/khong-co-trang-nay-e2e',
]

/** The padding character, and letters the pseudo mapping produces that no Vietnamese or English word contains (b, f, h, r, s, t, w, z). */
const PSEUDO_PADDING = /\u1e8b/i
const ACCENTED = /[\u0180\u0192\u0125\u0155\u0161\u0163\u0175\u017e]/i

test.describe('Pseudo-locale layout', () => {
  test.skip(!PSEUDO, 'Needs a frontend started with PSEUDO_LOCALE=1; run with E2E_PSEUDO=1')

  for (const prefix of ['', '/en']) {
    test(`no horizontal overflow at 320 and 390 px under "${prefix || '/'}"`, async ({ page, context, isMobile, baseURL }) => {
      test.skip(!isMobile, 'Phone widths are checked in the mobile project only')
      test.setTimeout(240_000)
      // The admin screens take their language from this cookie, the public ones from the URL prefix.
      await context.addCookies([{ name: 'admin_locale', value: prefix === '' ? 'vi' : 'en', url: baseURL! }])
      const routes = [...ROUTES.map((route) => `${prefix}${route}`.replace(/^\/en\/$/, '/en')), '/admin/login']

      for (const route of routes) {
        for (const width of [320, 390]) {
          await page.setViewportSize({ width, height: 800 })
          await page.goto(route)
          // The pseudo text is really active, so this spec cannot pass on a normal build.
          const text = await page.evaluate(() => document.body.innerText)
          expect(text, `${route}: pseudo padding`).toMatch(PSEUDO_PADDING)
          expect(text, `${route}: accented letters`).toMatch(ACCENTED)
          await expectNoOverflowNow(page, `${route} @${width}px (${prefix || 'vi'}, run locale ${E2E_LOCALE})`)
        }
      }
    })
  }
})
