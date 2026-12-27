import type { APIRequestContext } from '@playwright/test'
import { defaultSiteContent } from '../content/defaults'
import { SERIES } from './fixtures/vi/dataset.mjs'
import { createTemporaryPost, removeTemporaryPost } from './support/admin'
import { API_URL } from './support/env'
import { expect, test } from './support/fixtures'

/**
 * Golden URL test: every public URL of the blog keeps its status and its final URL (after redirects) for the default
 * locale. A URL that moved, started to redirect or stopped answering fails here. The expectations are data independent (the
 * table) or derived from the backend of the same stack.
 *
 * Requests only, no browser, so it runs once (the desktop project). The default locale is `vi`
 * (NEXT_PUBLIC_DEFAULT_LOCALE).
 */
test.beforeEach(() => {
  test.skip(test.info().project.name !== 'desktop', 'URL checks do not depend on the viewport')
})

type Probe = { firstStatus: number; location: string | null; status: number; finalPath: string; type: string; body: string }

/** A Location header repeated by Next on a dynamic 308 is one redirect: compare the de-duplicated value. */
function locationOf(header: string | undefined): string | null {
  if (!header) return null
  const [first] = [...new Set(header.split(', '))]
  return first
}

function toPath(location: string, from: string): string {
  const url = new URL(location, `http://stack.invalid${from}`)
  return `${url.pathname}${url.search}`
}

async function probe(request: APIRequestContext, path: string): Promise<Probe> {
  let current = path
  let firstStatus = 0
  let firstLocation: string | null = null
  for (let hop = 0; hop < 6; hop += 1) {
    const response = await request.get(current, { maxRedirects: 0 })
    const location = locationOf(response.headers()['location'])
    if (hop === 0) {
      firstStatus = response.status()
      firstLocation = location === null ? null : toPath(location, current)
    }
    if (response.status() >= 300 && response.status() < 400 && location !== null) {
      current = toPath(location, current)
      continue
    }
    const type = response.headers()['content-type'] ?? ''
    const body = /html|xml|text/.test(type) ? await response.text() : ''
    return { firstStatus, location: firstLocation, status: response.status(), finalPath: current, type, body }
  }
  throw new Error(`${path}: too many redirects`)
}

async function apiList(request: APIRequestContext, path: string): Promise<{ slug: string }[]> {
  const response = await request.get(`${API_URL}${path}`)
  return ((await response.json()) as { data: { slug: string }[] }).data
}

function htmlLang(body: string): string | null {
  return /<html[^>]*\slang="([^"]*)"/.exec(body)?.[1] ?? null
}

type Golden = {
  path: string
  /** The first response, when it is a redirect. */
  redirect?: { status: number; to: string }
  /** The status after following the redirects. */
  status: number
  /** The final path, when it differs from `path` (that is, when there is a redirect). */
  finalPath?: string
  /** True for an HTML page that carries the site chrome: its `<html lang>` must be the default locale. */
  html?: boolean
}

const PAGES = [
  '/',
  '/writing',
  '/start-here',
  '/series',
  '/topics',
  '/archive',
  '/case-studies',
  '/skills',
  '/about',
  '/search',
  '/search?q=java',
  '/gallery',
  '/newsletter',
  '/login',
  '/bookmarks',
  '/notifications',
  '/profile',
  '/newsletter/confirm',
  '/newsletter/unsubscribe',
]

const STATIC: Golden[] = [
  ...PAGES.map((path): Golden => ({ path, status: 200, html: true })),
  { path: '/tags', redirect: { status: 308, to: '/topics' }, status: 200, finalPath: '/topics', html: true },
  { path: '/categories', redirect: { status: 308, to: '/topics' }, status: 200, finalPath: '/topics', html: true },
  { path: '/?page=1', redirect: { status: 308, to: '/writing?page=1' }, status: 200, finalPath: '/writing?page=1' },
  { path: '/feed.xml', status: 200 },
  { path: '/sitemap.xml', status: 200 },
  { path: '/robots.txt', status: 200 },
  { path: '/opengraph-image', status: 200 },
  { path: '/icon.png', status: 200 },
  { path: '/apple-icon.png', status: 200 },
  { path: '/zzz-nothing-here', status: 404, html: true },
  { path: '/posts/does-not-exist', status: 404 },
  { path: '/u/does-not-exist', status: 404 },
  { path: '/case-studies/does-not-exist', status: 404 },
  { path: '/skills/does-not-exist', status: 404 },
  { path: '/admin', redirect: { status: 307, to: '/admin/login' }, status: 200, finalPath: '/admin/login' },
  { path: '/admin/login', status: 200 },
]

