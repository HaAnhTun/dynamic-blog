import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getPosts } from '@/lib/api'
import { getGallery } from '@/lib/gallery'
import { mediaPath } from '@/lib/media'
import { defaultSiteContent } from '@/content/defaults'
import { displayFont } from '@/components/site/display-font'
import type { Locale } from '@/i18n/config'
import { getSeriesList } from '@/lib/series'
import type { SiteContent } from '@/lib/site-content-types'
import { TEST_LOCALE } from '@/test/intl'
import type { GalleryPhoto, PostSummary, SeriesSummary } from '@/lib/types'
import { HOME_LIFE, HOME_POSTS } from '@/components/site/reader/reader-layout'
import Home, { generateMetadata, revalidate } from './page'
import { pageProps } from '@/test/page-props'
import { ALL_PROJECTS_LINK, FEATURED_PROJECTS_HEADING } from '@/test/fixtures/vi/removed-projects'
import { agentSkill } from '@/test/agent-skills'
import { msg } from '@/test/render-intl'

const { site, about, profile, skills } = defaultSiteContent(TEST_LOCALE)

const metadata = await generateMetadata(pageProps())

/** The site content of the next render: the packaged defaults unless a test sets something else. */
const siteContent = vi.hoisted(() => ({ override: null as SiteContent | null }))
vi.mock('@/lib/site-content', () => ({
  SITE_CONTENT_TAG: 'site-content',
  getSiteContent: async (locale: Locale) => siteContent.override ?? defaultSiteContent(locale),
}))

/**
 * `Home` is an async Server Component, so React Testing Library cannot render it —
 * `render(<Home />)` hands RTL a promise. It is an ordinary exported async function, so
 * these tests call it and render the tree it returns. That keeps the real module under
 * test, including the fetch arguments and the fallback rule, rather than a helper
 * extracted for testability.
 *
 * The section components are NOT mocked. Each has its own test file for its own branches,
 * but a page that composes eight of them has one failure mode no component test can see:
 * a section left out, rendered twice, or rendered in the wrong order. Rendering the real
 * tree is what catches that, and it is also the only way to count the h1s and check the
 * heading outline of the actual page.
 */
vi.mock('@/lib/api', () => ({ getPosts: vi.fn() }))
// The "Photos" section is a secondary block: on failure or empty it does not render. By default every test gets an
// empty gallery, so the tests about other parts of the page see exactly the page of a site with no photos yet.
vi.mock('@/lib/gallery', () => ({ getGallery: vi.fn() }))

// The "Series" block is a secondary block like the photos: on failure or empty it does not render. By default every test gets no
// series, so the tests about other parts of the page see exactly the page of a site that has none yet.
vi.mock('@/lib/series', () => ({ getSeriesList: vi.fn() }))

/** The bands of the rendered page: every child of its wrapper except the JSON-LD `<script>`. */
const bands = (container: HTMLElement) =>
  Array.from(container.firstElementChild!.children).filter((el) => el.tagName !== 'SCRIPT')

/** The band that holds the heading with this id. */
const bandOf = (container: HTMLElement, id: string) => bands(container).find((band) => band.querySelector(`#${id}`))!

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const photo = (n: number): GalleryPhoto => ({
  id: uuid(100 + n),
  image: {
    id: uuid(n),
    fileName: `${uuid(n)}.jpg`,
    width: 1600,
    height: 1200,
    altText: `Photo description ${n}`,
    dominantColor: null,
  },
  caption: null,
  takenOn: null,
})

function stubGallery(photos: GalleryPhoto[]) {
  vi.mocked(getGallery).mockImplementation(async ({ page, size }) => ({
    items: photos.slice(0, size),
    meta: { page, size, totalElements: photos.length, totalPages: photos.length > 0 ? 1 : 0 },
  }))
}

const SIX_PHOTOS = [1, 2, 3, 4, 5, 6].map(photo)

beforeEach(() => {
  stubGallery([])
  vi.mocked(getSeriesList).mockResolvedValue([])
})

const seriesItem = (n: number): SeriesSummary => ({
  id: uuid(500 + n),
  title: `Series ${n}`,
  slug: `series-${n}`,
  description: `Description of series ${n}.`,
  postCount: n + 1,
  readingMinutes: 10 * n,
  latestPublishedAt: '2026-10-05T10:00:00Z',
  parts: [{ slug: `series-${n}-part-1`, title: `Series ${n} part 1` }],
})

const post = (n: number): PostSummary => ({
  id: `p${n}`,
  title: `Post ${n}`,
  slug: `bai-viet-${n}`,
  excerpt: `Excerpt ${n}.`,
  // The public list only ever returns PUBLISHED, so the fixture says so rather than
  // leaving a required field to be filled in by accident.
  status: 'PUBLISHED',
  category: null,
  tags: [],
  publishedAt: '2026-10-03T18:23:29Z',
  featured: false,
  readingMinutes: 1,
})

