import { POSTS, SERIES } from './fixtures/vi/dataset.mjs'
import { expect, test } from './support/fixtures'
import { applyLocale, localePath, msg } from './support/i18n'
import { seriesNav } from './support/left-rail'
import { visibleHeaderHeight } from './support/reader'

/** The fixed words in front of the part numbers of the series block ("Series · Part"). */
const SERIES_BLOCK_PREFIX = msg('Site.seriesBlock.partOf', { current: 1, total: 1 }).split(' 1/')[0]

test.describe('Post in a series', () => {
  test('the "Part n/m" series block and PostNav follow the parts, on a middle part', async ({ page, backend }) => {
    const series = (await backend.series(SERIES.balcony.slug))!
    const parts = series.posts
    expect(parts.length, 'at least 3 parts are needed to have a middle part').toBeGreaterThanOrEqual(3)
    const current = parts[1]

    await page.goto(localePath(`/posts/${current.slug}`))
    const block = await seriesNav(page, series.title)
    await expect(block).toContainText(msg('Site.seriesBlock.partOf', { current: 2, total: parts.length }))
    // The series title is the summary of the group (not a link any more); the Overview row leads to the series page.
    await expect(block.getByRole('link', { name: msg('Site.reader.seriesOverview') })).toHaveAttribute(
      'href',
      localePath(`/series/${series.slug}`),
    )

    // One numbered row per part in reading order (the Overview row is not a list item); the part being read is not a link and carries aria-current.
    const rows = block.getByRole('listitem')
    await expect(rows).toHaveCount(parts.length)
    for (const [index, part] of parts.entries()) await expect(rows.nth(index)).toContainText(part.title)
    const reading = block.locator('li[aria-current="true"]')
    await expect(reading).toHaveText(`2 ${current.title} ${msg('Site.seriesBlock.currentPart')}`)
    await expect(reading.getByRole('link')).toHaveCount(0)

    const nav = page.getByRole('navigation', { name: msg('Site.postNav.navLabel') })
    const previous = nav.getByRole('link', {
      name: `${msg('Site.postNav.previousPart', { title: series.title })} ${parts[0].title}`,
    })
    const next = nav.getByRole('link', { name: `${msg('Site.postNav.nextPart', { title: series.title })} ${parts[2].title}` })
    await expect(previous).toHaveAttribute('href', localePath(`/posts/${parts[0].slug}`))
    await expect(next).toHaveAttribute('href', localePath(`/posts/${parts[2].slug}`))

    // Moving on with PostNav: part 3 says by itself that it is part 3.
    await next.click()
    await expect(page).toHaveURL(new RegExp(`/posts/${parts[2].slug}$`))
    await expect(await seriesNav(page, series.title)).toContainText(
      msg('Site.seriesBlock.partOf', { current: 3, total: parts.length }),
    )
  })

  test('the first part has only "next part", the last part only "previous part" — posts are not mixed in by date', async ({
    page,
    backend,
  }) => {
    const series = (await backend.series(SERIES.balcony.slug))!
    const parts = series.posts
    const nav = page.getByRole('navigation', { name: msg('Site.postNav.navLabel') })

    await page.goto(localePath(`/posts/${parts[0].slug}`))
    await expect(nav.getByRole('link')).toHaveCount(1)
    await expect(nav.getByRole('link')).toHaveAccessibleName(
      `${msg('Site.postNav.nextPart', { title: series.title })} ${parts[1].title}`,
    )

    await page.goto(localePath(`/posts/${parts.at(-1)!.slug}`))
    await expect(nav.getByRole('link')).toHaveCount(1)
    await expect(nav.getByRole('link')).toHaveAccessibleName(
      `${msg('Site.postNav.previousPart', { title: series.title })} ${parts.at(-2)!.title}`,
    )
  })

  test('a standalone post: PostNav follows time, there is no series block', async ({ page, backend }) => {
    const posts = await backend.publishedPosts()
    // A standalone post has both a newer post (at - 1) and an older post (at + 1) in the newest-first list.
    const at = posts.findIndex((post, i) => !post.series && i > 0 && i < posts.length - 1)
    expect(at, 'a standalone post in the middle of the list is needed').toBeGreaterThan(-1)
    const post = posts[at]

    await page.goto(localePath(`/posts/${post.slug}`))
    await expect(page.getByRole('navigation').filter({ hasText: SERIES_BLOCK_PREFIX })).toHaveCount(0)
    const nav = page.getByRole('navigation', { name: msg('Site.postNav.navLabel') })
    await expect(nav.getByRole('link', { name: `${msg('Site.postNav.previous')} ${posts[at + 1].title}` })).toHaveAttribute(
      'href',
      localePath(`/posts/${posts[at + 1].slug}`),
    )
    await expect(nav.getByRole('link', { name: `${msg('Site.postNav.next')} ${posts[at - 1].title}` })).toHaveAttribute(
      'href',
      localePath(`/posts/${posts[at - 1].slug}`),
    )
  })
})

