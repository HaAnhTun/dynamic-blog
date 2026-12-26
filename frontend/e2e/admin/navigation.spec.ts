import type { Page } from '@playwright/test'
import { CATEGORIES, SEARCH_TERM } from '../fixtures/vi/dataset.mjs'
import { expect, test } from '../support/fixtures'
import { horizontalExtent } from '../support/page'
import { msg } from '../support/i18n'

/**
 * The admin navigation frame after the redesign: sidebar from lg, "Menu" menu below lg, the post editor page
 * has no sidebar. Walks through the content and reader entries of the sidebar in turn, ending at "Posts".
 */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const SECTIONS = [
  { label: msg('Admin.shell.nav.topics'), path: /\/admin\/topics$/, heading: msg('Admin.shell.nav.topics') },
  { label: 'Series', path: /\/admin\/series$/, heading: 'Series' },
  { label: msg('Admin.posts.row.featured'), path: /\/admin\/curated$/, heading: msg('Admin.posts.row.featured') },
  { label: msg('Admin.postImages.altDefault'), path: /\/admin\/gallery$/, heading: msg('Admin.postImages.altDefault') },
  { label: msg('Admin.editor.commentsHeading'), path: /\/admin\/comments$/, heading: msg('Admin.editor.commentsHeading') },
  { label: msg('Admin.shell.nav.users'), path: /\/admin\/users$/, heading: msg('Admin.shell.nav.users') },
  { label: msg('Admin.posts.preview.back'), path: /\/admin$/, heading: msg('Admin.posts.preview.back') },
]

/** Below lg the nav sits behind the "Menu" button; open it if closed. On desktop the sidebar is always visible. */
async function revealNav(page: Page, isMobile: boolean): Promise<void> {
  if (!isMobile) return
  const toggle = page.getByRole('button', { name: 'Menu' })
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
}

test('each entry opens the right page, exactly one entry is highlighted; Back/Forward follow the history', async ({
  adminPage: page,
  isMobile,
}) => {
  const nav = page.getByRole('navigation', { name: msg('Admin.shell.navLabel') })

  for (const section of SECTIONS) {
    await revealNav(page, isMobile)
    await nav.getByRole('link', { name: section.label, exact: true }).click()
    await expect(page).toHaveURL(section.path)
    await expect(page.getByRole('heading', { level: 1, name: section.heading })).toBeVisible()
    // Phone: after choosing, the menu closes by itself and the content is not covered.
    if (isMobile) await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false')

    await revealNav(page, isMobile)
    await expect(nav.getByRole('link', { name: section.label, exact: true })).toHaveAttribute('aria-current', 'page')
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1)
  }

  // The entry before "Posts" in the walk above is "Users".
  await page.goBack()
  await expect(page).toHaveURL(/\/admin\/users$/)
  await page.goForward()
  await expect(page).toHaveURL(/\/admin$/)
})

test('the editor page has no sidebar; the "Posts" link returns to the list', async ({ adminPage: page }) => {
  // includeHidden: what is being checked is whether the nav is built at all. On a phone the nav is present but
  // sits behind the closed "Menu" button, and getByRole skips hidden elements by default.
  const nav = page.getByRole('navigation', { name: msg('Admin.shell.navLabel'), includeHidden: true })
  await page.goto('/admin/posts/new')
  await expect(page.getByRole('heading', { level: 1, name: msg('Admin.editor.titleNew') })).toBeVisible()
  await expect(nav).toHaveCount(0)

  await page.getByRole('link', { name: msg('Admin.posts.preview.back'), exact: true }).click()
  await expect(page).toHaveURL(/\/admin$/)
  await expect(nav).toHaveCount(1)
})

test('the preview has no sidebar either; "Edit post" goes to the editor of that very post', async ({
  adminPage: page,
  backend,
}) => {
  const [post] = await backend.adminPosts()
  test.skip(!post, 'At least one post is needed')
  const nav = page.getByRole('navigation', { name: msg('Admin.shell.navLabel'), includeHidden: true })

  await page.goto(`/admin/posts/${post.id}/preview`)
  await expect(page.getByRole('heading', { level: 1, name: post.title })).toBeVisible()
  await expect(nav).toHaveCount(0)

  await page
    .getByRole('region', { name: `${msg('Admin.posts.preview.heading')} ${msg('Admin.posts.preview.savedVersion')}` })
    .getByRole('link', { name: msg('Admin.posts.preview.edit') })
    .click()
  await expect(page).toHaveURL(new RegExp(`/admin/posts/${post.id}/edit$`))
})