test.describe('Golden URLs: static table', () => {
  for (const golden of STATIC) {
    test(`${golden.path}`, async ({ request }) => {
      const result = await probe(request, golden.path)
      if (golden.redirect) {
        expect(result.firstStatus, `${golden.path} first status`).toBe(golden.redirect.status)
        expect(result.location, `${golden.path} redirect target`).toBe(golden.redirect.to)
      } else {
        expect(result.firstStatus, `${golden.path} first status`).toBe(golden.status)
      }
      expect(result.status, `${golden.path} final status`).toBe(golden.status)
      expect(result.finalPath, `${golden.path} final path`).toBe(golden.finalPath ?? golden.path)
      if (golden.html) expect(htmlLang(result.body), `${golden.path} html lang`).toBe('vi')
    })
  }
})

test.describe('Golden URLs: derived from the stack', () => {
  test('posts, taxonomy pages, series, their feeds, case studies, skills and media answer 200', async ({ request, backend }) => {
    const [posts, series, gallery] = await Promise.all([backend.publishedPosts(), backend.seriesList(), backend.gallery()])
    const tags = await apiList(request, '/api/v1/tags')
    const categories = await apiList(request, '/api/v1/categories')
    const paths: string[] = []
    for (const post of posts.slice(0, 5)) paths.push(`/posts/${post.slug}`)
    for (const tag of tags.slice(0, 3)) paths.push(`/tags/${tag.slug}`, `/tags/${tag.slug}/feed.xml`)
    for (const category of categories.slice(0, 3))
      paths.push(`/categories/${category.slug}`, `/categories/${category.slug}/feed.xml`)
    for (const item of series.slice(0, 2)) paths.push(`/series/${item.slug}`, `/series/${item.slug}/feed.xml`)
    for (const study of defaultSiteContent('vi').caseStudies.slice(0, 2)) paths.push(`/case-studies/${study.slug}`)
    for (const skill of defaultSiteContent('vi').agentSkills.slice(0, 2)) paths.push(`/skills/${skill.slug}`)
    for (const photo of gallery.slice(0, 2)) paths.push(`/media/${photo.image.fileName}`)
    expect(paths.length).toBeGreaterThan(5)
    for (const path of paths) {
      const result = await probe(request, path)
      expect(result.firstStatus, `${path} first status`).toBe(200)
      expect(result.finalPath, `${path} final path`).toBe(path)
      if (!path.startsWith('/media/') && !path.endsWith('feed.xml')) expect(htmlLang(result.body), `${path} html lang`).toBe('vi')
    }
  })

  test('the legacy query redirects of the home page keep answering 308', async ({ request, backend }) => {
    const slug = (await apiList(request, '/api/v1/tags'))[0].slug
    const result = await probe(request, `/?tag=${slug}`)
    expect(result.firstStatus).toBe(308)
    expect(result.location).toBe(`/tags/${slug}?tag=${slug}`)
    expect(result.status).toBe(200)
    const posts = await backend.publishedPosts()
    expect(posts.length).toBeGreaterThan(0)
  })

  test('the og:image of a post can be fetched', async ({ request, backend }) => {
    const post = await backend.prerenderedPost()
    const page = await probe(request, `/posts/${post.slug}`)
    const image = /<meta property="og:image" content="([^"]+)"/.exec(page.body)?.[1]
    expect(image, 'og:image meta').toBeTruthy()
    const result = await probe(request, toPath(image as string, '/'))
    expect(result.status).toBe(200)
    expect(result.type).toContain('image/')
  })

  test('the old hashed og:image URL of a post redirects (308) to its card, which is a PNG', async ({ request, backend }) => {
    const post = await backend.prerenderedPost()
    const result = await probe(request, `/posts/${post.slug}/opengraph-image-1tl6ux/card?v=1`)
    expect(result.firstStatus).toBe(308)
    expect(result.location).toBe(`/api/og/posts/${post.slug}?v=1`)
    expect(result.status).toBe(200)
    expect(result.type).toContain('image/png')
  })

  test('an old post slug answers 308 to the new slug, which answers 200', async ({ request, backend, browser }, testInfo) => {
    test.setTimeout(120_000)
    const post = await createTemporaryPost(browser, backend, testInfo, 'golden')
    try {
      const renamed = `${post.slug}-renamed`
      await backend.renamePostSlug(post.id, renamed)
      const result = await probe(request, `/posts/${post.slug}`)
      expect(result.firstStatus).toBe(308)
      expect(result.location).toBe(`/posts/${renamed}`)
      expect(result.status).toBe(200)
      expect(result.finalPath).toBe(`/posts/${renamed}`)
      // The same old slug under the English prefix keeps the prefix.
      const english = await probe(request, `/en/posts/${post.slug}`)
      expect(english.firstStatus).toBe(308)
      expect(english.location).toBe(`/en/posts/${renamed}`)
      expect(english.status).toBe(200)
    } finally {
      await removeTemporaryPost(browser, backend, testInfo, post)
    }
  })
})