/**
 * Answers from the `featured` set or the unfiltered set depending on what was asked for,
 * which is what makes the fallback observable. A mock that returned one fixed list could
 * not tell "fell back correctly" from "never passed featured at all".
 */
function mockApi({ featured, recent }: { featured: PostSummary[]; recent: PostSummary[] }) {
  vi.mocked(getPosts).mockImplementation(async (params) => {
    const items = params.featured === true ? featured : recent
    return {
      items,
      meta: { page: params.page, size: params.size, totalElements: items.length, totalPages: 1 },
    }
  })
}

afterEach(() => {
  siteContent.override = null
  vi.mocked(getPosts).mockReset()
  vi.mocked(getGallery).mockReset()
  vi.mocked(getSeriesList).mockReset()
})

/** The packaged defaults share no skill: a test about the skill band brings its own. */
const withSkill = (): SiteContent => ({ ...defaultSiteContent('vi'), agentSkills: [agentSkill('a-skill')] })

describe('Home — the writing section', () => {
  it('shows the shared skills between the posts and the series, and no band without skills', async () => {
    mockApi({ featured: [post(1)], recent: [] })
    const content = withSkill()
    siteContent.override = content
    const { container, unmount } = render(await Home(pageProps()))
    const skills = container.querySelector('#skill')
    expect(skills).toHaveTextContent(msg('Site.agentSkills.boardTitle'))
    expect(container.querySelector('#bai-viet')!.compareDocumentPosition(skills!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    unmount()

    siteContent.override = { ...content, agentSkills: [] }
    expect(render(await Home(pageProps())).container.querySelector('#skill')).toBeNull()
  })

  it('has no skill band with the packaged defaults, on a site where the owner never saved the section', async () => {
    mockApi({ featured: [post(1)], recent: [] })

    expect(render(await Home(pageProps())).container.querySelector('#skill')).toBeNull()
  })

  it('asks for the featured posts and renders them without a second request', async () => {
    mockApi({ featured: [post(1), post(2), post(3)], recent: [post(9)] })

    render(await Home(pageProps()))

    // Pins the size and the tri-state parameter. `featured: true` and not a variable:
    // lib/api.ts drops a `false`, so a boolean flag here would be silently ignored.
    expect(getPosts).toHaveBeenCalledWith({ page: 0, size: 3, featured: true, language: 'vi' })
    expect(getPosts, 'the fallback must not run when something is featured').toHaveBeenCalledTimes(1)

    expect(screen.getByRole('link', { name: 'Post 1' })).toHaveAttribute('href', '/posts/bai-viet-1')
    expect(screen.getByText('Post 3')).toBeInTheDocument()
    // Makes the fallback test below discriminating: the recent list is reachable from
    // the mock, so its absence here proves the page chose the featured one.
    expect(screen.queryByText('Post 9')).not.toBeInTheDocument()
  })

  it('falls back to the most recent posts when nothing is featured', async () => {
    // The state every fresh database starts in: posts exist, none is featured. Without
    // the fallback the homepage renders a heading, an "All posts" link and a hole.
    mockApi({ featured: [], recent: [post(9), post(10)] })

    const { container } = render(await Home(pageProps()))

    expect(getPosts).toHaveBeenCalledTimes(2)
    expect(getPosts).toHaveBeenNthCalledWith(1, { page: 0, size: 3, featured: true, language: 'vi' })
    // Exactly this object: no `featured` key at all. `{ page: 0, size: 3, featured: false }`
    // fails here, which is the point — absent and false stay distinguishable at the API.
    expect(getPosts).toHaveBeenNthCalledWith(2, { page: 0, size: 3, language: 'vi' })

    expect(screen.getByText('Post 9')).toBeInTheDocument()
    expect(screen.getByText('Post 10')).toBeInTheDocument()
    expect(container.querySelectorAll('article')).toHaveLength(2)
    expect(screen.queryByText(msg('Site.home.empty'))).not.toBeInTheDocument()
  })

  it('each post is a tile with an h3, a cover and a category, with no tag row', async () => {
    const kienTruc = { id: 'c1', name: 'Architecture', slug: 'kien-truc', description: null }
    mockApi({
      featured: [{ ...post(1), category: kienTruc, tags: [{ id: 't1', name: 'Lessons', slug: 'bai-hoc' }] }, post(2)],
      recent: [],
    })

    const { container } = render(await Home(pageProps()))
    const section = container.querySelector('#bai-viet')!.closest('section')!

    expect(screen.getByRole('heading', { level: 2, name: msg('Site.footer.links.startHere') })).toBe(
      container.querySelector('#bai-viet'),
    )
    const tiles = section.querySelectorAll('article')
    expect(tiles).toHaveLength(2)
    for (const tile of tiles) {
      expect(tile.querySelectorAll('h3')).toHaveLength(1)
      expect(tile.querySelectorAll('svg.cover-art')).toHaveLength(1)
    }
    expect(within(section).getAllByRole('link', { name: 'Post 1' })).toHaveLength(1)

    // No tag row on the home page: the three sample posts are an invitation to read, not a table of contents.
    expect(within(section).queryByRole('list', { name: msg('Site.article.tagsLabel') })).not.toBeInTheDocument()
    expect(section.querySelector('a[href^="/tags/"]')).toBeNull()
    expect(within(section).getByRole('link', { name: 'Architecture' })).toHaveAttribute('href', '/categories/kien-truc')
  })

  it('offers the other language when this one has no posts but the other has', async () => {
    vi.mocked(getPosts).mockImplementation(async (params) => {
      const items = params.language === 'en' ? [post(1)] : []
      return { items, meta: { page: params.page, size: params.size, totalElements: items.length, totalPages: 1 } }
    })

    render(await Home(pageProps()))

    expect(getPosts).toHaveBeenCalledWith({ page: 0, size: 3, featured: true, language: 'vi' })
    expect(screen.getByText(msg('Site.languageFallback.message'))).toBeInTheDocument()
    expect(screen.getByRole('link', { name: msg('Site.languageFallback.link', { language: 'English' }) })).toHaveAttribute(
      'href',
      '/en',
    )
    expect(screen.queryByText(msg('Site.home.empty'))).not.toBeInTheDocument()
  })

  it('says so, once, when the blog has published nothing at all', async () => {
    mockApi({ featured: [], recent: [] })

    const { container } = render(await Home(pageProps()))

    // Two for the list, one probing the other language for the fallback link.
    expect(getPosts).toHaveBeenCalledTimes(3)
    expect(screen.getByText(msg('Site.home.empty'))).toBeInTheDocument()
    // Element, not text: an `items.map` over an empty list would leave the assertion
    // above true while rendering empty cards.
    expect(container.querySelector('article')).toBeNull()
    // The rest of the page still has to be there — the writing section going quiet must
    // not take the portfolio with it.
    expect(container.querySelectorAll('h1')).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 2, name: msg('Site.home.timeline.title') })).toBeInTheDocument()
  })
})

