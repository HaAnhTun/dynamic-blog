import type { Page } from '@playwright/test'
import { CATEGORIES, POSTS, SEARCH_TERM } from './fixtures/vi/dataset.mjs'
import { createTemporaryPost, loginAsAdmin, msgStart, removeTemporaryPost, type TemporaryPost } from './support/admin'
import { COMMENT_TEXT, commentArticle, openComments } from './support/comments'
import { expect, test } from './support/fixtures'
import {
  accountButton,
  headerLoginLink,
  loginWithGitHub,
  mockUser,
  newUserContext,
  readerLogin,
  type ReaderName,
} from './support/github'
import { PUBLIC_ROUTES } from './support/frame'
import { expectNoOverflowNow, horizontalExtent, setLayoutWidth, waitForHydration } from './support/page'
import { applyLocale, msg, localePath } from './support/i18n'
import { openLeftRail } from './support/left-rail'

/**
 * No public page scrolls horizontally: the document's `scrollWidth` does not
 * exceed the layout viewport width (`clientWidth` — see horizontalExtent for why not `innerWidth`).
 * The public pages are measured here at 320 (the smallest phone still common) and 390 (the project's own viewport), by the mobile
 * project; their wider windows, 768 to 1920, are measured by e2e/site-frame.spec.ts on a list that holds every one of these pages.
 *
 * Post pages have three layouts (one column, two columns from 1024, three columns from 1088) inside a frame that is 1400px at most, so
 * they are measured at the widths of postWidths: together the two projects cover 320, 390, 768, 1024, 1280, 1440 and 1920. Chrome
 * cannot make a window narrower than about 500px, so the 320 and 390 runs need the phone emulation of the mobile project.
 */
const ROUTES = PUBLIC_ROUTES

/** The widths a post page is measured at, per project (together: 320, 390, 768, 1024, 1280, 1440, 1920). */
function postWidths(isMobile: boolean): number[] {
  return isMobile ? [320, 390, 768, 1024] : [768, 1024, 1280, 1440, 1920]
}

/** A post with a table wider than the text column at 320px (a cell with unbreakable inline code): see the last test of the file. */
const WIDE_TABLE_POST = POSTS.wideTable

async function expectNoOverflow(page: Page, path: string, widths: number[]): Promise<void> {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(localePath(path))
    await expectNoOverflowNow(page, `${path} @${width}px`)
  }
}

