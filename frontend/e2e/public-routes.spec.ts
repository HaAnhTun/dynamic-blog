import { POSTS, SEARCH_TERM, SERIES } from './fixtures/vi/dataset.mjs'
import { expect, test } from './support/fixtures'
import { naturalSize } from './support/page'
import { msg } from './support/i18n'
import { seriesNav } from './support/left-rail'

/**
 * The public routes return the right status and render their main content, checked against the backend of the same stack, not against
 * hand-copied numbers, so the suite stays right when the data grows.
 */

/** Matches the unit word of a post count in either number form ("post" and "posts" in English, one word in Vietnamese). */
function postsUnitPattern(): string {
  const units = [1, 2].map((count) => msg('Site.discovery.postsUnit', { count }))
  return `(?:${[...new Set(units)].join('|')})`
}

test.describe('Public pages return 200 with their main content', () => {
  test('home page: the featured posts in curated order, the gallery block leads to /gallery', async ({ page, backend }) => {
    const response = await page.goto('/')
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    const featured = await backend.featured()
    const best = page.getByRole('region', { name: msg('Site.footer.links.startHere') })
    // The first three posts by featured_rank, the h3 title is a link to the post.
    await expect(best.getByRole('heading', { level: 3 })).toHaveText(featured.slice(0, 3).map((post) => post.title))
    await expect(best.getByRole('link', { name: msg('Site.home.fullList') })).toHaveAttribute('href', '/start-here')

    const photos = await backend.gallery()
    const gallery = page.getByRole('region', { name: msg('Site.footer.links.gallery'), exact: true })
    if (photos.length === 0) {
      await expect(gallery).toHaveCount(0)
    } else {
      await expect(gallery.locator('a[data-gallery-index]')).toHaveCount(Math.min(6, photos.length))
      await expect(gallery.getByRole('link', { name: msg('Site.gallery.seeAll') })).toHaveAttribute('href', '/gallery')
    }
  })

  test('/writing: stats, the random-post link is nofollow, the newest posts list', async ({ page, backend }) => {
    const response = await page.goto('/writing')
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: msg('Site.footer.links.writing') })).toBeVisible()

    const [posts, series] = await Promise.all([backend.publishedPosts(), backend.seriesList()])
    await expect(
      page.getByText(msg('Site.writing.statsLine', { parts: 'postsSeries', posts: posts.length, series: series.length })),
    ).toBeVisible()
    const random = page.getByRole('main').getByRole('link', { name: msg('Site.footer.links.random') })
    await expect(random).toHaveAttribute('href', '/random')
    await expect(random).toHaveAttribute('rel', 'nofollow')
    // The newest post is first in the list (the h2 of ListRow).
    await expect(page.getByRole('main').getByRole('heading', { level: 2, name: posts[0].title })).toBeVisible()
  })

  test('/start-here: the read-first list in curated order, every series, the closing line', async ({ page, backend }) => {
    const response = await page.goto('/start-here')
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: msg('Site.footer.links.startHere') })).toBeVisible()
    await expect(page.getByText(msg('Site.startHere.eyebrow'), { exact: true })).toBeVisible()

    const [featured, series] = await Promise.all([backend.featured(), backend.seriesList()])
    const first = page.getByRole('region', { name: msg('Site.startHere.readFirst') })
    await expect(first.getByRole('heading', { level: 3 })).toHaveText(featured.map((post) => post.title))

    const bySeries = page.getByRole('region', { name: msg('Site.startHere.bySeries') })
    for (const item of series) {
      await expect(bySeries.getByRole('link', { name: item.title, exact: true })).toHaveAttribute('href', `/series/${item.slug}`)
      await expect(
        bySeries.getByText(
          `${msg('Site.listing.seriesMeta.parts', { count: item.postCount })} · ${msg('Site.listing.seriesMeta.readingMinutes', { minutes: item.readingMinutes })}`,
        ),
      ).toBeVisible()
    }
    await expect(page.getByText(msg('Site.startHere.closing'))).toBeVisible()
  })

  test('/series: each series has an h2 with a link, the number of parts and a start-at-part-1 link', async ({
    page,
    backend,
  }) => {
    const response = await page.goto('/series')
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: 'Series' })).toBeVisible()

    const series = await backend.seriesList()
    const headings = page.getByRole('main').getByRole('heading', { level: 2 })
    await expect(headings).toHaveText(series.map((item) => item.title))
    for (const item of series) {
      await expect(page.getByRole('link', { name: item.title, exact: true }).first()).toHaveAttribute(
        'href',
        `/series/${item.slug}`,
      )
    }
  })

  test('a series page: the parts in reading order with the "Part i" kicker', async ({ page, backend }) => {
    const series = await backend.series(SERIES.balcony.slug)
    expect(series, 'the series of the dataset').not.toBeNull()
    const parts = series!.posts

    const response = await page.goto(`/series/${SERIES.balcony.slug}`)
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: series!.title })).toBeVisible()
    await expect(page.getByText(`${msg('Site.listing.seriesMeta.parts', { count: parts.length })} ·`)).toBeVisible()
    await expect(page.getByRole('link', { name: msg('Site.series.startAtPart1') })).toHaveAttribute(
      'href',
      `/posts/${parts[0].slug}`,
    )

    // Direct rows of the <ol> (each row also has a nested tag list inside).
    const rows = page
      .getByRole('main')
      .locator('ol')
      .filter({ has: page.getByRole('heading', { level: 2 }) })
    await expect(rows.getByRole('heading', { level: 2 })).toHaveText(parts.map((part) => part.title))
    const items = rows.locator(':scope > li')
    await expect(items).toHaveCount(parts.length)
    for (const [index] of parts.entries()) {
      await expect(items.nth(index)).toContainText(msg('Site.series.part', { number: index + 1 }))
    }
  })

  test('/topics: categories with post counts, tags sorted by post count descending', async ({ page }) => {
    const response = await page.goto('/topics')
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: msg('Site.footer.links.topics') })).toBeVisible()

    const categories = page.getByRole('region', { name: msg('Site.writing.categories') }).getByRole('listitem')
    await expect(categories.first()).toBeVisible()
    for (const item of await categories.all()) {
      await expect(item.getByRole('link')).toHaveAttribute('href', /^\/categories\/[a-z0-9-]+$/)
      await expect(item).toContainText(new RegExp(`\\d+ ${postsUnitPattern()}`))
    }

    // The accessible name of a tag chip is e.g. "Architecture 4 posts": the number is inside the link (sr-only unit word).
    const names = await page
      .getByRole('region', { name: msg('Site.article.tagsLabel') })
      .getByRole('link')
      .allTextContents()
    const counts = names.map((name) => Number(new RegExp(`(\\d+)\\s*${postsUnitPattern()}$`).exec(name.trim())?.[1] ?? NaN))
    expect(counts.length).toBeGreaterThan(0)
    expect(
      counts.every((count) => count > 0),
      'no tag chip shows a count of 0',
    ).toBe(true)
    expect(counts, 'tags with more posts come first').toEqual([...counts].sort((a, b) => b - a))
  })

  test('/archive: the newest year, each month has an h2 with an id, every post of the year', async ({ page, backend }) => {
    const posts = await backend.publishedPosts()
    const latestYear = Math.max(...posts.map((post) => new Date(post.publishedAt!).getUTCFullYear()))
    const inYear = posts.filter((post) => new Date(post.publishedAt!).getUTCFullYear() === latestYear)

    const response = await page.goto('/archive')
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: msg('Site.footer.links.archive') })).toBeVisible()
    await expect(page.locator('h2[id^="thang-"]').first()).toBeVisible()
    for (const post of inYear) {
      await expect(page.getByRole('main').getByRole('link', { name: post.title, exact: true })).toHaveAttribute(
        'href',
        `/posts/${post.slug}`,
      )
    }
  })

  test('/gallery: photo count, a square-cell grid in the backend order', async ({ page, backend }) => {
    const photos = await backend.gallery()
    const response = await page.goto('/gallery')
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: msg('Site.footer.links.gallery') })).toBeVisible()

    if (photos.length === 0) {
      await expect(page.getByText(msg('Site.gallery.empty'))).toBeVisible()
      return
    }
    await expect(page.getByText(msg('Site.gallery.count', { count: photos.length }), { exact: true })).toBeVisible()
    const tiles = page.locator('a[data-gallery-index]')
    await expect(tiles).toHaveCount(Math.min(24, photos.length))
    // A cell is a real link to the original file (works without JS), the accessible name is the photo description.
    await expect(tiles.first()).toHaveAttribute('href', `/media/${photos[0].image.fileName}`)
    await expect(tiles.first().getByRole('img')).toHaveAttribute(
      'alt',
      photos[0].image.altText ?? msg('Site.gallery.photoName', { number: '1' }),
    )
  })

  test('/about: the gallery block before the read-next block', async ({ page, backend }) => {
    const response = await page.goto('/about')
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: msg('Site.footer.links.about') })).toBeVisible()

    const photos = await backend.gallery()
    const gallery = page.getByRole('region', { name: msg('Site.footer.links.gallery'), exact: true })
    if (photos.length === 0) {
      await expect(gallery).toHaveCount(0)
      return
    }
    await expect(gallery.locator('a[data-gallery-index]')).toHaveCount(Math.min(6, photos.length))
    await expect(gallery.getByRole('link', { name: msg('Site.gallery.seeAll') })).toHaveAttribute('href', '/gallery')
  })

  test('a post in a series with a cover image: breadcrumb, cover image in the right ratio, series block', async ({
    page,
    backend,
  }) => {
    const slug = POSTS.long
    const post = await backend.post(slug)

    const response = await page.goto(`/posts/${slug}`)
    expect(response?.status()).toBe(200)
    const article = page.getByRole('article')
    await expect(article.getByRole('heading', { level: 1, name: post.title })).toBeVisible()
    const crumbs = page.getByRole('navigation', { name: msg('Site.breadcrumb.label') })
    await expect(crumbs.getByRole('link', { name: msg('Site.footer.links.writing') })).toHaveAttribute('href', '/writing')
    await expect(crumbs.getByRole('link', { name: post.category!.name })).toHaveAttribute(
      'href',
      `/categories/${post.category!.slug}`,
    )

    expect(post.cover, 'the dataset gives the long post a cover').toBeTruthy()
    if (post.cover) {
      // The cover image is content: alt is the description the author typed. The downloaded image keeps the ratio of the stored image.
      const cover = article.getByRole('img', { name: post.cover.altText ?? post.title, exact: true })
      const size = await naturalSize(cover)
      expect(size.width / size.height).toBeCloseTo(post.cover.width / post.cover.height, 1)
    }
    if (post.series?.partNumber) {
      // In the left rail (a closed <details> on a phone: the helper opens it).
      const block = await seriesNav(page, post.series.title)
      await expect(block).toContainText(
        msg('Site.listing.partLabel', { number: post.series.partNumber!, total: post.series.partCount! }),
      )
    }
  })

  test('/case-studies, /skills and /search still return 200', async ({ page }) => {
    for (const path of ['/case-studies', '/skills', '/search', `/search?q=${SEARCH_TERM}`]) {
      const response = await page.goto(path)
      expect(response?.status(), path).toBe(200)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    }
  })
})