describe('Home — "Best posts" or "New posts"', () => {
  /** The posts section, found by id rather than by name: the name is exactly what is being checked. */
  const writing = (container: HTMLElement) => container.querySelector('#bai-viet')!.closest('section')!

  it('with curated posts: "Best posts", a lead sentence, "Full list" to /start-here and "All posts" to /writing', async () => {
    mockApi({ featured: [post(1), post(2), post(3)], recent: [post(9)] })

    const { container } = render(await Home(pageProps()))
    const section = writing(container)

    expect(within(section).getByRole('heading', { level: 2 })).toHaveTextContent(msg('Site.footer.links.startHere'))
    expect(within(section).getByText(msg('Site.home.featuredLead', { count: 3 }))).toBeInTheDocument()

    // The action in the heading row points to the whole curated list, not /writing.
    expect(within(section).getByRole('link', { name: msg('Site.home.fullList') })).toHaveAttribute('href', '/start-here')
    // "All posts" is exactly one link, beside it.
    expect(within(section).getByRole('link', { name: msg('Site.startHere.allPosts') })).toHaveAttribute('href', '/writing')
    expect(screen.queryByRole('heading', { name: msg('Site.home.recentTitle') })).not.toBeInTheDocument()
  })

  it('the lead sentence states the exact number of posts shown: it does not say "three posts" when there are only two', async () => {
    mockApi({ featured: [post(1), post(2)], recent: [] })
    const { container, unmount } = render(await Home(pageProps()))
    expect(within(writing(container)).getByText(msg('Site.home.featuredLead', { count: 2 }))).toBeInTheDocument()
    expect(within(writing(container)).queryByText(msg('Site.home.featuredLead', { count: 3 }))).not.toBeInTheDocument()
    unmount()

    mockApi({ featured: [post(1)], recent: [] })
    const one = render(await Home(pageProps()))
    expect(within(writing(one.container)).getByText(msg('Site.home.featuredLead', { count: 1 }))).toBeInTheDocument()
  })

  it('without curated posts: "New posts", no lead sentence, action "All posts" to /writing', async () => {
    mockApi({ featured: [], recent: [post(9), post(10)] })

    const { container } = render(await Home(pageProps()))
    const section = writing(container)

    expect(within(section).getByRole('heading', { level: 2 })).toHaveTextContent(msg('Site.home.recentTitle'))
    expect(screen.queryByRole('heading', { name: msg('Site.footer.links.startHere') })).not.toBeInTheDocument()
    for (const count of [1, 2, 3, 4]) {
      expect(within(section).queryByText(msg('Site.home.featuredLead', { count }))).not.toBeInTheDocument()
    }
    // The newest posts are not a curated list: no link to /start-here pretends they are.
    expect(section.querySelector('a[href="/start-here"]')).toBeNull()
    expect(within(section).getAllByRole('link', { name: msg('Site.startHere.allPosts') })).toHaveLength(1)
    expect(within(section).getByRole('link', { name: msg('Site.startHere.allPosts') })).toHaveAttribute('href', '/writing')
  })
})

