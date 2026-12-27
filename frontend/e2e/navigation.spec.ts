import type { Locator, Page } from '@playwright/test'
import { CATEGORIES, POSTS, SEARCH_TERM, SERIES, SKILL, TAGS } from './fixtures/vi/dataset.mjs'
import { expect, test } from './support/fixtures'
import { accountButton, headerLoginLink, loginWithGitHub, mockUser } from './support/github'
import {
  BROWSE_PATHS,
  CARD_PATHS,
  EXPLORE_CURRENT,
  NOT_FOUND_PATHS,
  POST_PATH,
  SKILL_PATHS,
  exploreLinks,
  openPage,
  openSiteSidebar,
  siteSidebar,
} from './support/frame'
import { localePath, msg } from './support/i18n'
import { openLeftRail } from './support/left-rail'
import { setLayoutWidth } from './support/page'

const NAV = [
  { label: msg('Site.footer.links.writing'), href: '/writing' },
  { label: msg('Site.footer.links.startHere'), href: '/start-here' },
  { label: msg('Site.footer.links.caseStudies'), href: '/case-studies' },
  { label: msg('Site.footer.links.skills'), href: '/skills' },
  { label: msg('Site.footer.links.about'), href: '/about' },
]

/** Page → the header entry carrying aria-current. null: no entry. */
const CURRENT: [path: string, current: string | null][] = [
  ['/', null],
  ['/writing', msg('Site.footer.links.writing')],
  [`/posts/${POSTS.wideTable}`, msg('Site.footer.links.writing')],
  ['/series', msg('Site.footer.links.writing')],
  [`/series/${SERIES.balcony.slug}`, msg('Site.footer.links.writing')],
  ['/topics', msg('Site.footer.links.writing')],
  ['/archive', msg('Site.footer.links.writing')],
  [`/categories/${CATEGORIES.garden.slug}`, msg('Site.footer.links.writing')],
  [`/tags/${TAGS.soil.slug}`, msg('Site.footer.links.writing')],
  ['/start-here', msg('Site.footer.links.startHere')],
  ['/case-studies', msg('Site.footer.links.caseStudies')],
  ['/skills', msg('Site.footer.links.skills')],
  [`/skills/${SKILL.slug}`, msg('Site.footer.links.skills')],
  ['/about', msg('Site.footer.links.about')],
  ['/gallery', msg('Site.footer.links.about')],
  ['/search', null],
]