test.describe('Share', () => {
  test('Facebook, LinkedIn, X point to the exact canonical URL, open in a new tab without an opener', async ({
    page,
    isMobile,
  }) => {
    await page.goto(localePath(`/posts/${POSTS.long}`))
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href')
    // The post is written in the default language, so its canonical is the URL without a locale prefix (lib/metadata.ts);
    // the share links follow the canonical.
    expect(canonical).toMatch(new RegExp(`^https?://[^/]+/posts/${POSTS.long}$`))
    const title = (await page.getByRole('heading', { level: 1 }).textContent())!.trim()

    const iconRow = page.getByRole('list', { name: msg('Site.share.label') })
    let share = iconRow
    if (isMobile) {
      // The icon row is drawn from `sm` (`max-sm:hidden`). A phone has the Share menu instead, in the hero and in the toolbar after the
      // article: open the hero's, its list holds the same three links.
      await expect(iconRow).toHaveCount(0)
      const menu = page.locator('[data-reader-hero] details')
      await expect(menu).toHaveCount(1)
      await menu.locator('summary').click()
      share = menu.getByRole('list')
    } else {
      // One share list, in the reading rail aside: its sticky column at 1440, the toolbar under the article below the rail breakpoint.
      await expect(
        page
          .getByRole('complementary', { name: msg('Site.reader.railLabel') })
          .getByRole('list', { name: msg('Site.share.label') }),
      ).toHaveCount(1)
      await expect(share).toHaveCount(1)
    }
    const targets = [
      { name: msg('Site.share.shareOn', { target: 'Facebook' }), host: 'www.facebook.com', param: 'u' },
      { name: msg('Site.share.shareOn', { target: 'LinkedIn' }), host: 'www.linkedin.com', param: 'url' },
      { name: msg('Site.share.shareOn', { target: 'X' }), host: 'x.com', param: 'url' },
    ]
    for (const target of targets) {
      const link = share.getByRole('link', { name: target.name })
      await expect(link).toHaveAttribute('target', '_blank')
      const rel = (await link.getAttribute('rel')) ?? ''
      expect(rel.split(/\s+/)).toEqual(expect.arrayContaining(['noopener', 'noreferrer']))
      const href = new URL((await link.getAttribute('href'))!)
      expect(href.host).toBe(target.host)
      expect(href.searchParams.get(target.param), target.name).toBe(canonical)
    }
    const x = new URL((await share.getByRole('link', { name: msg('Site.share.shareOn', { target: 'X' }) }).getAttribute('href'))!)
    expect(x.searchParams.get('text')).toBe(title)
  })

  test('"Copy link" copies the exact canonical URL; the message turns itself off, and a later copy is announced again', async ({
    page,
    context,
    baseURL,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL })
    await page.goto(localePath(`/posts/${POSTS.long}`))
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href')

    // Exactly one button on the page, and it is in the hero (the right column keeps only the share icons).
    const copy = page.getByRole('button', { name: msg('Site.share.copyLink') })
    await expect(copy).toHaveCount(1)
    await expect(page.locator('[data-reader-hero]').getByRole('button', { name: msg('Site.share.copyLink') })).toHaveCount(1)
    // The status region of this very button (a sibling in the same wrapper, absolutely positioned so it does not reflow the hero row), present and empty before the click.
    const status = copy.locator('xpath=..').getByRole('status')
    await expect(status).toHaveText('')

    await copy.click()
    await expect(status).toHaveText(msg('Site.share.copied'))
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(canonical)

    // The message turns itself off after about three seconds (COPY_LINK_FEEDBACK_MS), so a later copy is a fresh change of the
    // live region — a screen reader reads it again. Previously the message stayed forever and the second time was silent.
    await expect(status).toHaveText('', { timeout: 6_000 })
    await copy.click()
    await expect(status).toHaveText(msg('Site.share.copied'))
  })
})