describe('Home — section "Series"', () => {
  const section = (container: HTMLElement) => container.querySelector('#series')!.closest('section')!

  it('asks for the series of the page language and shows the first three with their covers', async () => {
    mockApi({ featured: [post(1)], recent: [] })
    vi.mocked(getSeriesList).mockResolvedValue([1, 2, 3, 4].map(seriesItem))

    const { container } = render(await Home(pageProps()))

    expect(getSeriesList).toHaveBeenCalledWith('vi')
    const block = within(section(container))
    expect(block.getByRole('heading', { level: 2 })).toHaveTextContent(msg('Site.home.seriesTitle'))
    expect(block.getByText(msg('Site.home.seriesLead'))).toBeInTheDocument()
    expect(block.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Series 1', 'Series 2', 'Series 3'])
    expect(block.getByRole('link', { name: 'Series 1' })).toHaveAttribute('href', '/series/series-1')
    expect(block.getByText('Description of series 2.')).toBeInTheDocument()
    expect(block.queryByText('Series 4')).not.toBeInTheDocument()
    expect(section(container).querySelectorAll('article svg.cover-art')).toHaveLength(3)
  })

  it('states the number of parts and links to the whole list, with no part list of its own', async () => {
    mockApi({ featured: [post(1)], recent: [] })
    vi.mocked(getSeriesList).mockResolvedValue([seriesItem(2)])

    const { container } = render(await Home(pageProps()))
    const block = within(section(container))

    expect(block.getByText(msg('Site.listing.seriesMeta.parts', { count: 3 }))).toBeInTheDocument()
    expect(block.getByRole('link', { name: msg('Site.home.allSeries') })).toHaveAttribute('href', '/series')
    expect(section(container).querySelector('ol')).toBeNull()
    expect(block.queryByRole('link', { name: 'Series 2 part 1' })).not.toBeInTheDocument()
  })

  it('is a band of its own right after the shared skills, on the plain page: their desk is grey, two grey bands read as one', async () => {
    siteContent.override = withSkill()
    mockApi({ featured: [post(1)], recent: [] })
    vi.mocked(getSeriesList).mockResolvedValue([seriesItem(1)])

    const { container } = render(await Home(pageProps()))

    const band = bandOf(container, 'series')
    expect(bands(container).indexOf(band)).toBe(bands(container).indexOf(bandOf(container, 'skill')) + 1)
    expect(bandOf(container, 'skill').querySelector('.bg-neutral-100')).not.toBeNull()
    expect(band.className).not.toMatch(/\bbg-/)
  })

  it('no series: no section and no empty band', async () => {
    mockApi({ featured: [post(1)], recent: [] })

    const { container } = render(await Home(pageProps()))

    expect(container.querySelector('#series')).toBeNull()
    expect(container.querySelector('a[href="/series"]')).toBeNull()
    for (const band of bands(container)) expect(band.querySelector('h1, h2')).not.toBeNull()
  })

  it('failing series API: the page still renders, only the section is missing', async () => {
    mockApi({ featured: [post(1)], recent: [] })
    vi.mocked(getSeriesList).mockRejectedValue(new Error('fetch failed'))

    const { container } = render(await Home(pageProps()))

    expect(container.querySelector('#series')).toBeNull()
    expect(screen.getByRole('link', { name: 'Post 1' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: msg('Site.contact.title') })).toBeInTheDocument()
  })
})

describe('Home — section "Photos"', () => {
  it('asks for the first six gallery photos', async () => {
    mockApi({ featured: [post(1)], recent: [] })
    stubGallery(SIX_PHOTOS)

    await Home(pageProps())

    expect(getGallery).toHaveBeenCalledWith({ page: 0, size: 6 })
  })

  it('with photos: the "Photos" section (id anh) sits between "Journey" and "Contact", six cells pointing at the original photos', async () => {
    mockApi({ featured: [post(1)], recent: [] })
    stubGallery(SIX_PHOTOS)

    const { container } = render(await Home(pageProps()))

    const heading = screen.getByRole('heading', { level: 2, name: msg('Site.footer.links.gallery') })
    expect(heading).toHaveAttribute('id', 'anh')
    const section = screen.getByRole('region', { name: msg('Site.footer.links.gallery') })
    expect(
      within(section)
        .getAllByRole('link')
        .filter((a) => a.getAttribute('href')?.startsWith('/media/'))
        .map((a) => a.getAttribute('href')),
    ).toEqual(SIX_PHOTOS.map((p) => mediaPath(p.image)))
    expect(within(section).getByRole('link', { name: msg('Site.gallery.seeAll') })).toHaveAttribute('href', '/gallery')

    const h2s = Array.from(container.querySelectorAll('h2')).map((h) => h.textContent)
    expect(h2s.indexOf(msg('Site.footer.links.gallery'))).toBe(h2s.indexOf(msg('Site.home.timeline.title')) + 1)
    expect(h2s.indexOf(msg('Site.contact.title'))).toBe(h2s.indexOf(msg('Site.footer.links.gallery')) + 1)
    // No figures anywhere on the home page: no "6 photos".
    expect(within(section).queryByText(new RegExp(msg('Admin.gallery.manager.tally', { count: '\d+' })))).not.toBeInTheDocument()
  })

  it('empty gallery: no "Photos" section, no orphan heading', async () => {
    mockApi({ featured: [post(1)], recent: [] })

    const { container } = render(await Home(pageProps()))

    expect(screen.queryByRole('heading', { name: msg('Site.footer.links.gallery') })).not.toBeInTheDocument()
    expect(container.querySelector('#anh')).toBeNull()
    expect(container.querySelector('a[href="/gallery"]')).toBeNull()
  })

  it('failing gallery: the page still renders all the other parts, only the "Photos" section is missing', async () => {
    mockApi({ featured: [post(1)], recent: [] })
    vi.mocked(getGallery).mockRejectedValue(new Error('fetch failed'))

    const { container } = render(await Home(pageProps()))

    expect(container.querySelector('#anh')).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: msg('Site.contact.title') })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Post 1' })).toBeInTheDocument()
  })
})