/**
 * Admin skip link: the very first Tab key on every page is "Skip to content", shown when it
 * has focus; Enter moves the Tab starting point into <main>, past the site name, the "Menu" button and the nav.
 */
test('skip link: the first Tab shows "Skip to content"; Enter, then Tab, lands in the main content', async ({
  adminPage: page,
}) => {
  for (const path of ['/admin', '/admin/posts/new']) {
    await page.goto(path)
    // The page is loaded when its content has replaced the loading outline (`loading.tsx`, `aria-busy`): the outline holds nothing
    // to focus, so a Tab pressed while it is still there leaves the document instead of landing inside <main>.
    await expect(page.locator('#main-content [aria-busy="true"]'), `${path}: the content is loaded`).toHaveCount(0)
    await page.keyboard.press('Tab')
    const skip = page.getByRole('link', { name: msg('Admin.shell.skipToContent') })
    await expect(skip, path).toBeFocused()
    // Really visible when focused (focus:not-sr-only), not a clipped 1px box.
    const box = await skip.boundingBox()
    expect(box?.width ?? 0, path).toBeGreaterThan(40)

    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#main-content$/)
    await page.keyboard.press('Tab')
    expect(
      await page.evaluate(() => document.getElementById('main-content')?.contains(document.activeElement) ?? false),
      `${path}: the Tab after the skip link must land inside <main>`,
    ).toBe(true)
  }
})

test('removing a filter with its chip: the select follows the new URL, and the next "Filter" does not bring it back', async ({
  adminPage: page,
  backend,
}) => {
  // Next keeps the page's React tree when only the query changes; a `defaultValue` input used to keep the old value here.
  // The chip names the category as the admin's category list does; a post carries it in the post's own language.
  const [category] = await backend.adminCategories()
  await page.goto(`/admin?cat=${category.slug}&sort=views`)
  await expect(page.getByLabel(msg('Admin.editor.categoryLabel'))).toHaveValue(category.slug)

  await page
    .getByRole('link', {
      name: new RegExp(
        `${escapeRegExp(msg('Admin.dashboard.activeFilters.category', { name: category.name }))}.*${escapeRegExp(msg('Admin.dashboard.activeFilters.remove'))}`,
      ),
    })
    .click()
  await expect(page).toHaveURL(/\/admin\?sort=views$/)
  await expect(page.getByLabel(msg('Admin.editor.categoryLabel'))).toHaveValue('')
  await expect(page.getByLabel(msg('Admin.dashboard.toolbar.sort'))).toHaveValue('views')

  // A GET form always sends the search box, even when empty: `q=` in the URL means the page moved on after submitting. `exact`: the Playwright
  // string name matches partially, and each row now has a button carrying the post title in its name.
  await page.getByRole('button', { name: msg('Admin.dashboard.toolbar.filter'), exact: true }).click()
  await expect(page).toHaveURL(/[?&]q=/)
  expect(new URL(page.url()).searchParams.get('cat')).toBe('')
  expect(new URL(page.url()).searchParams.get('sort')).toBe('views')
})

test('no admin page overflows horizontally', async ({ adminPage: page, isMobile, backend }) => {
  const [post] = await backend.adminPosts()
  const [series] = await backend.adminSeries()
  const routes = [
    '/admin',
    '/admin?status=draft',
    `/admin?q=${SEARCH_TERM}`,
    // Sort by "Recently edited" (adds an "edited <date>" line on each row).
    '/admin?sort=updated',
    '/admin/topics',
    `/admin?cat=${CATEGORIES.garden.slug}&sort=views`,
    '/admin/series',
    ...(series ? [`/admin/series/${series.id}`] : []),
    '/admin/curated',
    '/admin/gallery',
    '/admin/comments',
    '/admin/comments?status=all',
    '/admin/comments?status=deleted',
    '/admin/comments?q=e2e',
    ...(post ? [`/admin/comments?post=${post.id}`] : []),
    '/admin/users',
    '/admin/users?role=user&status=active',
    '/admin/posts/new',
    ...(post ? [`/admin/posts/${post.id}/edit`] : []),
    // Full-page preview (no sidebar, the post at the blog's reading width).
    ...(post ? [`/admin/posts/${post.id}/preview`] : []),
  ]

  for (const width of isMobile ? [320, 390] : [1024, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    for (const path of routes) {
      await page.goto(path)
      const { scrollWidth, clientWidth } = await horizontalExtent(page)
      expect.soft(scrollWidth, `${path} @${width}px overflows horizontally`).toBeLessThanOrEqual(clientWidth)
    }
  }
})