test.describe('Table of contents and the # mark of headings', () => {
  test('below the reading rail (390 and 1024): the table of contents is a closed <details>, tap the label to open', async ({
    page,
    isMobile,
  }) => {
    // The mobile project is 390 wide; the desktop project is narrowed to 1024 (two columns, still below the rail breakpoint).
    if (!isMobile) await page.setViewportSize({ width: 1024, height: 900 })
    await page.goto(localePath(`/posts/${POSTS.long}`))
    const toc = page.getByRole('navigation', { name: msg('Site.article.toc') })
    const details = toc.locator('details')
    const links = toc.getByRole('link', { includeHidden: true })

    // The post has three or more entries (MIN_TOC_ENTRIES); <details> is closed in the HTML at every width.
    expect(await links.count()).toBeGreaterThanOrEqual(3)
    await expect(details).not.toHaveAttribute('open')

    // Collapsed at every width below the rail: the links are hidden (content-visibility: hidden), the first paragraph of the post
    // sits right under the table of contents. There is no always-open variant any more (the md breakpoint was removed).
    await expect(links.first()).toBeHidden()
    await toc.getByText(msg('Site.article.toc'), { exact: true }).click()
    await expect(details).toHaveAttribute('open', '')
    await expect(links.first()).toBeVisible()
    // The whole label row is the tap target: at least 44px tall.
    expect((await toc.locator('summary').boundingBox())!.height).toBeGreaterThanOrEqual(44)
    // The rail copy of the list is not drawn: exactly one table of contents is visible.
    await expect(page.getByRole('navigation', { name: msg('Site.article.toc') })).toHaveCount(1)
  })

  test('from the reading rail breakpoint (1440): the table of contents is the plain list of the right rail, always open, no <details>', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'The right rail column exists only on a desktop window')
    await page.goto(localePath(`/posts/${POSTS.long}`))
    const rail = page.getByRole('complementary', { name: msg('Site.reader.railLabel') })
    const toc = page.getByRole('navigation', { name: msg('Site.article.toc') })
    await expect(rail.getByRole('navigation', { name: msg('Site.article.toc') })).toHaveCount(1)
    expect(await toc.getByRole('link').count()).toBeGreaterThanOrEqual(3)
    await expect(toc.getByRole('link').first()).toBeVisible()
    await expect(toc.locator('details')).toHaveCount(0)
    await expect(toc.locator('summary')).toHaveCount(0)
  })

  test('the # mark shows on the heading just jumped to (:target), and always shows on devices that cannot hover', async ({
    page,
  }) => {
    await page.goto(localePath(`/posts/${POSTS.long}`))
    const headings = page.locator('.prose :is(h2, h3, h4)')
    const touch = await page.evaluate(() => matchMedia('(hover: none)').matches)

    // At rest: hidden when hovering is possible (only shown on hovering the heading), always shown on touch screens.
    await expect(headings.nth(0).locator('.heading-anchor')).toHaveCSS('opacity', touch ? '1' : '0')

    const id = await headings.nth(1).getAttribute('id')
    await page.goto(localePath(`/posts/${POSTS.long}#${encodeURIComponent(id!)}`))
    await expect(headings.nth(1).locator('.heading-anchor')).toHaveCSS('opacity', '1')
    // Only the target heading: other headings stay as at rest.
    await expect(headings.nth(0).locator('.heading-anchor')).toHaveCSS('opacity', touch ? '1' : '0')
  })

  test('the current entry follows the scroll position, the #entry in the URL and the Back button; wide screen: the table of contents is in the right rail', async ({
    page,
  }, testInfo) => {
    const path = localePath(`/posts/${POSTS.long}`)
    await page.goto(path)
    const toc = page.getByRole('navigation', { name: msg('Site.article.toc') })
    const headings = page.locator('article div.prose h2')
    const ids = await headings.evaluateAll((nodes) => nodes.map((node) => node.id))
    expect(ids.length, 'at least four h2 entries are needed').toBeGreaterThanOrEqual(4)
    // By href, not by role: on a phone the table of contents is collapsed and the links are not in the accessibility tree.
    const link = (id: string) => toc.locator(`a[href="#${encodeURIComponent(id)}"]`)
    const current = toc.locator('a[aria-current]')
    const desktop = testInfo.project.name !== 'mobile'
    // The sticky header height, which useStickyHeader measures after hydration.
    const headerVar = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--site-header-h'))
    await expect.poll(headerVar).toMatch(/^\d+(\.\d+)?px$/)
    const headerHeight = Number.parseFloat(await headerVar())

    if (desktop) {
      // The right column, beside the body column (not the whole article: the hero and the right column are inside it), inside
      // the right aside and not overflowing the viewport.
      const column = (await page.locator('[data-reader-body]').boundingBox())!
      const aside = (await page.getByRole('complementary', { name: msg('Site.reader.railLabel') }).boundingBox())!
      const box = (await toc.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(column.x + column.width)
      expect(box.x).toBeGreaterThanOrEqual(aside.x - 0.5)
      expect(box.x + box.width).toBeLessThanOrEqual(aside.x + aside.width + 0.5)
      expect(box.x + box.width).toBeLessThanOrEqual(await page.evaluate(() => document.documentElement.clientWidth))
    }

    // Scrolling, URL unchanged: the heading that just passed the reading line is the current entry, and only it.
    await headings.nth(1).evaluate((node) => node.scrollIntoView())
    await expect(link(ids[1])).toHaveAttribute('aria-current', 'location')
    await expect(current).toHaveCount(1)
    // Sticky: still inside the viewport once the top of the post has scrolled past, never under the header (its VISIBLE height: 0 while
    // it has slid away on the scroll down), and fits the viewport. The exact offset (visible header height + 24px) is NOT asserted on
    // this nav: the sticky container of the rail starts with the progress meter, so the nav's own top is the container's top plus the
    // meter. e2e/post-layout.spec.ts (d) asserts it on `[data-rail-sticky]`.
    if (desktop) {
      await expect(toc).toBeInViewport()
      const box = (await toc.boundingBox())!
      expect(box.y).toBeGreaterThanOrEqual(await visibleHeaderHeight(page))
      expect(box.y + box.height).toBeLessThanOrEqual(await page.evaluate(() => window.innerHeight))
    }

    // Click an entry: the URL carries #entry, the browser jumps there, that entry is highlighted. On a phone the collapsed table of contents is opened first.
    if (!desktop) await toc.getByText(msg('Site.article.toc'), { exact: true }).click()
    await link(ids[3]).click()
    await expect(page).toHaveURL(new RegExp(`#${encodeURIComponent(ids[3])}$`))
    await expect(headings.nth(3)).toBeInViewport()
    // The anchor stops below the header: scroll-padding-top (the header height) plus a 32px scroll-margin.
    expect((await headings.nth(3).boundingBox())!.y).toBeGreaterThanOrEqual(headerHeight + 32 - 1)
    await expect(link(ids[3])).toHaveAttribute('aria-current', 'location')

    // A #entry link someone else sent, on the same page: only the hash changes.
    await page.goto(`${path}#${encodeURIComponent(ids[0])}`)
    await expect(link(ids[0])).toHaveAttribute('aria-current', 'location')

    // Back: returns to the previous #entry (the browser restores the scroll position too), the table of contents follows.
    await page.goBack()
    await expect(page).toHaveURL(new RegExp(`#${encodeURIComponent(ids[3])}$`))
    await expect(link(ids[3])).toHaveAttribute('aria-current', 'location')
    await expect(current).toHaveCount(1)
  })
})