describe('Home — structure', () => {
  it('renders no <main> of its own', async () => {
    // app/layout.tsx owns `<main id="main-content">`. Two main landmarks in one document
    // is invalid HTML and makes "skip to main content" ambiguous; the previous version of
    // this file emitted the second one, measured live on the dev server.
    mockApi({ featured: [post(1)], recent: [] })

    const { container } = render(await Home(pageProps()))

    expect(container.querySelector('main')).toBeNull()
  })

  it('has exactly one h1, and it is the hero headline', async () => {
    mockApi({ featured: [post(1)], recent: [] })

    const { container } = render(await Home(pageProps()))

    const h1s = container.querySelectorAll('h1')
    expect(h1s).toHaveLength(1)
    expect(h1s[0]?.textContent).toBe(profile.hero.headline)
  })

  it('descends through heading levels without skipping one', async () => {
    mockApi({ featured: [post(1)], recent: [] })

    const { container } = render(await Home(pageProps()))

    const levels = Array.from(container.querySelectorAll('h1, h2, h3, h4, h5, h6')).map((heading) => Number(heading.tagName[1]))

    expect(levels[0], 'the first heading on the page must be the h1').toBe(1)
    for (let i = 1; i < levels.length; i += 1) {
      // Going back up any number of levels is fine; going down more than one at a time
      // is the defect — an h2 followed by an h4 leaves a rung missing in the outline.
      expect(levels[i]! - levels[i - 1]!, `heading ${i} jumps from h${levels[i - 1]} to h${levels[i]}`).toBeLessThanOrEqual(1)
    }
  })

  it('without photos and without series: seven sections in the defined order, and none for the professional skills of About', async () => {
    siteContent.override = withSkill()
    mockApi({ featured: [post(1)], recent: [] })

    const { container } = render(await Home(pageProps()))

    const headings = Array.from(container.querySelectorAll('h1, h2')).map((h) => h.textContent)
    expect(headings).toEqual([
      profile.hero.headline,
      msg('Site.footer.links.startHere'),
      msg('Site.home.introTitle'),
      msg('Site.home.now.title'),
      msg('Site.agentSkills.boardTitle'),
      msg('Site.home.timeline.title'),
      msg('Site.contact.title'),
    ])
  })

  it('with series: the "Series" section comes after the posts, the two blocks beside them and the shared skills', async () => {
    siteContent.override = withSkill()
    mockApi({ featured: [post(1)], recent: [] })
    vi.mocked(getSeriesList).mockResolvedValue([seriesItem(1)])

    const { container } = render(await Home(pageProps()))

    const headings = Array.from(container.querySelectorAll('h1, h2')).map((h) => h.textContent)
    expect(headings).toEqual([
      profile.hero.headline,
      msg('Site.footer.links.startHere'),
      msg('Site.home.introTitle'),
      msg('Site.home.now.title'),
      msg('Site.agentSkills.boardTitle'),
      msg('Site.home.seriesTitle'),
      msg('Site.home.timeline.title'),
      msg('Site.contact.title'),
    ])
  })

  it('with photos: eight sections, "Photos" between "Journey" and "Contact"', async () => {
    siteContent.override = withSkill()
    mockApi({ featured: [post(1)], recent: [] })
    stubGallery(SIX_PHOTOS)

    const { container } = render(await Home(pageProps()))

    const headings = Array.from(container.querySelectorAll('h1, h2')).map((h) => h.textContent)
    expect(headings).toEqual([
      profile.hero.headline,
      msg('Site.footer.links.startHere'),
      msg('Site.home.introTitle'),
      msg('Site.home.now.title'),
      msg('Site.agentSkills.boardTitle'),
      msg('Site.home.timeline.title'),
      msg('Site.footer.links.gallery'),
      msg('Site.contact.title'),
    ])
  })

  it('failing gallery: exactly seven sections again', async () => {
    siteContent.override = withSkill()
    mockApi({ featured: [post(1)], recent: [] })
    vi.mocked(getGallery).mockRejectedValue(new Error('fetch failed'))

    const { container } = render(await Home(pageProps()))

    expect(Array.from(container.querySelectorAll('h1, h2')).map((h) => h.textContent)).toHaveLength(7)
  })

  it('gives every band the gutter of the header', async () => {
    siteContent.override = withSkill()
    // The defect this catches has no type error: one band written with its own `px-6` puts two blocks of the page at two left
    // edges. Container owns the gutter; the hero, flush with the frame lines, repeats it on its text cell.
    mockApi({ featured: [post(1)], recent: [] })
    stubGallery(SIX_PHOTOS)
    vi.mocked(getSeriesList).mockResolvedValue([seriesItem(1)])

    const { container } = render(await Home(pageProps()))

    const [hero, ...rest] = bands(container)
    // Posts with introduction and now, skills, series, journey with photos, contact. The skill band is flush with the frame lines like
    // the hero and brings its own gutter (SkillBand.test.tsx).
    expect(rest).toHaveLength(5)
    const skills = bandOf(container, 'skill')
    expect(skills.classList).not.toContain('px-4')
    expect(hero!.tagName).toBe('HEADER')
    expect(hero!.firstElementChild!.className).toMatch(/(^| )px-4 .*sm:px-6/)
    for (const band of rest.filter((band) => band !== skills)) {
      const frames = [band, ...band.querySelectorAll('*')].filter((el) => el.classList.contains('max-w-[87.5rem]'))
      expect(frames, band.className).toHaveLength(1)
      for (const cls of ['px-4', 'sm:px-6', 'mx-auto', 'py-12', 'md:py-18']) expect(frames[0]!.classList).toContain(cls)
    }
  })

  it('puts the posts beside the introduction and "Now", and after them in the DOM, which is the phone order', async () => {
    mockApi({ featured: [post(1)], recent: [] })

    const { container } = render(await Home(pageProps()))

    const grid = container.querySelector('#bai-viet')!.closest('section')!.parentElement!
    expect(grid.className).toBe(HOME_POSTS)
    expect(grid.children).toHaveLength(2)
    expect(Array.from(grid.children[1]!.querySelectorAll('h2')).map((h) => h.id)).toEqual(['gioi-thieu', 'hien-tai'])
    // The generated cover that takes the spare height of that column.
    expect(grid.children[1]!.querySelectorAll('svg.cover-art')).toHaveLength(1)
  })

  it('without posts: the introduction and "Now" share a row under the message, with no filler cover', async () => {
    mockApi({ featured: [], recent: [] })

    const { container } = render(await Home(pageProps()))

    const pair = container.querySelector('#gioi-thieu')!.closest('section')!.parentElement!
    expect(pair.className).toContain('lg:grid-cols-2')
    expect(pair.children).toHaveLength(2)
    expect(container.querySelector(`[class="${HOME_POSTS}"]`)).toBeNull()
    expect(pair.querySelector('svg.cover-art')).toBeNull()
  })

  it('a short journey and six photos get a row each; with entries enough they stand side by side', async () => {
    mockApi({ featured: [post(1)], recent: [] })
    stubGallery(SIX_PHOTOS)
    const short = render(await Home(pageProps()))
    expect(short.container.querySelector(`[class="${HOME_LIFE}"]`)).toBeNull()
    expect(short.container.querySelector('#chang-duong')!.closest('section')!.querySelector('ol')!.className).toContain(
      'lg:columns-2',
    )
    short.unmount()

    const defaults = defaultSiteContent(TEST_LOCALE)
    const summary = 'A sentence about the work that is long enough to take two lines in its column of the page.'
    const entries = [1, 2, 3].map((n) => ({ ...defaults.timeline.entries[0]!, title: `Role ${n}`, summary }))
    siteContent.override = { ...defaults, timeline: { ...defaults.timeline, entries } }
    const long = render(await Home(pageProps()))
    const pair = long.container.querySelector(`[class="${HOME_LIFE}"]`)!
    expect(Array.from(pair.querySelectorAll('h2')).map((h) => h.id)).toEqual(['chang-duong', 'anh'])
  })

  it('shows two paragraphs of the introduction at most, and one below lg', async () => {
    const defaults = defaultSiteContent(TEST_LOCALE)
    const sections = [{ id: 'who', title: 'Who', body: ['First.', 'Second.', 'Third.'] }]
    siteContent.override = { ...defaults, about: { ...defaults.about, sections } }
    mockApi({ featured: [post(1)], recent: [] })

    render(await Home(pageProps()))

    expect(screen.getByText('First.')).not.toHaveClass('max-lg:hidden')
    expect(screen.getByText('Second.')).toHaveClass('max-lg:hidden')
    expect(screen.queryByText('Third.')).not.toBeInTheDocument()
  })

  it('carries the display font on its wrapper, not on the document', async () => {
    mockApi({ featured: [post(1)], recent: [] })

    const { container } = render(await Home(pageProps()))

    expect(container.children).toHaveLength(1)
    expect(container.firstElementChild!.className).toContain(displayFont.variable)
  })

  it('has no skills section: no heading, no anchor, no skill names from the site content', async () => {
    mockApi({ featured: [post(1)], recent: [] })

    const { container } = render(await Home(pageProps()))

    expect(container.querySelector('#ky-nang')).toBeNull()
    expect(container.querySelector('a[href*="#ky-nang"]')).toBeNull()
    expect(screen.queryByRole('heading', { name: msg('Admin.settings.skills.groups') })).not.toBeInTheDocument()
    for (const group of skills) {
      expect(screen.queryByRole('heading', { level: 3, name: group.title }), group.title).not.toBeInTheDocument()
    }
  })

  it('without photos: the journey alone in its band, and the other bands are there', async () => {
    siteContent.override = withSkill()
    mockApi({ featured: [post(1)], recent: [] })

    const { container } = render(await Home(pageProps()))

    expect(Array.from(bandOf(container, 'chang-duong').querySelectorAll('h2')).map((h) => h.id)).toEqual(['chang-duong'])
    expect(bands(container)).toHaveLength(5)
  })

  it('keeps every section anchor', async () => {
    mockApi({ featured: [post(1)], recent: [] })
    stubGallery(SIX_PHOTOS)
    vi.mocked(getSeriesList).mockResolvedValue([seriesItem(1)])

    const { container } = render(await Home(pageProps()))

    for (const id of ['gioi-thieu', 'bai-viet', 'series', 'chang-duong', 'hien-tai', 'anh', 'lien-he']) {
      expect(container.querySelector(`h2#${id}`), id).not.toBeNull()
      expect(container.querySelector(`section[aria-labelledby="${id}"]`), `section named by ${id}`).not.toBeNull()
    }
  })

  it('reads no searchParams, so none of the ?page parsing can creep back', async () => {
    // The post list and its `?page` have moved to /writing, and with them the digit-shape
    // check, the MAX_PAGE refusal and the AcceptsGeneratedProps tripwire this file used to
    // carry. Those guards were each written against a measured failure, so dropping them
    // is only safe while this page reads no searchParams at all. The page takes one argument,
    // the props that carry the locale (`params`), and the source must not touch `searchParams`.
    expect(Home.length).toBe(1)
    const source = readFileSync(join(process.cwd(), 'app/[locale]/(site)/page.tsx'), 'utf8')
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    expect(code).not.toMatch(/searchParams/)
  })
})