test.describe('Header', () => {
  test('five entries, the right labels and targets, no more "Home"', async ({ page }) => {
    await page.goto(localePath('/writing'))
    const links = page.getByRole('navigation', { name: msg('Site.nav.mainLabel') }).getByRole('link')
    await expect(links).toHaveText(NAV.map((item) => item.label))
    for (const [index, item] of NAV.entries()) {
      await expect(links.nth(index)).toHaveAttribute('href', localePath(item.href))
    }
  })

  test('aria-current marks the right entry for each page; the site name carries it at "/"', async ({ page }) => {
    for (const [path, current] of CURRENT) {
      await page.goto(localePath(path))
      const marked = page.getByRole('navigation', { name: msg('Site.nav.mainLabel') }).locator('[aria-current="page"]')
      if (current === null) {
        await expect(marked, path).toHaveCount(0)
      } else {
        await expect(marked, path).toHaveText([current])
      }
      const siteName = page.getByRole('banner').locator(`a[href="${localePath('/')}"]`)
      if (path === '/') await expect(siteName, path).toHaveAttribute('aria-current', 'page')
      else await expect(siteName, path).not.toHaveAttribute('aria-current')
    }
    // /search belongs to no entry, but the search button marks itself.
    await expect(page.getByRole('link', { name: msg('Site.search.heading') })).toHaveAttribute('aria-current', 'page')
  })

  test('the "/" key opens the quick search panel; on /search it only puts the cursor in the box', async ({ page }) => {
    const field = page.getByLabel(msg('Site.search.form.keywordLabel'))

    await page.goto(localePath('/writing'))
    await expect(page.getByRole('banner').getByRole('link', { name: msg('Site.search.heading') })).toHaveAttribute(
      'aria-keyshortcuts',
      '/ Control+K Meta+K',
    )
    // The header's key listener is attached at hydration. The sign-in button only shows after the session answers, i.e.
    // after the header has hydrated: waiting for it means the "/" key does not land on an inert page.
    await expect(headerLoginLink(page)).toBeVisible()
    await page.keyboard.press('/')
    // No longer navigates to /search; the panel opens in place, "/" is not typed into the panel's box.
    const quick = page
      .getByRole('dialog', { name: msg('Site.search.heading') })
      .getByRole('combobox', { name: msg('Site.palette.inputLabel') })
    await expect(quick).toBeFocused()
    await expect(quick).toHaveValue('')
    await expect(page).toHaveURL(/\/writing$/)
    await page.keyboard.press('Escape')

    // With a query: the box does not grab focus (the reader is reading the results); "/" puts the cursor in the box, does not
    // navigate again and does not add "/" to the query.
    await page.goto(localePath(`/search?q=${SEARCH_TERM}`))
    await expect(headerLoginLink(page)).toBeVisible()
    await expect(field).not.toBeFocused()
    await page.keyboard.press('/')
    await expect(field).toBeFocused()
    await expect(field).toHaveValue(SEARCH_TERM)
    await expect(page).toHaveURL(new RegExp(`/search\\?q=${SEARCH_TERM}$`))

    // Inside the box, "/" is a character like any other.
    await field.press('End')
    await field.press('/')
    await expect(field).toHaveValue(`${SEARCH_TERM}/`)
  })

  test('at 320px the five entries sit on one row, with the real Inter font', async ({ page }) => {
    await page.goto(localePath('/writing'))
    await setLayoutWidth(page, 320, 640)
    const links = page.getByRole('navigation', { name: msg('Site.nav.mainLabel') }).getByRole('link')
    const layout = await links.evaluateAll(async (nodes) => {
      await document.fonts.ready
      return {
        tops: nodes.map((node) => Math.round(node.getBoundingClientRect().top)),
        rights: nodes.map((node) => node.getBoundingClientRect().right),
        font: getComputedStyle(nodes[0]).fontFamily,
        interLoaded: [...document.fonts].some((face) => /inter/i.test(face.family) && face.status === 'loaded'),
      }
    })
    expect(layout.font, 'the nav uses Inter').toMatch(/inter/i)
    expect(layout.interLoaded, 'the Inter font is loaded, not measured on a fallback font').toBe(true)
    expect(new Set(layout.tops).size, `top of the five entries: ${layout.tops.join(', ')}`).toBe(1)
    expect(Math.max(...layout.rights)).toBeLessThanOrEqual(320)
  })

  test('at 320px the top row stays one row when there is an account button: guest (sign-in button) and signed in (avatar)', async ({
    page,
    reader,
  }) => {
    await page.goto(localePath('/writing'))
    await setLayoutWidth(page, 320, 640)
    await expectHeaderRows(page, headerLoginLink(page))

    const login = reader('alice')
    await loginWithGitHub(page, login)
    await expectHeaderRows(page, accountButton(page, mockUser(login).displayName!))
  })

  test('a long site name is cut and the controls keep the first row at every phone width up to 767px: guest and signed in', async ({
    page,
    reader,
  }) => {
    test.setTimeout(120_000)
    // The site name is whatever the owner typed. Longer than any window here (90 characters), set in the page after hydration: React leaves
    // a text whose prop did not change alone. The controls are wider from 640px (the sign-in text, the language chevron, the bell, the
    // account name), which is the range a constant for their width gets wrong.
    const longName = `${'Long site name '.repeat(6)}end`.trim()
    const WIDTHS = [320, 360, 390, 639, 640, 700, 767]
    const walk = async (who: string, account: Locator) => {
      await expect(account).toBeVisible()
      const name = page.getByRole('banner').locator(`a[href="${localePath('/')}"] > span`)
      await name.evaluate((node, text) => void (node.textContent = text), longName)
      for (const width of WIDTHS) {
        // A step per width, so a failure names the window it was measured at.
        await test.step(`${who} at ${width}px`, async () => {
          // Media queries test the window, not the page: setLayoutWidth(767) gives a 782px window, where `md:` applies and the header is the
          // one row of a desktop. Only the narrow widths, far from a breakpoint, need the page to be the stated width; the others set the window.
          if (width < 600) await setLayoutWidth(page, width, 800)
          else await page.setViewportSize({ width, height: 800 })
          await expectHeaderRows(page, account)
          const cut = await name.evaluate((node) => ({ scroll: node.scrollWidth, client: node.clientWidth }))
          expect(cut.scroll, 'the long name is cut (the case measures the cut name)').toBeGreaterThan(cut.client)
        })
      }
    }

    await page.goto(localePath('/writing'))
    await walk('guest', headerLoginLink(page))

    const login = reader('alice')
    await loginWithGitHub(page, login)
    await page.goto(localePath('/writing'))
    await walk('signed in', accountButton(page, mockUser(login).displayName!))
  })
})