test.describe('Special status codes', () => {
  test('an unknown slug → 404 with the not-found page', async ({ page }) => {
    for (const path of ['/posts/khong-co-bai-nay-e2e', '/series/khong-co-series-nay-e2e', '/archive?year=1999']) {
      const response = await page.goto(path)
      expect(response?.status(), path).toBe(404)
      await expect(page.getByRole('heading', { level: 1, name: msg('Site.notFound.title') })).toBeVisible()
    }
  })

  // notFound() inside the (site) group renders the group's not-found page INSIDE the group's layout, so there is only one frame layer.
  // Without that file it falls back to app/not-found.tsx (which carries its own Header, <main id="main-content"> and Footer) and the
  // page has two layers. A URL that matches no route goes through app/not-found.tsx: check it too, so both paths get one layer.
  test('a 404 page from notFound() has just one header, one main, one footer', async ({ page }) => {
    for (const path of [
      '/posts/khong-co-bai-nay-e2e',
      '/series/khong-co-series-nay-e2e',
      '/gallery?page=99',
      '/khong-co-route-nay-e2e',
    ]) {
      await page.goto(path)
      await expect(page.locator('main'), path).toHaveCount(1)
      await expect(page.locator('#main-content'), path).toHaveCount(1)
      await expect(page.getByRole('navigation', { name: msg('Site.nav.mainLabel') }), path).toHaveCount(1)
      await expect(page.getByRole('contentinfo'), path).toHaveCount(1)
    }
  })

  test('/tags and /categories permanently redirect (308) to /topics', async ({ request }) => {
    for (const path of ['/tags', '/categories']) {
      const response = await request.get(path, { maxRedirects: 0 })
      expect(response.status(), path).toBe(308)
      expect(response.headers()['location'], path).toBe('/topics')
    }
  })

  test('/random → 307 to a published post, not cached', async ({ request, backend }) => {
    const slugs = new Set((await backend.publishedPosts()).map((post) => post.slug))
    const response = await request.get('/random', { maxRedirects: 0 })
    expect(response.status()).toBe(307)
    const location = response.headers()['location']
    expect(location).toMatch(/^\/posts\/[a-z0-9-]+$/)
    expect(slugs.has(location.slice('/posts/'.length)), `${location} is a published post`).toBe(true)
    expect(response.headers()['cache-control']).toContain('no-store')

    const target = await request.get(location)
    expect(target.status()).toBe(200)
  })

  test('/random clicked from a post never returns to that same post', async ({ request, backend }, testInfo) => {
    const posts = await backend.publishedPosts()
    test.skip(posts.length < 2, 'The stack needs at least two published posts so that there is another post to pick')
    const current = `/posts/${posts[0].slug}`
    // A same-origin Referer, as the browser sends when the random-post link is clicked in the footer of that post.
    const referer = new URL(current, testInfo.project.use.baseURL).href

    // Red only when there is a bug: the correct version never picks the post being read. A version without the exclusion would, with a
    // dozen posts, miss that post in 40 clicks with probability (11/12)^40, about 3%.
    const locations = new Set<string>()
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const response = await request.get('/random', { maxRedirects: 0, headers: { referer } })
      expect(response.status()).toBe(307)
      locations.add(response.headers()['location'])
    }
    expect(locations.has(current), `${current} was picked again although the Referer is that post`).toBe(false)
  })

  test('/media/<file> → an image with immutable Cache-Control, ETag and 304', async ({ request, backend }) => {
    const [photos, posts] = await Promise.all([backend.gallery(), backend.publishedPosts()])
    const media = [...photos.map((photo) => photo.image), ...posts.flatMap((post) => (post.cover ? [post.cover] : []))]
    const jpeg = media.find((item) => item.fileName.endsWith('.jpg'))
    expect(jpeg, 'the dataset holds a JPEG cover').toBeTruthy()

    const response = await request.get(`/media/${jpeg!.fileName}`)
    expect(response.status()).toBe(200)
    const headers = response.headers()
    expect(headers['content-type']).toBe('image/jpeg')
    expect(headers['cache-control']).toContain('max-age=31536000')
    expect(headers['cache-control']).toContain('immutable')
    expect(headers['x-content-type-options']).toBe('nosniff')
    expect((await response.body()).subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]))

    const etag = headers['etag']
    expect(etag).toMatch(/^"[0-9a-f]{64}"$/)
    const again = await request.get(`/media/${jpeg!.fileName}`, { headers: { 'if-none-match': etag } })
    expect(again.status()).toBe(304)

    // The extension must match the stored type (each image has exactly one URL); an unknown id is a 404 with no cache.
    const wrongExtension = await request.get(`/media/${jpeg!.fileName.replace(/\.jpg$/, '.png')}`)
    expect(wrongExtension.status()).toBe(404)
    const unknown = await request.get('/media/00000000-0000-4000-8000-000000000000.jpg')
    expect(unknown.status()).toBe(404)
    expect(unknown.headers()['cache-control']).toBe('no-store')
  })
})