describe('Home — portfolio content', () => {
  it('introduces the author in prose and links to /about', async () => {
    mockApi({ featured: [post(1)], recent: [] })

    render(await Home(pageProps()))

    const who = about.sections.find((section) => section.id === 'who')
    expect(who, 'the site content must still carry the `who` section').toBeDefined()
    expect(screen.getByText(who!.body[0]!)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: msg('Site.home.aboutLink') })).toHaveAttribute('href', '/about')

    // Not the whole About page: the other four sections stay on /about.
    for (const section of about.sections.filter((s) => s.id !== 'who')) {
      expect(screen.queryByText(section.body[0]!), section.id).not.toBeInTheDocument()
    }
  })

  it('carries no portfolio section and no link into the removed /projects route', async () => {
    // The owner's decision: the projects shown here were work projects, not personal
    // ones, and are not published. The data file, both routes and the card component
    // are gone — so a section rebuilt from a hardcoded list, or a leftover link, is a
    // link to a 404. This asserts the ABSENCE on the rendered page rather than the
    // absence of the file, which is the channel a reader actually meets.
    mockApi({ featured: [post(1)], recent: [] })

    const { container } = render(await Home(pageProps()))

    expect(screen.queryByRole('heading', { name: FEATURED_PROJECTS_HEADING })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: ALL_PROJECTS_LINK })).not.toBeInTheDocument()
    const hrefs = Array.from(container.querySelectorAll('a')).map((a) => a.getAttribute('href'))
    expect(hrefs.filter((href) => href?.startsWith('/projects'))).toEqual([])
    expect(container.querySelector('#du-an')).toBeNull()
  })

  it('shows no invented numbers: no progress bar and no percentage anywhere on the page', async () => {
    mockApi({ featured: [post(1)], recent: [] })

    const { container } = render(await Home(pageProps()))

    // There is no measurement behind "85% Java" in this repository, so a number would be invented to look precise.
    expect(container.querySelectorAll('[role="progressbar"], progress, meter')).toHaveLength(0)
    expect(container.textContent).not.toContain('%')
  })

  it('links to the two section pages the hero promises', async () => {
    mockApi({ featured: [post(1)], recent: [] })

    const { container } = render(await Home(pageProps()))

    expect(screen.getByRole('link', { name: msg('Site.hero.readPosts') })).toHaveAttribute('href', '/writing')
    expect(screen.getByRole('link', { name: msg('Site.footer.links.about') })).toHaveAttribute('href', '/about')
    // In the posts section: an item of "Now" may carry a link with the same words.
    const posts = within(container.querySelector<HTMLElement>('section[aria-labelledby="bai-viet"]')!)
    expect(posts.getByRole('link', { name: msg('Site.startHere.allPosts') })).toHaveAttribute('href', '/writing')
  })
})