test.describe('No horizontal overflow', () => {
  test('the measurement catches horizontal overflow (negative control)', async ({ page, isMobile }) => {
    const width = isMobile ? 320 : 1440
    await page.setViewportSize({ width, height: 800 })
    await page.goto(localePath('/writing'))
    // Hydration first: React replaces the children of `main` while it takes the page over and the block below would vanish with them
    // (scrollWidth 1425 against clientWidth 1440: no overflow to catch).
    await waitForHydration(page.locator('main'))
    await page.evaluate((wide) => {
      const block = document.createElement('div')
      block.style.cssText = `width:${wide}px;height:1px`
      document.querySelector('main')!.append(block)
    }, width + 280)
    const { scrollWidth, clientWidth } = await horizontalExtent(page)
    // The layout viewport does not stretch with the content (a vertical scrollbar, if any, only narrows it).
    expect(clientWidth).toBeLessThanOrEqual(width)
    expect(scrollWidth).toBeGreaterThan(clientWidth)
  })

  for (const path of ROUTES) {
    test(path, async ({ page, isMobile }) => {
      test.skip(!isMobile, 'the phone widths are the mobile project; e2e/site-frame.spec.ts measures 768 to 1920')
      await expectNoOverflow(page, path, [320, 390])
    })
  }

  // The quick search panel is a full-screen sheet below 640px. /search does not open the panel (the button puts the cursor in the page's box).
  test('with the quick search panel open and showing results: no page overflows horizontally at 390px', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'The full-screen sheet exists only below 640px')
    test.setTimeout(240_000)
    await page.setViewportSize({ width: 390, height: 800 })
    for (const path of ROUTES.filter((route) => !route.startsWith('/search'))) {
      await page.goto(localePath(path))
      await expect(headerLoginLink(page), path).toBeVisible()
      await page
        .getByRole('banner')
        .getByRole('link', { name: msg('Site.search.heading') })
        .click()
      const dialog = page.getByRole('dialog', { name: msg('Site.search.heading') })
      const field = dialog.getByRole('combobox')
      await expect(field, path).toBeFocused()
      // A backend that answers after the 3 s of the suggest route (this loop searches on every public page, on a machine that may be busy)
      // makes the panel say it could not search right now (a 504, nothing to do with the layout): clear the box and ask again. Each
      // attempt that ends on the panel's own alert fails with what the panel said, so the final message tells a timeout (could not search)
      // from the search-client limiter (too many searches, a 429: a stack whose limit was not relaxed, see DEVELOPMENT.md) and from no answer.
      await expect(async () => {
        await field.fill('')
        await field.fill(SEARCH_TERM)
        const results = dialog.getByRole('group', { name: msg('Site.about.readNextLinks.writing') })
        const alert = dialog.getByRole('alert')
        await expect(results.or(alert), 'the panel shows neither results nor an alert within 8 s').toBeVisible({ timeout: 8_000 })
        if (await alert.isVisible()) {
          const said = (await alert.innerText()).trim()
          const state = said.includes(msg('Site.palette.unavailable.rateLimited'))
            ? 'rate limited (429, the search-client limiter)'
            : 'could not search (a timeout or a backend error)'
          throw new Error(`the panel is in the "${state}" state: ${said}`)
        }
      }, path).toPass({ timeout: 40_000 })
      await expectNoOverflowNow(page, `${path} + quick search panel @390px`)
    }
  })

  test('every post (code block, table, long heading)', async ({ page, isMobile, backend }) => {
    test.setTimeout(300_000)
    for (const post of await backend.publishedPosts()) {
      await expectNoOverflow(page, `/posts/${post.slug}`, postWidths(isMobile))
    }
  })

  test('the hero "Copy link" failure sentence wraps inside the window at 320px and 390px (no overflow)', async ({ page }) => {
    // A clipboard that rejects: the failure sentence is the longest text the hero action row ever shows, and it does not switch itself off.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error('denied')) },
      })
    })
    for (const width of [320, 390]) {
      await page.goto(localePath(`/posts/${POSTS.long}`))
      // The sentence is compared with the page width below: a 320px case measures a 320px page in both projects (setLayoutWidth).
      await setLayoutWidth(page, width, 800)
      await page
        .locator('[data-reader-hero]')
        .getByRole('button', { name: msg('Site.share.copyLink') })
        .click()
      const status = page
        .locator('[data-reader-hero]')
        .getByRole('status')
        .filter({ hasText: msg('Site.share.copyFailed') })
      await expect(status).toBeVisible()
      const box = await status.boundingBox()
      expect(box!.x + box!.width, `${width}px: the failure sentence ends inside the window`).toBeLessThanOrEqual(width)
      await expectNoOverflowNow(page, `failed copy @${width}px`)
    }
  })

  test('a markdown table scrolls inside its own frame, the page does not overflow horizontally', async ({ page, isMobile }) => {
    // A table wider than the text column once pushed the whole page into horizontal scrolling at 320px (a 343px table in a 320px frame).
    // lib/markdown.tsx wraps each table in its own scroll frame (role="region", tabindex=0): the page
    // does not overflow, while the table scrolls inside the frame, including by keyboard.
    await expectNoOverflow(page, `/posts/${WIDE_TABLE_POST}`, postWidths(isMobile))

    const frame = page
      .getByRole('main')
      .getByRole('region')
      .filter({ has: page.locator('table') })
      .first()
    await expect(frame).toHaveAttribute('tabindex', '0')
    if (isMobile) {
      await page.setViewportSize({ width: 320, height: 800 })
      const { scrollWidth, clientWidth } = await frame.evaluate((node) => ({
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
      }))
      expect(scrollWidth, 'the table is wider than its frame: the frame must scroll').toBeGreaterThan(clientWidth)
    }
  })
})

/**
 * A title of 80 characters with no space (the case the sidebar has to survive: it prints post titles in a 260px column, one line each,
 * cut with an ellipsis, and in the closed card of a phone). A temporary post with that title is published; it is the newest post of its
 * category, so it is listed in the sidebar of every other post of that category, and its own page carries it in the headline. Both pages
 * are measured, with the closed sidebar card opened where there is one (`[data-rail-phone] > summary`), and the row of the neighbour is
 * checked for the ellipsis (`scrollWidth > clientWidth` on its `[data-tip-text]`).
 */
