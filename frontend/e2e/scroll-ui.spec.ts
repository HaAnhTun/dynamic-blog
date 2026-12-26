import type { Page } from '@playwright/test'
import { POSTS } from './fixtures/vi/dataset.mjs'
import { expect, test } from './support/fixtures'
import { msg } from './support/i18n'
import { visibleHeaderHeight } from './support/reader'

/** The longest post of the dataset: more than 4 screens at both 1440×900 and 390×844 (the test re-checks this itself). */
const LONG_POST = `/posts/${POSTS.long}`

/** The theme button's accessible name starts with the same words as its title; the rest depends on the current theme. */
const THEME_NAME_PREFIX = new RegExp(`^${msg('Site.shell.themeToggle.title', { current: 'light' }).split(':')[0]}:`)

/** Scroll by script: instant (<html> has no scroll-behavior), fires the scroll event like a mouse wheel or a swipe. */
async function scrollToY(page: Page, y: number): Promise<void> {
  await page.evaluate((top) => window.scrollTo(0, top), y)
}

/**
 * The sticky header and the back-to-top button in a real browser: the sticky header slides out of the viewport when scrolling down and comes back when scrolling
 * up, keyboard focus makes it appear while a mouse click does not pin it (and `--site-header-visible-h`, which the sticky columns of the
 * post page use as their `top`, is the header height while it is shown and 0px while it has slid away); the back-to-top button only shows once scrolled far,
 * takes the page to the top and puts focus on the main content. The thresholds are a pure function (lib/scroll-ui.test.ts); here it is the real browser.
 */
test('the header hides on scroll down and shows on scroll up; the back-to-top button goes to the top and focuses <main>', async ({
  page,
}) => {
  await page.goto(LONG_POST)
  const header = page.getByRole('banner')
  const backToTop = page.getByRole('button', { name: msg('Site.shell.backToTop'), includeHidden: true })

  // The header has hydrated and been measured: --site-header-h on <html> is its real height.
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--site-header-h')))
    .toMatch(/^\d+(\.\d+)?px$/)
  const { viewport, documentHeight, measured, actual } = await page.evaluate(() => ({
    viewport: window.innerHeight,
    documentHeight: document.documentElement.scrollHeight,
    measured: Number.parseFloat(document.documentElement.style.getPropertyValue('--site-header-h')),
    actual: document.querySelector('header')!.getBoundingClientRect().height,
  }))
  expect(Math.abs(measured - actual)).toBeLessThan(1)
  expect(documentHeight, 'must be taller than 4 screens, otherwise the back-to-top button never shows').toBeGreaterThan(
    4 * viewport,
  )

  // Top of the page: the header fully visible, the button hidden.
  await expect(header).toBeInViewport({ ratio: 0.99 })
  expect(await visibleHeaderHeight(page), '--site-header-visible-h while the header is shown').toBeCloseTo(measured, 0)
  await expect(backToTop).toBeHidden()

  // Scroll down one screen (past the threshold max(100px, 2 × header)): the header slides fully above the viewport.
  await scrollToY(page, viewport)
  await expect(header).not.toBeInViewport()
  const hidden = (await header.boundingBox())!
  expect(hidden.y + hidden.height).toBeLessThanOrEqual(0.5)
  await expect.poll(() => visibleHeaderHeight(page), { message: '--site-header-visible-h while the header is hidden' }).toBe(0)
  // Only one screen so far, not yet past 1.5: the button is still hidden.
  await expect(backToTop).toBeHidden()

  // Scroll up a little: the header comes back at once, even far from the top of the page.
  await scrollToY(page, viewport - 40)
  await expect(header).toBeInViewport({ ratio: 0.99 })
  await expect
    .poll(() => visibleHeaderHeight(page), { message: '--site-header-visible-h is back to the header height' })
    .toBeCloseTo(measured, 0)

  // Clicking (or tapping) a header button: Chrome focuses that button, but focus not caused by the keyboard does not pin
  // the header. Scroll further down: the header is still hidden.
  await header.getByRole('button', { name: THEME_NAME_PREFIX }).click()
  await scrollToY(page, viewport + 200)
  await expect(header).not.toBeInViewport()

  // Scroll far: the header is still hidden; the button shows, fully inside the viewport.
  await scrollToY(page, 3 * viewport)
  await expect(header).not.toBeInViewport()
  await expect(backToTop).toBeVisible()
  await expect(backToTop).toBeInViewport({ ratio: 0.99 })

  // Tab in the middle of the page: keyboard focus continues from the button just clicked, into another control of the hidden header. The header shows
  // at once, the page stays still (Chrome scrolls to "bring into view" an element of the sticky header; useStickyHeader returns to the old place).
  const reading = await page.evaluate(() => window.scrollY)
  await page.keyboard.press('Tab')
  await expect.poll(() => header.evaluate((node) => node.contains(document.activeElement))).toBe(true)
  await expect(header).toBeInViewport({ ratio: 0.99 })
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(reading)

  await backToTop.click()
  // Smooth scrolling: wait until the destination.
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  const main = page.locator('#main-content')
  await expect(main).toBeFocused()
  await expect(header).toBeInViewport({ ratio: 0.99 })
  await expect(backToTop).toBeHidden()

  // tabindex="-1" only lives until the first blur: Tab moves into the content, and <main> can no longer be focused with a click.
  await expect(main).toHaveAttribute('tabindex', '-1')
  await page.keyboard.press('Tab')
  await expect(main).not.toHaveAttribute('tabindex')
  await expect
    .poll(() => main.evaluate((node) => node !== document.activeElement && node.contains(document.activeElement)))
    .toBe(true)
})
