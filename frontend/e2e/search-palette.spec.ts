import type { Page } from '@playwright/test'
import { CODE_TOKEN, DATASET, POSTS, SEARCH_TERM } from './fixtures/vi/dataset.mjs'
import { expect, test } from './support/fixtures'
import { headerLoginLink } from './support/github'
import { msg, localePath } from './support/i18n'

/**
 * The quick search panel: the main journeys only. Detailed state, keys and ARIA live in
 * components/site/search/SearchPalette.test.tsx; the route's contract in app/api/search/suggest/route.test.ts.
 */

const titleOf = (slug: string) => DATASET.find((post) => post.slug === slug)!.title
/** A post with diacritics in its title, with `SEARCH_TERM` in it. */
const TITLE = titleOf(POSTS.compost)
/** The same title as typed on a keyboard without diacritics. */
const PLAIN_TITLE = TITLE.normalize('NFD')
  .replace(/\p{M}/gu, '')
  .replace(/\u0111/gi, 'd')
  .toLowerCase()

const palette = (page: Page) => page.getByRole('dialog', { name: msg('Site.search.heading') })
const combobox = (page: Page) => palette(page).getByRole('combobox', { name: msg('Site.palette.inputLabel') })
const searchLink = (page: Page) => page.getByRole('banner').getByRole('link', { name: msg('Site.search.heading') })

/** The header's key listener and onClick are attached at hydration; the sign-in button only shows after that. */
async function ready(page: Page, path = '/writing') {
  await page.goto(localePath(path))
  await expect(headerLoginLink(page)).toBeVisible()
}

test.describe('Quick search panel', () => {
  test('opens by click, "/" and Ctrl+K; Esc closes and returns focus to where it was opened', async ({ page }) => {
    await ready(page)
    const link = searchLink(page)
    await expect(link).toHaveAttribute('aria-keyshortcuts', '/ Control+K Meta+K')

    await link.click()
    await expect(combobox(page)).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(palette(page)).toHaveCount(0)
    await expect(link).toBeFocused()
    await expect(page).toHaveURL(/\/writing$/)

    await page.keyboard.press('/')
    await expect(combobox(page)).toBeFocused()
    await page.keyboard.press('Escape')

    await page.keyboard.press('Control+k')
    await expect(combobox(page)).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(palette(page)).toHaveCount(0)
  })

  test('typing a post name, ↓/↑ then Enter opens the right post; without diacritics still finds a post with diacritics; terms inside posts are findable too', async ({
    page,
  }) => {
    await ready(page)
    await page.keyboard.press('Control+k')
    const input = combobox(page)

    expect(PLAIN_TITLE, 'the query has no diacritics, the title has').not.toBe(TITLE.toLowerCase())
    await input.fill(PLAIN_TITLE)
    const post = palette(page).getByRole('option', { name: new RegExp(TITLE) })
    await expect(post).toBeVisible()
    await expect(post.locator('mark').first()).toBeVisible()

    // The first row is preselected; go down to the end and back, Enter opens the selected row.
    await expect(input).toHaveAttribute('aria-activedescendant', (await post.getAttribute('id'))!)
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowDown')
    await expect(post).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(new RegExp(`/posts/${POSTS.compost}$`))
    await expect(palette(page)).toHaveCount(0)

    await page.keyboard.press('Control+k')
    // A name that only the code block of one post holds.
    await combobox(page).fill(CODE_TOKEN.toLowerCase())
    await expect(palette(page).getByRole('option', { name: new RegExp(`^${titleOf(POSTS.script)}`) })).toBeVisible()
  })

  test('a draft never shows, even when typing text only it has', async ({ page, backend }) => {
    const marker = `zqnhap${test.info().project.name}${Date.now().toString(36)}`
    const draft = await backend.createDraftPost({ title: `Draft post ${marker}`, content: `Body ${marker}.` })
    try {
      await ready(page)
      await page.keyboard.press('Control+k')
      await combobox(page).fill(marker)
      await expect(palette(page).getByText(msg('Site.palette.noMatch.title', { query: marker }))).toBeVisible()
      await expect(palette(page).getByRole('option', { name: new RegExp(marker) })).toHaveCount(1)
      // The only row is the "see all results" link, not the draft.
      await expect(palette(page).getByRole('option', { name: new RegExp(marker) })).toHaveAttribute(
        'href',
        localePath(`/search?q=${marker}`),
      )
    } finally {
      await backend.deletePost(draft.id)
    }
  })

  test('a broken search route: a failed search is clearly different from no results', async ({ page }) => {
    await page.route('**/api/search/suggest**', (route) =>
      route.fulfill({
        status: 502,
        contentType: 'application/json',
        body: '{"error":{"code":"UPSTREAM_UNAVAILABLE","message":"x"}}',
      }),
    )
    await ready(page)
    await page.keyboard.press('Control+k')
    await combobox(page).fill(SEARCH_TERM)
    await expect(palette(page).getByRole('alert')).toContainText(msg('Site.palette.unavailable.failed'))
    await expect(palette(page).getByText(new RegExp(msg('Site.palette.announce.none')))).toHaveCount(0)
    await expect(palette(page).getByRole('link', { name: msg('Site.palette.unavailable.tryPage') })).toHaveAttribute(
      'href',
      localePath(`/search?q=${SEARCH_TERM}`),
    )
  })

  test('Ctrl/⌘+click on the search button opens /search in a new tab, the current page does not open the panel', async ({
    page,
    context,
    isMobile,
  }) => {
    test.skip(isMobile, 'Clicking with a modifier key is a physical keyboard action')
    await ready(page)
    const [opened] = await Promise.all([context.waitForEvent('page'), searchLink(page).click({ modifiers: ['ControlOrMeta'] })])
    await expect(opened).toHaveURL(/\/search$/)
    await expect(palette(page)).toHaveCount(0)
    await opened.close()
  })

  test('dark theme: the panel has a dark background, still searchable', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await ready(page)
    await page.keyboard.press('Control+k')
    const background = await palette(page).evaluate((node) => getComputedStyle(node).backgroundColor)
    // neutral-900: every channel is below 40.
    const channels = (background.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number)
    expect(
      channels.every((channel) => channel < 40),
      background,
    ).toBe(true)
    await combobox(page).fill(SEARCH_TERM)
    await expect(palette(page).getByRole('option', { name: new RegExp(TITLE) })).toBeVisible()
  })

  test('/search: apply a filter then reload keeps the query and the filter', async ({ page }) => {
    await ready(page, `/search?q=${SEARCH_TERM}`)
    await page.getByText(msg('Site.search.filters.summary'), { exact: true }).click()
    // Select by id: after filtering, the clear-filter chip of the category also carries the category label text.
    const category = page.locator('select#search-category')
    const value = await category.locator('option').nth(1).getAttribute('value')
    await category.selectOption(value!)
    await page.getByRole('button', { name: msg('Site.search.form.submit'), exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`category=${value}`))

    await page.reload()
    await expect(page.getByLabel(msg('Site.search.form.keywordLabel'))).toHaveValue(SEARCH_TERM)
    await expect(page.locator('select#search-category')).toHaveValue(value!)
  })
})

test.describe('Quick search panel: no JS', () => {
  test.use({ javaScriptEnabled: false })

  test('the search button is still a link to /search', async ({ page }) => {
    await page.goto(localePath('/writing'))
    await searchLink(page).click()
    await expect(page).toHaveURL(/\/search$/)
    await expect(page.getByLabel(msg('Site.search.form.keywordLabel'))).toBeVisible()
  })
})