test.describe('No horizontal overflow with a long unbroken title in the left rail', () => {
  const LONG_TITLE = `E2E${'W'.repeat(77)}`
  let post: TemporaryPost | undefined
  /** The category id the temporary post was created in, and a published post of the same category to read it from. */
  let neighbour: string | undefined
  let neighbourStandalone = false

  test.beforeAll(async ({ browser, backend }, testInfo) => {
    // A category of the dataset with posts outside any series: their sidebar lists the posts of the category.
    const category = (await backend.adminCategories()).find((item) => item.slug === CATEGORIES.garden.slug)!
    const draft = await backend.createDraftPost({
      title: LONG_TITLE,
      excerpt: 'Temporary post of the E2E suite; deleted at the end of the spec.',
      content: `## Temporary post

Temporary post of the E2E suite (long title), created at ${Date.now()}; deleted when the spec finishes.
`,
      categoryId: category.id,
    })
    post = { id: draft.id, slug: draft.slug, title: LONG_TITLE }
    const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL })
    try {
      await applyLocale(context)
      const admin = await context.newPage()
      await loginAsAdmin(admin)
      await admin.goto(`/admin/posts/${post.id}/edit`)
      await admin.getByRole('button', { name: msg('Admin.posts.row.publish'), exact: true }).click()
      await expect(admin.getByRole('status').first()).toHaveText(msgStart('Admin.editor.state.publishedAt'))
    } finally {
      await context.close()
    }
    // Prefer a post outside any series: its rail lists the posts of the category, where the long title shows. Never the post just
    // before the temporary one in time: its PostNav card at the end of the page would print the title too, and that card
    // (outside the left rail) is not what this test is about.
    const published = (await backend.publishedPosts()).filter((item) => item.slug !== post!.slug)
    const others = published.filter((item, index) => index > 0 && item.category?.id === category.id)
    const standalone = others.find((item) => !item.series)
    neighbour = (standalone ?? others[0])?.slug
    neighbourStandalone = standalone !== undefined
  })

  test.afterAll(async ({ browser, backend }, testInfo) => {
    if (post) await removeTemporaryPost(browser, backend, testInfo, post)
  })

  test('the post itself and a neighbour of its category, at every width, with the left rail open', async ({ page, isMobile }) => {
    if (!post) throw new Error('The temporary post was not created (beforeAll failed)')
    expect(neighbour, 'a published post in the category of the temporary post').toBeTruthy()
    expect(neighbourStandalone, 'a neighbour outside any series, whose sidebar prints the long title').toBe(true)
    for (const slug of [post.slug, neighbour!]) {
      for (const width of postWidths(isMobile)) {
        await page.setViewportSize({ width, height: 800 })
        await page.goto(localePath(`/posts/${slug}`))
        // Below lg the sidebar is a closed card: open it (the lookup is the card's own summary, never a bare `summary`, which would match
        // the series and category groups of the desktop copy too), its list is where the long title is printed.
        const rail = await openLeftRail(page)
        if (slug === neighbour) {
          // Not a vacuous run: the long title really is printed in the sidebar of the neighbour, on ONE line cut by an ellipsis.
          const title = rail.getByText(LONG_TITLE).filter({ visible: true }).first()
          await expect(title).toBeVisible()
          const cut = await title.evaluate((node) => ({ scroll: node.scrollWidth, client: node.clientWidth }))
          expect(cut.scroll, `/posts/${slug} @${width}px: the long title is cut by an ellipsis`).toBeGreaterThan(cut.client)
          await expect(title).toHaveCSS('text-overflow', 'ellipsis')
        }
        await expectNoOverflowNow(page, `/posts/${slug} with the long title @${width}px`)
      }
    }
  })
})

/**
 * Signed in: the post page with the full comment section — URLs and long
 * words that cannot break, one indented reply — measured with the reply form and the account panel both open, with the edit
 * form open, with the delete confirmation open; and /profile. Comments are built through the API on a temporary post (deleted in `afterAll`).
 */
