import type { APIRequestContext, Page } from '@playwright/test'
import { defaultSiteContent } from '../content/defaults'
import { POSTS, SEARCH_TERM, SERIES, TAGS } from './fixtures/vi/dataset.mjs'
import { expect, test } from './support/fixtures'
import { jsonLdTypes, readSeo, type SeoHead } from './support/page'
import { E2E_LOCALE, msg } from './support/i18n'

/**
 * SEO by route type: title, description, canonical, og:*, valid JSON-LD with the right
 * `@type`, robots. Read as the browser sees it, then each absolute URL is checked to really return what it
 * promises (the og:image can be downloaded, the canonical is the page's own path).
 */
// The packaged defaults of the language of the run: the E2E stack has no owner content stored.
const { site } = defaultSiteContent(E2E_LOCALE)
const SITE = site.name
const HOME_TITLE = site.tagline ? `${site.name} · ${site.tagline}` : site.name
const SITE_OG_ALT = site.tagline ? `${site.name} — ${site.tagline}` : site.name

type PageCase = {
  path: string
  /** The full `<title>`; ordinary pages have the site-name suffix, the home page and posts do not. */
  title: string
  /** og:title: the page's own title, no suffix. */
  ogTitle: string
  canonical: string
  types: string[]
}

const PAGES: PageCase[] = [
  {
    path: '/',
    title: HOME_TITLE,
    ogTitle: HOME_TITLE,
    canonical: '/',
    types: ['WebSite'],
  },
  {
    path: '/writing',
    title: `${msg('Site.footer.links.writing')} — ${SITE}`,
    ogTitle: msg('Site.footer.links.writing'),
    canonical: '/writing',
    types: ['CollectionPage', 'ItemList'],
  },
  {
    path: '/start-here',
    title: `${msg('Site.footer.links.startHere')} — ${SITE}`,
    ogTitle: msg('Site.footer.links.startHere'),
    canonical: '/start-here',
    types: ['CollectionPage', 'ItemList'],
  },
  {
    path: '/series',
    title: `Series — ${SITE}`,
    ogTitle: 'Series',
    canonical: '/series',
    types: ['CollectionPage', 'ItemList'],
  },
  {
    path: `/series/${SERIES.balcony.slug}`,
    title: `${msg('Site.series.pageTitle', { title: SERIES.balcony.title })} — ${SITE}`,
    ogTitle: msg('Site.series.pageTitle', { title: SERIES.balcony.title }),
    canonical: `/series/${SERIES.balcony.slug}`,
    types: ['CollectionPage', 'ItemList', 'BreadcrumbList'],
  },
  {
    path: '/topics',
    title: `${msg('Site.footer.links.topics')} — ${SITE}`,
    ogTitle: msg('Site.footer.links.topics'),
    canonical: '/topics',
    types: ['CollectionPage', 'ItemList'],
  },
  {
    path: '/archive',
    title: `${msg('Site.footer.links.archive')} — ${SITE}`,
    ogTitle: msg('Site.footer.links.archive'),
    canonical: '/archive',
    types: ['CollectionPage', 'ItemList'],
  },
  {
    path: '/gallery',
    title: `${msg('Site.footer.links.gallery')} — ${SITE}`,
    ogTitle: msg('Site.footer.links.gallery'),
    canonical: '/gallery',
    types: [],
  },
  {
    path: '/about',
    title: `${msg('Site.footer.links.about')} — ${SITE}`,
    ogTitle: msg('Site.footer.links.about'),
    canonical: '/about',
    types: ['ProfilePage'],
  },
  {
    path: '/skills',
    title: `${msg('Site.agentSkills.title')} — ${SITE}`,
    ogTitle: msg('Site.agentSkills.title'),
    canonical: '/skills',
    types: [],
  },
  // The subscribe form is indexed; the two pages carrying a token are noindex (newsletter.spec.ts).
  {
    path: '/newsletter',
    title: `${msg('Site.newsletter.page.title')} — ${SITE}`,
    ogTitle: msg('Site.newsletter.page.title'),
    canonical: '/newsletter',
    types: [],
  },
]