test.describe('Views', () => {
  /**
   * A fresh context (empty sessionStorage) with its own user agent for this run: the
   * /api/views route dedupes by IP + user agent + post within 30 minutes, so two projects — or two runs
   * back to back — with the same UA would be counted only once, exactly as designed.
   */
  test('opening a post in a new session makes the backend add exactly one view; reloading does not count again', async ({
    browser,
    page: blank,
    backend,
    baseURL,
  }, testInfo) => {
    // The post with the fewest views: this test must write (+1 per project per run), and piling every
    // write onto one fixed post would soon push that post over the threshold that shows "N views" (>= 10) on the shared stack.
    const [least] = (await backend.publishedPosts()).sort(
      (a, b) => (a.viewCount ?? 0) - (b.viewCount ?? 0) || a.slug.localeCompare(b.slug),
    )
    const slug = least.slug
    const before = (await backend.post(slug)).viewCount ?? 0

    // The browser's real UA with an extra suffix of its own: still a "reader" to the bot filter. Headless Chrome calls itself
    // "HeadlessChrome", which the route treats as a bot, so it is changed back to "Chrome".
    const browserAgent = (await blank.evaluate(() => navigator.userAgent)).replace('HeadlessChrome', 'Chrome')
    const userAgent = `${browserAgent} blog-e2e/${testInfo.project.name}-${Date.now()}`
    const context = await browser.newContext({ baseURL, userAgent })
    await applyLocale(context)
    const page = await context.newPage()
    try {
      const beacon = page.waitForResponse(
        (response) => response.url().endsWith('/api/views') && response.request().method() === 'POST',
      )
      await page.goto(localePath(`/posts/${slug}`))
      const response = await beacon
      expect(response.status()).toBe(204)
      // Opened by direct URL so there is no referrer: the body is just the slug (with a referrer a second line, the host, is added).
      expect(response.request().postData()).toBe(slug)

      // The backend counts after the route has returned 204 (`after()`), so wait instead of reading immediately.
      await expect.poll(async () => (await backend.post(slug)).viewCount, { timeout: 15_000 }).toBe(before + 1)

      // Same session: sessionStorage remembers the post already counted, no second beacon.
      let again = 0
      page.on('request', (request) => {
        if (request.url().endsWith('/api/views')) again += 1
      })
      await page.reload()
      await page.waitForLoadState('networkidle')
      expect(again, 'the second beacon in the same session').toBe(0)
      expect((await backend.post(slug)).viewCount).toBe(before + 1)
    } finally {
      await context.close()
    }
  })
})