test.describe('Golden URLs: the other locale', () => {
  for (const path of PAGES) {
    const english = path === '/' ? '/en' : `/en${path}`
    test(english, async ({ request }) => {
      const result = await probe(request, english)
      expect(result.firstStatus, `${english} first status`).toBe(200)
      expect(result.finalPath).toBe(english)
      expect(htmlLang(result.body), `${english} html lang`).toBe('en')
    })
  }

  test('posts, taxonomy pages, series, feeds, case studies and skills exist under /en', async ({ request, backend }) => {
    const posts = await backend.publishedPosts()
    const tags = await apiList(request, '/api/v1/tags')
    const categories = await apiList(request, '/api/v1/categories')
    const paths = [
      `/en/posts/${posts[0].slug}`,
      `/en/tags/${tags[0].slug}`,
      `/en/tags/${tags[0].slug}/feed.xml`,
      `/en/categories/${categories[0].slug}`,
      `/en/series/${SERIES.balcony.slug}`,
      `/en/case-studies/${defaultSiteContent('en').caseStudies[0].slug}`,
      `/en/skills/${defaultSiteContent('en').agentSkills[0].slug}`,
      '/en/feed.xml',
    ]
    for (const path of paths) {
      const result = await probe(request, path)
      expect(result.firstStatus, `${path} first status`).toBe(200)
      expect(result.finalPath).toBe(path)
      if (!path.endsWith('.xml')) expect(htmlLang(result.body), `${path} html lang`).toBe('en')
    }
  })

  test('the default locale prefix redirects to the canonical unprefixed URL', async ({ request }) => {
    for (const [path, target] of [
      ['/vi', '/'],
      ['/vi/writing', '/writing'],
      ['/vi/about', '/about'],
    ]) {
      const result = await probe(request, path)
      expect([307, 308], `${path} first status`).toContain(result.firstStatus)
      expect(result.location).toBe(target)
      expect(result.status).toBe(200)
    }
  })

  test('an unknown locale prefix and unknown English URLs are the not-found page', async ({ request }) => {
    for (const path of ['/xx/about', '/en/zzz-nothing-here', '/en/posts/does-not-exist', '/en/u/does-not-exist']) {
      const result = await probe(request, path)
      expect(result.status, path).toBe(404)
    }
  })

  test('the legacy redirects keep the locale', async ({ request }) => {
    const slug = (await apiList(request, '/api/v1/tags'))[0].slug
    const filter = await probe(request, `/en?tag=${slug}`)
    expect(filter.firstStatus).toBe(308)
    expect(filter.location).toBe(`/en/tags/${slug}?tag=${slug}`)
    expect(filter.status).toBe(200)
    for (const path of ['/en/tags', '/en/categories']) {
      const index = await probe(request, path)
      expect(index.firstStatus, path).toBe(308)
      expect(index.location, path).toBe('/en/topics')
      expect(index.status).toBe(200)
    }
  })

  test('the admin and the API stay outside the locale prefix', async ({ request }) => {
    expect((await probe(request, '/en/admin')).status).toBe(404)
    expect((await probe(request, '/en/api/session')).status).toBe(404)
    expect((await probe(request, '/admin/login')).status).toBe(200)
  })
})