/** The part common to every public page: one tag of each kind, absolute URLs, og matching the ordinary tags. */
async function expectSharedHead(seo: SeoHead, request: APIRequestContext, canonicalPath: string) {
  expect(seo.counts, 'each kind of tag exactly once').toEqual({ description: 1, canonical: 1, robots: 0, ogTitle: 1 })
  expect(seo.description?.trim(), 'meta description').toBeTruthy()
  expect(seo.og['og:description']).toBe(seo.description)

  const canonical = new URL(seo.canonical!)
  expect(canonical.protocol).toMatch(/^https?:$/)
  expect(canonical.pathname + canonical.search).toBe(canonicalPath)
  expect(seo.og['og:url']).toBe(seo.canonical)
  expect(seo.og['og:site_name']).toBe(SITE)
  expect(seo.og['og:locale']).toBe('vi_VN')

  // An absolute og:image, same origin, and downloading it really gives an image.
  const image = new URL(seo.og['og:image'])
  expect(image.origin).toBe(canonical.origin)
  const response = await request.get(image.pathname + image.search)
  expect(response.status(), `og:image ${image.pathname}`).toBe(200)
  expect(response.headers()['content-type']).toMatch(/^image\//)

  for (const block of seo.jsonLd) expect(block['@context']).toBe('https://schema.org')
}

async function seoOf(page: Page, path: string): Promise<SeoHead> {
  const response = await page.goto(path)
  expect(response?.status(), path).toBe(200)
  return readSeo(page)
}

test.describe('SEO of list pages and static pages', () => {
  for (const item of PAGES) {
    test(`${item.path}: title, description, canonical, og:*, JSON-LD`, async ({ page, request }) => {
      const seo = await seoOf(page, item.path)
      expect(seo.title).toBe(item.title)
      expect(seo.og['og:title']).toBe(item.ogTitle)
      expect(seo.og['og:type']).toBe('website')
      await expectSharedHead(seo, request, item.canonical)
      // The shared share card with size and alt, like each post's card (it used to have only og:image).
      expect(new URL(seo.og['og:image']).pathname).toBe('/opengraph-image')
      expect(seo.og['og:image:width']).toBe('1200')
      expect(seo.og['og:image:height']).toBe('630')
      expect(seo.og['og:image:alt']).toBe(SITE_OG_ALT)
      expect(jsonLdTypes(seo.jsonLd)).toEqual(expect.arrayContaining(item.types))
      if (item.types.length === 0) expect(seo.jsonLd).toEqual([])
    })
  }

  test('the ItemList of /start-here and of a series is in the order shown on the page', async ({ page, backend }) => {
    const featured = await backend.featured()
    let seo = await seoOf(page, '/start-here')
    let list = itemList(seo)
    expect(list.map((item) => item.name)).toEqual(featured.map((post) => post.title))
    expect(list.map((item) => item.position)).toEqual(featured.map((_, index) => index + 1))
    expect(list.map((item) => new URL(item.url).pathname)).toEqual(featured.map((post) => `/posts/${post.slug}`))

    const series = (await backend.series(SERIES.balcony.slug))!
    seo = await seoOf(page, `/series/${SERIES.balcony.slug}`)
    list = itemList(seo)
    expect(list.map((item) => item.name)).toEqual(series.posts.map((post) => post.title))
    const crumbs = breadcrumb(seo)
    expect(crumbs.map((crumb) => crumb.name)).toEqual([msg('Site.footer.links.writing'), 'Series', series.title])
    expect(new URL(crumbs.at(-1)!.item).pathname).toBe(`/series/${SERIES.balcony.slug}`)
    // BreadcrumbList describes a breadcrumb the page really shows: every step except the last (the series itself,
    // already the h1) is a visible link with the same name and the same target. textContent, not innerText: CSS uppercases.
    const visible = await page
      .getByRole('navigation', { name: msg('Site.breadcrumb.label') })
      .getByRole('link')
      .evaluateAll((links) => links.map((link) => [link.textContent, link.getAttribute('href')]))
    expect(crumbs.slice(0, -1).map((crumb) => [crumb.name, new URL(crumb.item).pathname])).toEqual(visible)

    // /series: the ItemList is the series (not the parts), in the order of series names on the page.
    // Compared with that very load, like the list-page tests below.
    seo = await seoOf(page, '/series')
    list = itemList(seo)
    const titles = await page.locator('main article h2 a').evaluateAll((links) => links.map((link) => link.getAttribute('href')))
    expect(list.map((item) => new URL(item.url).pathname)).toEqual(titles)
    expect(list.length).toBeGreaterThan(0)
  })

  // Compared with that very page load, not with the backend: an admin test running in parallel may publish
  // or unpublish a post between two reads, but the JSON-LD and the list always come from the same render.
  test('the ItemList of /writing, category pages and /topics: in the order the page shows, numbering continues across pages', async ({
    page,
    backend,
  }) => {
    const published = await backend.publishedPosts()

    let seo = await seoOf(page, '/writing')
    let list = itemList(seo)
    expect(list.map((item) => new URL(item.url).pathname)).toEqual(await rowPaths(page))
    expect(list.map((item) => item.position)).toEqual(list.map((_, index) => index + 1))
    expect((seo.jsonLd.find((block) => block['@type'] === 'CollectionPage') as { url: string }).url).toBe(seo.canonical)

    // Page two (10 posts per page) continues numbering from 11, not from 1 again.
    if (published.length > 10) {
      seo = await seoOf(page, '/writing?page=1')
      list = itemList(seo)
      expect(list.map((item) => new URL(item.url).pathname)).toEqual(await rowPaths(page))
      expect(list[0]!.position).toBe(11)
    }

    const category = published.find((post) => post.category !== null)!.category!
    seo = await seoOf(page, `/categories/${category.slug}`)
    list = itemList(seo)
    expect(list.map((item) => new URL(item.url).pathname)).toEqual(await rowPaths(page))

    // /topics lists topics, not posts: the categories and then the tags, in the order on the page.
    seo = await seoOf(page, '/topics')
    list = itemList(seo)
    const topicLinks = await page
      .locator('main a[href^="/categories/"], main a[href^="/tags/"]')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href')!))
    expect(list.map((item) => new URL(item.url).pathname)).toEqual(topicLinks)
  })
})

/** The posts the page's main list is showing, in order: each ListRow is an h2 with a link. */
function rowPaths(page: Page): Promise<string[]> {
  return page.locator('main h2 a[href^="/posts/"]').evaluateAll((links) => links.map((link) => link.getAttribute('href')!))
}

type ListItem = { '@type': string; position: number; name: string; url: string; item: string }

function itemList(seo: SeoHead): ListItem[] {
  const page = seo.jsonLd.find((block) => block['@type'] === 'CollectionPage') as
    { mainEntity: { '@type': string; itemListElement: ListItem[] } } | undefined
  expect(page?.mainEntity['@type']).toBe('ItemList')
  return page!.mainEntity.itemListElement
}

function breadcrumb(seo: SeoHead): ListItem[] {
  const list = seo.jsonLd.find((block) => block['@type'] === 'BreadcrumbList') as { itemListElement: ListItem[] } | undefined
  expect(list, 'BreadcrumbList').toBeDefined()
  return list!.itemListElement
}

test.describe('SEO of post pages', () => {
  test('a post with a cover image: og:image is the 1200px version of the cover, the JSON-LD image is the original file, BlogPosting + BreadcrumbList', async ({
    page,
    request,
    backend,
  }) => {
    const slug = POSTS.long
    const post = await backend.post(slug)
    expect(post.cover, 'the dataset gives the long post a cover').toBeTruthy()

    const seo = await seoOf(page, `/posts/${slug}`)
    // The post title stands alone, with no site-name suffix (a comment in app/(site)/posts/[slug]/page.tsx).
    expect(seo.title).toBe(post.title)
    expect(seo.og['og:title']).toBe(post.title)
    expect(seo.description).toBe(post.excerpt)
    expect(seo.og['og:type']).toBe('article')
    await expectSharedHead(seo, request, `/posts/${slug}`)

    // og:image: the ~1200px version through /_next/image (the original file is up to 2400px and 4 MiB, too heavy for some
    // link previewers); the declared size follows the downscaled version. expectSharedHead has already downloaded it.
    const og = new URL(seo.og['og:image'])
    expect(og.pathname).toBe('/_next/image')
    expect(og.searchParams.get('url')).toBe(`/media/${post.cover!.fileName}`)
    expect(og.searchParams.get('w')).toBe('1200')
    const ogWidth = Math.min(1200, post.cover!.width)
    expect(seo.og['og:image:width']).toBe(String(ogWidth))
    expect(seo.og['og:image:height']).toBe(String(Math.round((post.cover!.height * ogWidth) / post.cover!.width)))

    expect(jsonLdTypes(seo.jsonLd)).toEqual(expect.arrayContaining(['BlogPosting', 'BreadcrumbList']))
    const article = seo.jsonLd.find((block) => block['@type'] === 'BlogPosting')!
    expect(article.headline).toBe(post.title)
    expect(article.url).toBe(seo.canonical)
    // The JSON-LD keeps the original file: the image the author chose, at an immutable URL under /media/.
    expect(article.image).toBe(new URL(`/media/${post.cover!.fileName}`, seo.canonical!).href)
    expect(article.datePublished).toBe(post.publishedAt)
    const crumbs = breadcrumb(seo)
    expect(crumbs.map((crumb) => crumb.name)).toEqual([msg('Site.footer.links.writing'), post.category!.name, post.title])
    expect(crumbs.at(-1)!.item).toBe(seo.canonical)
  })

  test("a post without a cover image: og:image is the post's own share card, the JSON-LD has no image", async ({
    page,
    request,
    backend,
  }) => {
    const post = (await backend.publishedPosts()).find((item) => !item.cover)!
    const seo = await seoOf(page, `/posts/${post.slug}`)
    expect(seo.title).toBe(post.title)
    await expectSharedHead(seo, request, `/posts/${post.slug}`)

    const image = new URL(seo.og['og:image'])
    expect(image.pathname).toBe(`/api/og/posts/${post.slug}`)
    expect(seo.og['og:image:width']).toBe('1200')
    expect(seo.og['og:image:height']).toBe('630')
    const article = seo.jsonLd.find((block) => block['@type'] === 'BlogPosting')!
    expect(article).toBeDefined()
    expect(article).not.toHaveProperty('image')
  })
})

test.describe('robots', () => {
  test('noindex on /search with q or only filters (still follow), the bare /search page is not', async ({ page }) => {
    for (const path of [`/search?q=${SEARCH_TERM}`, `/search?tag=${TAGS.soil.slug}`]) {
      const seo = await seoOf(page, path)
      expect(seo.robots, path).toContain('noindex')
      expect(seo.robots, path).not.toContain('nofollow')
      expect(new URL(seo.canonical!).pathname + new URL(seo.canonical!).search, path).toBe('/search')
    }

    const seo = await seoOf(page, '/search')
    expect(seo.robots).toBeNull()
  })

  test('admin: noindex, nofollow from the sign-in page', async ({ page }) => {
    const seo = await seoOf(page, '/admin/login')
    expect(seo.robots).toBe('noindex, nofollow')
  })

  test('trang 404 noindex', async ({ page }) => {
    const response = await page.goto('/posts/khong-co-bai-nay-e2e')
    expect(response?.status()).toBe(404)
    expect((await readSeo(page)).robots).toContain('noindex')
  })

  test('/login, /profile and /bookmarks: noindex, nofollow; robots.txt keeps exactly the three old rules, the sitemap lacks these pages', async ({
    page,
    request,
  }) => {
    for (const path of ['/login', '/login?error=state', '/profile', '/bookmarks']) {
      const seo = await seoOf(page, path)
      expect(seo.robots, path).toBe('noindex, nofollow')
      expect(seo.counts.robots, path).toBe(1)
    }
    // /login, /profile and /bookmarks are not blocked in robots.txt: a crawler must be able to read the page to see the noindex.
    const robots = await (await request.get('/robots.txt')).text()
    const disallow = robots
      .split('\n')
      .filter((line) => line.startsWith('Disallow:'))
      .map((line) => line.slice('Disallow:'.length).trim())
      .sort()
    expect(disallow).toEqual(['/admin', '/api', '/random'])
    const sitemap = await (await request.get('/sitemap.xml')).text()
    const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname)
    for (const path of ['/login', '/profile', '/bookmarks']) expect(paths, path).not.toContain(path)
  })

  test('robots.txt blocks /random, /admin, /api; the sitemap has the new routes, not /random', async ({ request, backend }) => {
    const robots = await (await request.get('/robots.txt')).text()
    for (const rule of ['Disallow: /random', 'Disallow: /admin', 'Disallow: /api']) expect(robots).toContain(rule)

    const sitemap = await (await request.get('/sitemap.xml')).text()
    const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname)
    for (const path of ['/start-here', '/series', '/topics', '/archive']) expect(paths).toContain(path)
    for (const series of await backend.seriesList()) expect(paths).toContain(`/series/${series.slug}`)
    if ((await backend.gallery()).length > 0) expect(paths).toContain('/gallery')
    expect(paths.some((path) => path.startsWith('/random'))).toBe(false)
  })

  test('the /u/<slug> profile: a stranger and a malformed slug are a 404 noindex; the sitemap has only authors who are not the site owner', async ({
    page,
    request,
    backend,
  }) => {
    for (const path of ['/u/khong-co-nguoi-nay-e2e', '/u/Khong_Hop_Le']) {
      const response = await page.goto(path)
      expect(response?.status(), path).toBe(404)
      expect((await readSeo(page)).robots, path).toContain('noindex')
    }

    const authors = new Set<string>()
    for (const post of await backend.publishedPosts()) {
      if (post.author && !post.author.siteOwner && post.author.profileSlug) authors.add(`/u/${post.author.profileSlug}`)
    }
    const sitemap = await (await request.get('/sitemap.xml')).text()
    const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname)
    expect(paths.filter((path) => path.startsWith('/u/')).sort()).toEqual([...authors].sort())

    // An author profile is indexed, its canonical is itself. A stack with no author besides the site owner skips this part.
    const [first] = [...authors]
    if (first) {
      const seo = await seoOf(page, first)
      expect(seo.robots).toBeNull()
      expect(new URL(seo.canonical!).pathname).toBe(first)
    }
  })
})