/** The fixed word before the colon in the accessible name of the theme button. */
const THEME_BUTTON_PREFIX = msg('Site.shell.themeToggle.title', { current: 'system' }).split(':')[0]

/**
 * The header at the current width: the site name, search, theme button and
 * account button on ONE row, the site name does not wrap, nothing goes past the right edge; the five nav entries on one
 * row below. Measured after the real Inter font has loaded, like the 320px test above.
 */
async function expectHeaderRows(page: Page, account: Locator): Promise<void> {
  const banner = page.getByRole('banner')
  await expect(account).toBeVisible()
  const controls = {
    'site name': banner.locator(`a[href="${localePath('/')}"]`),
    'search': banner.getByRole('link', { name: msg('Site.search.heading') }),
    theme: banner.getByRole('button', { name: new RegExp(`^${THEME_BUTTON_PREFIX}:`) }),
    account,
  }
  await page.evaluate(() => document.fonts.ready)
  const boxes: Record<string, { top: number; bottom: number; right: number; middle: number }> = {}
  for (const [label, control] of Object.entries(controls)) {
    const box = await control.boundingBox()
    expect(box, label).not.toBeNull()
    boxes[label] = { top: box!.y, bottom: box!.y + box!.height, right: box!.x + box!.width, middle: box!.y + box!.height / 2 }
  }
  const middles = Object.values(boxes).map((box) => box.middle)
  expect(Math.max(...middles) - Math.min(...middles), `vertical centers: ${JSON.stringify(boxes)}`).toBeLessThanOrEqual(2)
  const width = await page.evaluate(() => document.documentElement.clientWidth)
  for (const [label, box] of Object.entries(boxes))
    expect(box.right, `${label} goes past the right edge`).toBeLessThanOrEqual(width)
  // The site name on one line: its TEXT is no taller than one line (the link itself is a 44px tap row on a phone, so the text is
  // measured through a range, not the box of the link).
  const name = await controls['site name'].evaluate((node) => {
    const range = document.createRange()
    range.selectNodeContents(node)
    return { height: range.getBoundingClientRect().height, lineHeight: parseFloat(getComputedStyle(node).lineHeight) }
  })
  expect(name.height, 'the site name wraps').toBeLessThan(name.lineHeight * 1.5)

  const navTops = await page
    .getByRole('navigation', { name: msg('Site.nav.mainLabel') })
    .getByRole('link')
    .evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().top)))
  expect(navTops, 'five nav entries').toHaveLength(5)
  expect(new Set(navTops).size, `top of the five entries: ${navTops.join(', ')}`).toBe(1)
  expect(navTops[0], 'the nav sits on the row below the buttons').toBeGreaterThanOrEqual(
    Math.max(...Object.values(boxes).map((box) => box.bottom)),
  )
}