test.describe('No horizontal overflow when signed in', () => {
  let post: TemporaryPost | undefined
  let texts: { url: string; word: string; mine: string } | undefined
  /** Bob's `profileSlug`, from the comment the API itself returns. */
  let bobProfile: string | undefined

  test.beforeAll(async ({ browser, backend }, testInfo) => {
    post = await createTemporaryPost(browser, backend, testInfo, 'overflow')
    const api = async (name: ReaderName) => {
      const session = await newUserContext(browser, readerLogin(name, testInfo.project.name), testInfo)
      await session.context.close()
      return backend.asUser(session.tokens.accessToken)
    }
    const bob = await api('bob')
    const alice = await api('alice')
    const stamp = Date.now()
    texts = {
      url: `Long link ${stamp} https://example.com/${'duong-dan-rat-dai-'.repeat(12)}?q=${'x'.repeat(80)}`,
      word: `Long word ${stamp} ${'Supercalifragilisticexpialidocious'.repeat(6)}`,
      mine: `Alice's comment for opening the edit form and the delete confirmation ${stamp}`,
    }
    const root = await bob.addComment(post.slug, texts.url)
    bobProfile = root.author?.profileSlug ?? undefined
    await alice.reply(root.id, texts.word)
    await alice.addComment(post.slug, texts.mine)
  })

  test.afterAll(async ({ browser, backend }, testInfo) => {
    if (post) await removeTemporaryPost(browser, backend, testInfo, post)
  })

  test('the post page with the reply form and account panel, the edit form, the delete confirmation open; /profile', async ({
    page,
    isMobile,
    reader,
  }, testInfo) => {
    if (!post || !texts) throw new Error('The temporary post was not created (beforeAll failed)')
    const { slug } = post
    const { url, word, mine } = texts
    const login = reader('alice')
    const name = mockUser(login).displayName!
    const bobName = mockUser(readerLogin('bob', testInfo.project.name)).displayName!
    const widths = isMobile ? [320, 390] : [1440]

    await page.goto(localePath(`/posts/${slug}`))
    await loginWithGitHub(page, login)
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto(localePath(`/posts/${slug}`))
      const section = await openComments(page, { signedIn: true, all: true })
      await expect(commentArticle(section, name, word)).toBeVisible()
      await expectNoOverflowNow(page, `/posts/${slug} @${width}px`)

      // The reply form open, at the same time as the account panel in the header.
      await commentArticle(section, bobName, url)
        .getByRole('button', { name: msg('Site.comments.item.reply'), exact: true })
        .click()
      await expect(section.getByLabel(COMMENT_TEXT.replyLabel, { exact: true })).toBeFocused()
      const account = accountButton(page, name)
      await account.click()
      await expect(account).toHaveAttribute('aria-expanded', 'true')
      await expect(section.getByLabel(COMMENT_TEXT.replyLabel, { exact: true })).toBeVisible()
      await expectNoOverflowNow(page, `reply form + account panel @${width}px`)
      await page.keyboard.press('Escape')
      await expect(account).toHaveAttribute('aria-expanded', 'false')

      // The edit form (opening it closes the reply form: only one is open at a time).
      const own = commentArticle(section, name, mine)
      await own.getByRole('button', { name: msg('Site.comments.item.edit'), exact: true }).click()
      await expect(section.getByLabel(COMMENT_TEXT.editLabel, { exact: true })).toBeFocused()
      await expectNoOverflowNow(page, `edit form @${width}px`)
      await own.getByRole('button', { name: msg('Site.comments.form.cancel'), exact: true }).click()

      // The in-place delete confirmation.
      await own.getByRole('button', { name: msg('Site.comments.item.delete'), exact: true }).click()
      await expect(own.getByRole('group', { name: msg('Site.comments.item.deleteConfirm') })).toBeVisible()
      await expectNoOverflowNow(page, `delete confirmation @${width}px`)
      await own.getByRole('button', { name: msg('Site.comments.form.cancel'), exact: true }).click()
    }

    // The profile of the signed-in user: avatar, name, @login, join date, "Sign out".
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto(localePath('/profile'))
      await expect(page.getByRole('main').getByRole('button', { name: msg('Site.account.signOut') })).toBeVisible()
      await expectNoOverflowNow(page, `/profile (signed in) @${width}px`)
    }

    // Bob's public profile: avatar, name, @login, join month.
    expect(bobProfile, 'the API returns the profileSlug of the comment author').toBeTruthy()
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto(localePath(`/u/${bobProfile}`))
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText(bobName)
      await expectNoOverflowNow(page, `/u/${bobProfile} @${width}px`)
    }
  })
})