/**
 * Anti-framing: every route — pages, error pages, feeds, the sitemap,
 * OG images — sends `X-Frame-Options: DENY` and `frame-ancestors 'none'`, while the post page is still the prerendered version
 * with the same cache headers as before. The real embedding attempt in a browser is in security.spec.ts.
 *
 * On the same routes also: `nosniff`, `Referrer-Policy`, `Permissions-Policy`, no
 * `X-Powered-By`, and no HSTS on this http stack (HSTS only when NEXT_PUBLIC_SITE_URL is https).
 */
test.describe('Anti-framing headers', () => {
  test('every kind of route sends X-Frame-Options DENY, frame-ancestors none and the security headers; the post page is still the prerendered version', async ({
    request,
    backend,
  }) => {
    const seed = await backend.prerenderedPost()
    const routes = [
      ...PAGES.map((item) => item.path),
      `/posts/${seed.slug}`,
      `/api/og/posts/${seed.slug}`,
      '/search',
      `/search?q=${SEARCH_TERM}`,
      '/login',
      '/profile',
      '/bookmarks',
      '/u/khong-co-nguoi-nay-e2e',
      '/admin/login',
      '/posts/khong-co-bai-nay-e2e',
      '/feed.xml',
      '/sitemap.xml',
      '/robots.txt',
      '/opengraph-image',
    ]
    for (const path of routes) {
      const response = await request.get(path)
      const headers = response.headers()
      expect(response.status(), path).toBeLessThan(500)
      expect(headers['x-frame-options'], path).toBe('DENY')
      expect(headers['content-security-policy'], path).toContain("frame-ancestors 'none'")
      expect(headers['x-content-type-options'], path).toBe('nosniff')
      // /newsletter/* sends no-referrer (the confirm and unsubscribe links carry a token in the URL).
      expect(headers['referrer-policy'], path).toBe(
        path.startsWith('/newsletter') ? 'no-referrer' : 'strict-origin-when-cross-origin',
      )
      expect(headers['permissions-policy'], path).toBe('camera=(), microphone=(), geolocation=()')
      expect(headers['x-powered-by'], path).toBeUndefined()
      // The E2E stack is http (NEXT_PUBLIC_SITE_URL=http://localhost:3100): HSTS here would be a build
      // that claims https when it is not, exactly what locks readers out of a site that has no certificate yet.
      expect(headers['strict-transport-security'], path).toBeUndefined()
    }

    const article = (await request.get(`/posts/${seed.slug}`)).headers()
    expect(article['x-nextjs-prerender'], 'the post page is still the prerendered version').toMatch(/^1(, 1)*$/)
    expect(article['cache-control']).toMatch(/s-maxage=\d+/)
  })

  test("an uploaded image at /media: the route's own CSP is intact, plus frame-ancestors", async ({ request, backend }) => {
    const covered = (await backend.publishedPosts()).find((post) => post.cover)
    expect(covered?.cover, 'the dataset holds a post with a cover').toBeTruthy()
    const response = await request.get(`/media/${covered!.cover!.fileName}`)
    expect(response.status()).toBe(200)
    const csp = response.headers()['content-security-policy'] ?? ''
    for (const directive of ["script-src 'none'", 'sandbox', "frame-ancestors 'none'"]) expect(csp).toContain(directive)
    expect(response.headers()['x-frame-options']).toBe('DENY')
    expect(response.headers()['x-content-type-options']).toBe('nosniff')
  })
})