test.describe('Sidebar Explore group (BROWSE pages)', () => {
  /** The five rows with their hrefs under the locale of the run (`/writing` -> `/en/writing`). */
  const rows = () => exploreLinks().map((link) => ({ ...link, href: localePath(link.href) }))

  test('five links in a navigation named Explore, inside the complementary region; the current row carries aria-current on the pages of the table', async ({
    page,
  }) => {
    test.setTimeout(120_000)
    for (const { path, key, current } of EXPLORE_CURRENT) {
      await openPage(page, path)
      // Below 1024 the sidebar is a closed card: open it so the role queries see the links.
      const sidebar = await openSiteSidebar(page)
      const nav = sidebar.getByRole('navigation', { name: msg('Site.reader.exploreTitle'), exact: true })
      await expect(nav, path).toHaveCount(1)
      const links = nav.getByRole('link')
      await expect(links, path).toHaveText(rows().map((row) => row.label))
      for (const [index, row] of rows().entries()) {
        await expect(links.nth(index), `${path}: ${row.label}`).toHaveAttribute('href', row.href)
      }
      const marked = nav.locator('[aria-current]')
      if (key === null) {
        await expect(marked, `${path}: no row is current`).toHaveCount(0)
      } else {
        await expect(marked, `${path}: one row is current`).toHaveCount(1)
        await expect(marked, path).toHaveText(rows().find((row) => row.key === key)!.label)
        await expect(marked, `${path}: aria-current`).toHaveAttribute('aria-current', current!)
      }
    }
  })

  test('clicking a way of viewing goes to that page and the sidebar changes the current entry', async ({ page }) => {
    await openPage(page, '/writing')
    const archive = rows().find((row) => row.key === 'archive')!
    const series = rows().find((row) => row.key === 'series')!
    const nav = async () =>
      (await openSiteSidebar(page)).getByRole('navigation', { name: msg('Site.reader.exploreTitle'), exact: true })

    await (await nav()).getByRole('link', { name: archive.label, exact: true }).click()
    await expect(page).toHaveURL(/\/archive$/)
    await expect(page.getByRole('heading', { level: 1, name: msg('Site.footer.links.archive') })).toBeVisible()
    await expect((await nav()).locator('[aria-current="page"]')).toHaveText([archive.label])

    await (await nav()).getByRole('link', { name: series.label, exact: true }).click()
    await expect(page).toHaveURL(/\/series$/)
    await expect((await nav()).locator('[aria-current="page"]')).toHaveText([series.label])
  })

  test('the Case studies group on the two case-study pages: the list row and the study, the current one marked', async ({
    page,
  }) => {
    const group = async (path: string) => {
      await openPage(page, path)
      const sidebar = await openSiteSidebar(page)
      return sidebar.getByRole('list', { name: msg('Site.nav.caseStudies'), exact: true })
    }
    const all = msg('Site.caseStudies.allCaseStudies')

    const onList = await group('/case-studies')
    await expect(onList.getByRole('link', { name: all, exact: true })).toHaveAttribute('aria-current', 'page')
    await expect(onList.getByRole('link')).not.toHaveCount(1)

    const onStudy = await group('/case-studies/example-case-study')
    await expect(onStudy.getByRole('link', { name: all, exact: true })).toHaveAttribute('aria-current', 'true')
    await expect(onStudy.locator('[aria-current="page"]')).toHaveCount(1)
    await expect(onStudy.locator('[aria-current="page"]')).toHaveAttribute('href', localePath('/case-studies/example-case-study'))
  })

  test('the Explore navigation exists on every BROWSE page and on none of the CARD, home, about, skills, post and not-found pages', async ({
    page,
  }) => {
    test.setTimeout(180_000)
    const named = () => page.getByRole('navigation', { name: msg('Site.reader.exploreTitle'), exact: true })
    for (const path of BROWSE_PATHS) {
      await openPage(page, path)
      await openSiteSidebar(page)
      await expect(named(), path).toHaveCount(1)
      await expect(siteSidebar(page), path).toHaveCount(1)
    }
    for (const path of [...CARD_PATHS, '/', '/about', ...SKILL_PATHS, POST_PATH, ...NOT_FOUND_PATHS]) {
      await openPage(page, path)
      // The post page's own Explore group is an unlabelled list in its left rail (no navigation of that name), checked open as well.
      const rail = page.getByRole('complementary', { name: msg('Site.reader.leftLabel') })
      if ((await rail.count()) > 0) await openLeftRail(page)
      await expect(named(), path).toHaveCount(0)
      await expect(siteSidebar(page), path).toHaveCount(0)
    }
  })
})

test('footer: the "Read" and "About me" groups, "Read a random post" nofollow, RSS and newsletter', async ({ page }) => {
  await page.goto(localePath('/about'))
  const footer = page.getByRole('navigation', { name: msg('Site.footer.navLabel') })
  await expect(footer.getByRole('list', { name: msg('Site.footer.readTitle') }).getByRole('link')).toHaveText([
    msg('Site.footer.links.writing'),
    msg('Site.footer.links.startHere'),
    'Series',
    msg('Site.footer.links.topics'),
    msg('Site.footer.links.archive'),
    msg('Site.footer.links.random'),
  ])
  await expect(footer.getByRole('list', { name: msg('Site.footer.aboutTitle') }).getByRole('link')).toHaveText([
    msg('Site.footer.links.about'),
    msg('Site.footer.links.caseStudies'),
    msg('Site.footer.links.skills'),
    msg('Site.footer.links.gallery'),
    'RSS',
    msg('Site.newsletter.page.title'),
  ])
  await expect(footer.getByRole('link', { name: msg('Site.footer.links.random') })).toHaveAttribute('rel', 'nofollow')
  await expect(footer.getByRole('link', { name: msg('Site.footer.links.gallery') })).toHaveAttribute(
    'href',
    localePath('/gallery'),
  )
  await expect(footer.getByRole('link', { name: 'RSS' })).toHaveAttribute('href', '/feed.xml')
  await expect(footer.getByRole('link', { name: msg('Site.newsletter.page.title') })).toHaveAttribute(
    'href',
    localePath('/newsletter'),
  )
})