describe('Home — route metadata', () => {
  it('declares the revalidate window the route is supposed to have', () => {
    // Nothing else observes this. Changing 300, or deleting the export, leaves every other
    // test in the suite green.
    expect(revalidate).toBe(300)
  })

  it('under /en the home page is /en, with hreflang for both languages', async () => {
    const english = await generateMetadata(pageProps('en'))

    expect(english.alternates?.canonical).toBe('/en')
    expect(english.openGraph?.url).toBe('/en')
    expect(english.alternates?.languages).toEqual({ vi: '/', en: '/en', 'x-default': '/' })
    expect(metadata.alternates?.languages).toEqual({ vi: '/', en: '/en', 'x-default': '/' })
  })

  it('states its own canonical, title and description', () => {
    // alternates.canonical is inherited from the root layout by every page that omits it,
    // so a page that sets its own cannot be broken by a later fix to that inheritance.
    expect(metadata.alternates?.canonical).toBe('/')
    expect(metadata.description).toBe(site.positioning)

    // `absolute`, not a bare string: the root layout's title.template would otherwise
    // append the author's name to a title that already contains it. The separator is an
    // interpunct because a tagline may itself contain an em dash.
    expect(metadata.title).toEqual({ absolute: `${site.name} · ${site.tagline}` })
    expect((metadata.title as { absolute: string }).absolute).not.toMatch(/—.*—/)

    expect(metadata.openGraph).toMatchObject({
      type: 'website',
      url: '/',
      description: site.positioning,
      locale: 'vi_VN',
      siteName: site.name,
    })
    // og:url IS the canonical, not a second expression that happens to agree with it.
    expect(metadata.openGraph?.url).toBe(metadata.alternates?.canonical)
    // The homepage's own twitter:title was the bare site name until lib/metadata.ts —
    // measured: `twitter:title = "the owner name"` while og:title carried the full
    // title. The root layout's twitter block was being inherited whole, exactly like the
    // openGraph block was on the five listing routes.
    expect(metadata.twitter?.title).toBe(`${site.name} · ${site.tagline}`)
  })
})

describe('landmarks', () => {
  it('names every section with a heading that exists on the page', async () => {
    mockApi({ featured: [post(1), post(2), post(3)], recent: [post(4)] })
    stubGallery(SIX_PHOTOS)

    const { container } = render(await Home(pageProps()))

    // A <section> with no accessible name is not exposed as a region landmark at all,
    // so a reader using landmark navigation on an eight-section homepage would get one
    // jump target instead of eight. SectionHeading already puts its id on the <h2>; the
    // aria-labelledby is what connects them.
    const sections = [...container.querySelectorAll('section')]
    expect(sections.length, 'the homepage should be built from sections').toBeGreaterThan(4)

    for (const section of sections) {
      const labelledBy = section.getAttribute('aria-labelledby')
      expect(labelledBy, `a <section> with no aria-labelledby: ${section.className}`).toBeTruthy()
      // And the target must EXIST. A dangling aria-labelledby is worse than none: the
      // element claims a name, the name resolves to nothing, and a screen reader
      // announces an unnamed region anyway — with no warning from anything.
      expect(
        container.querySelector(`#${labelledBy}`),
        `aria-labelledby="${labelledBy}" points at no element on this page`,
      ).not.toBeNull()
    }
  })
})
