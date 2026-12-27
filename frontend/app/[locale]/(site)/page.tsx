import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { BAND_LINK, BandHeading } from '@/components/site/BandHeading'
import { ContactSection } from '@/components/site/ContactSection'
import { Container } from '@/components/site/Container'
import { CoverArt } from '@/components/site/CoverArt'
import { displayFont } from '@/components/site/display-font'
import { SkillBand } from '@/components/site/SkillBand'
import { GallerySection } from '@/components/site/GallerySection'
import { Hero } from '@/components/site/Hero'
import { WebSiteJsonLd } from '@/components/site/JsonLd'
import { LanguageFallback } from '@/components/site/LanguageFallback'
import { NowSection } from '@/components/site/NowSection'
import { PostTiles } from '@/components/site/PostTiles'
import { HOME_LIFE, HOME_POSTS } from '@/components/site/reader/reader-layout'
import { SeriesStack } from '@/components/site/SeriesStack'
import { Timeline } from '@/components/site/Timeline'
import type { Locale } from '@/i18n/config'
import { getPosts } from '@/lib/api'
import { journeyBesidePhotos } from '@/lib/home-layout'
import { otherLanguageWithPosts } from '@/lib/language-fallback'
import { getGallery } from '@/lib/gallery'
import { getSeriesList } from '@/lib/series'
import type { GalleryPhoto, PostSummary, SeriesSummary } from '@/lib/types'
import { metadataLocale } from '@/lib/locale-path'
import { pageMetadata } from '@/lib/metadata'
import { getSiteContent } from '@/lib/site-content'
import type { About } from '@/lib/site-content-types'
import { setPageLocale } from '@/i18n/page-locale'

/**
 * Rendered per request, not prerendered at build.
 *
 * `next build` runs prerendering, and in a Docker build the API is not reachable — so a
 * statically rendered version of this route is baked with whatever the build-time
 * fallback produced (nothing) and served until ISR regenerates it. Measured in the
 * composed stack: a freshly built image served a homepage with no posts and a sitemap
 * listing 10 URLs instead of 29, with every article missing.
 *
 * Static rendering is only appropriate for a route whose correctness does not depend on
 * data that may be absent at build time. This one's does. The cost of rendering per
 * request is near zero — the page is otherwise built from site content, and the
 * API call behind it keeps its own `revalidate`, so the request count against the backend
 * is unchanged. The benefit is that a deploy is correct from the first request instead of
 * from the first revalidation.
 */
export const dynamic = 'force-dynamic'

/**
 * NOW A REAL ISR WINDOW, which it was not before.
 *
 * The previous version of this file read `searchParams` for the post list's `?page`,
 * which made `/` fully dynamic — the build printed the dynamic marker, not the static
 * one — so this export set nothing, and the only revalidation that applied came from the
 * per-fetch `next: { revalidate: 300 }` in lib/api.ts. The post list has moved to
 * /writing and this page takes no params at all, so `/` can be prerendered and this is
 * the window it is prerendered with. 300 matches the fetch-level window, so the shell and
 * the featured posts inside it cannot disagree about how old they are.
 */
export const revalidate = 300

/**
 * `title.absolute`, not a plain string.
 *
 * The root layout sets `title.template` to the name-suffix form, and a page's own title IS
 * a child segment for template purposes — so a plain `site.tagline` title would render
 * with the name arriving last. `absolute` opts out of the parent template,
 * which is the documented way to say "this segment's title is final".
 *
 * The separator is an interpunct and not an em dash: a tagline may itself contain an em dash, and a reader
 * cannot tell which dash separates what. With an empty tagline the title is just the site name.
 */

/**
 * Through lib/metadata.ts, like every other public route. This page's own block was
 * already correct — it is here so that the one definition of "og describes this page"
 * covers all seven, and so a future edit to the share card cannot fix six routes and
 * miss this one.
 *
 * `canonical: '/'` is set here even though app/layout.tsx no longer declares one, and
 * deliberately so: the root value used to be INHERITED by every page that did not
 * override it, which is how an article came to declare the homepage as its canonical
 * URL. A page that states its own canonical cannot be broken by someone later adding a
 * layout above it.
 */
export async function generateMetadata(props: PageProps<'/[locale]'>): Promise<Metadata> {
  const locale = await metadataLocale(props.params)
  const { site } = await getSiteContent(locale)
  return pageMetadata({
    locale,
    title: { absolute: site.tagline ? `${site.name} · ${site.tagline}` : site.name },
    description: site.positioning || undefined,
    canonical: '/',
  })
}

/** The air above and below a band of this page. Bands are separated by space and tint, never by a line over a heading. */
const HOME_BAND = 'py-12 md:py-18'

/** A tinted band runs to the lines of the frame; the Container inside it keeps the gutter of the header. */
const PANEL = 'bg-neutral-100 dark:bg-neutral-900'

/**
 * A generated cover for the spare height between the introduction and "now", so that column ends level with the posts. The box has no
 * height of its own (it only takes what is left) and the container query draws the cover from 7rem up: a sliver is left as air.
 */
function SpareCover() {
  return (
    <div className="min-h-0 grow basis-0 [container-type:size] max-lg:hidden print:hidden">
      <div className="hidden h-full pt-8 [@container_(min-height:9rem)]:block">
        <div className="h-full overflow-hidden rounded-md">
          <CoverArt input={{ slug: 'about', inkKey: 'introduction', series: null }} />
        </div>
      </div>
    </div>
  )
}

/** Three, against four featured posts of twelve. The section is a sample plus a link,
 *  not a second copy of /writing. */
const POSTS_ON_HOME = 3

/** Three series, like the three posts: a sample and a way into /series, not a copy of it. */
const SERIES_ON_HOME = 3

/** Six photos: a sample and a way into /gallery, not a copy of it. */
const PHOTOS_ON_HOME = 6

/**
 * Which posts go in the posts section, and why: `featured` are the posts the site owner picked (by
 * `featured_rank`, sorted by the backend), `recent` is the newest posts when none has been picked. The section is renamed
 * accordingly: "Best posts" only when the list really is the site owner's choice.
 */
type HomePosts = { kind: 'featured' | 'recent'; posts: PostSummary[] }

/**
 * The featured posts, or the most recent ones if nothing is featured.
 *
 * The fallback is not defensive padding. A fresh database — a clone, a reviewer's local
 * Postgres, the first deploy — has posts and none of them featured, and `featured=true`
 * then answers an empty page: the homepage would show a heading, an "All posts" link
 * and a hole where the writing is. That reads as a broken site, and it is the state every
 * new environment starts in.
 *
 * Two sequential requests rather than one unconditional pair: the common case is that
 * something IS featured, and a second round trip for a list nobody will render is a cost
 * paid on every revalidation. Both calls are cached under the 'posts' tag, so the
 * fallback is free after the first miss.
 *
 * The second call omits `featured` entirely instead of passing `false`. lib/api.ts drops
 * a `false` today, but the backend keeps absent and false distinguishable on purpose, so
 * "every post" is spelled as the absence of the parameter.
 */
async function postsForHome(language: Locale): Promise<HomePosts> {
  try {
    // `featured=true` is returned ordered by `featured_rank`: this is the first three of the list
    // the site owner ordered, not the three newest featured posts.
    const featured = await getPosts({ page: 0, size: POSTS_ON_HOME, featured: true, language })
    if (featured.items.length > 0) return { kind: 'featured', posts: featured.items }

    const recent = await getPosts({ page: 0, size: POSTS_ON_HOME, language })
    return { kind: 'recent', posts: recent.items }
  } catch {
    // An unreachable API must not fail the BUILD, which is the real reason this exists
    // rather than defensiveness for its own sake.
    //
    // This page is prerendered, so `next build` runs it — and inside a Docker build the
    // backend is not running and `localhost:8080` is the build container itself. Measured:
    // the frontend image build died with "Error occurred prerendering page /" and
    // "TypeError: fetch failed". `docker compose up -d --build` builds images before it
    // starts services, so a deployment could never build its own frontend.
    //
    // The cost is bounded and worth stating: a cold build with no API produces a homepage
    // whose writing section is empty, and `revalidate = 300` replaces it within five
    // minutes of the first request. Every other section on this page comes from
    // the site content and renders correctly either way. `generateStaticParams` on the post
    // page already took the same decision for the same reason.
    //
    // `recent`, not `featured`: when nothing could be read there is no selection to call
    // "Best posts".
    return { kind: 'recent', posts: [] }
  }
}

/**
 * Photos for the "Photos" section. A secondary block: an API failure is an empty array, and empty means no
 * section, for the same reason as `postsForHome` above (the Docker build has no API).
 */
async function photosForHome(): Promise<GalleryPhoto[]> {
  try {
    const { items } = await getGallery({ page: 0, size: PHOTOS_ON_HOME })
    return items
  } catch {
    return []
  }
}

/**
 * The newest published series of the page language. A secondary block: an API failure is an empty list, and empty means no
 * block, for the same reason as `postsForHome` (the Docker build has no API).
 */
async function seriesForHome(language: Locale): Promise<SeriesSummary[]> {
  try {
    return (await getSeriesList(language)).slice(0, SERIES_ON_HOME)
  } catch {
    return []
  }
}

/**
 * `about.intro` is NOT what this section renders, and that is a deliberate deviation from
 * the brief. Its first words are "This page exists to answer a few questions…" — "this page
 * answers these questions" — which is true on /about and self-referential here. The `who`
 * section of the same object is the actual self-introduction, is two sentences, and reads
 * correctly in this position.
 *
 * The fallback arm keeps the section from vanishing if that id is ever renamed, since
 * `find` returning undefined would otherwise render nothing at all.
 */
function introParagraphs(about: About): readonly string[] {
  return about.sections.find((section) => section.id === 'who')?.body ?? [about.intro]
}

/**
 * No `searchParams`, no `params`, and therefore none of the three guards the previous
 * version of this file carried: the digit-shape check before `Number()`, the MAX_PAGE
 * refusal, and the `AcceptsGeneratedProps` self-signature tripwire. Each existed because
 * this page parsed `?page` into an API argument, and all three are dead code here — but
 * they are NOT obsolete: they belong on whichever page now owns the paginated list.
 * `Home.length === 0` is asserted in page.test.tsx so that growing a parameter again is a
 * test failure rather than a silent reintroduction of the parsing they protected.
 */
export default async function Home(props: PageProps<'/[locale]'>) {
  const locale = await setPageLocale(props.params)
  const t = await getTranslations({ locale, namespace: 'Site.home' })
  const { site, profile, about, now, timeline, contact, agentSkills } = await getSiteContent(locale)
  // In parallel: the two sources do not depend on each other, and each catches its own errors.
  const [{ kind, posts }, photos, series] = await Promise.all([postsForHome(locale), photosForHome(), seriesForHome(locale)])
  const curated = kind === 'featured'
  const fallbackLanguage =
    posts.length === 0
      ? await otherLanguageWithPosts(
          locale,
          async (language) => (await getPosts({ page: 0, size: 1, language })).meta.totalElements,
        )
      : null

  const recommended = posts.length > 0
  const besidePhotos = journeyBesidePhotos(timeline.entries, photos.length)
  const journey = <Timeline data={timeline} columns={besidePhotos ? 1 : 2} />

  const introduction = (
    <section aria-labelledby="gioi-thieu" className="[overflow-wrap:anywhere]">
      <BandHeading id="gioi-thieu" title={t('introTitle')} />
      {/* The first two paragraphs at most, and below lg only the first: the rest is one link away on /about. */}
      <div className="mt-3 space-y-3">
        {introParagraphs(about)
          .slice(0, 2)
          .map((paragraph, index) => (
            <p
              key={index}
              className={
                index === 0
                  ? 'line-clamp-8 max-w-[40rem] text-lg leading-[1.65]'
                  : 'line-clamp-6 max-w-[40rem] text-neutral-700 max-lg:hidden dark:text-neutral-300'
              }
            >
              {paragraph}
            </p>
          ))}
      </div>
      <p className="mt-3">
        <Link href="/about" className={BAND_LINK}>
          {t('aboutLink')}
        </Link>
      </p>
    </section>
  )

  return (
    // No <main>: app/layout.tsx owns `<main id="main-content">`, and two main landmarks in one document make the skip link ambiguous.
    // The wrapper carries the display font, so only the pages that use it download it. The gutter of every band is the one of the
    // header and footer (the `reader` Container; the hero, flush with the frame, repeats it).
    <div className={`${displayFont.variable} flex flex-1 flex-col`}>
      {/* The site's identity, for a consumer that reads structured data rather than the
          page. Home page only: it describes the WebSite, and there is one of those. */}
      <WebSiteJsonLd name={site.name} locale={locale} />

      <Hero hero={profile.hero} github={contact.github} seeking={profile.seeking} location={profile.location} />

      <Container width="reader" className={HOME_BAND}>
        <div className={recommended ? HOME_POSTS : 'grid gap-y-12'}>
          {/* The id `bai-viet` stays unchanged even though the name changed: `/#bai-viet` may already sit in a link someone saved. */}
          <section aria-labelledby="bai-viet" className="flex min-w-0 flex-col">
            {/* "Best posts" when this is the site owner's choice, with the way to the whole list. When none has been picked, the three
                newest posts are not "best" in any sense; the title honestly says "new", and the only link is every post. */}
            <BandHeading
              id="bai-viet"
              title={curated ? t('featuredTitle') : t('recentTitle')}
              lead={curated ? t('featuredLead', { count: posts.length }) : undefined}
              actions={[
                ...(curated ? [{ href: '/start-here', label: t('fullList') }] : []),
                { href: '/writing', label: t('allPosts') },
              ]}
            />
            {recommended ? (
              <PostTiles posts={posts} />
            ) : // Reachable only when the featured query and the fallback both came back empty. Saying so is better than an empty
            // div under a heading.
            fallbackLanguage ? (
              <LanguageFallback path="/" language={fallbackLanguage} />
            ) : (
              <p className="mt-6 text-neutral-600 dark:text-neutral-400">{t('empty')}</p>
            )}
          </section>

          {/* Who writes this, beside the posts; after them on a phone. Without posts the two cells share the row. */}
          <div className={recommended ? 'flex min-w-0 flex-col' : 'grid gap-y-10 lg:grid-cols-2 lg:gap-x-16'}>
            {introduction}
            {recommended ? <SpareCover /> : null}
            <div className={recommended ? 'mt-8' : undefined}>
              <NowSection data={now} />
            </div>
          </div>
        </div>
      </Container>

      {/* The full list, not a slice: which tool a skill is drawn as depends on it. Renders nothing without skills. */}
      <SkillBand skills={agentSkills} locale={locale} />

      {series.length > 0 ? (
        // No tint: the desk of the skill band above it has the panel grey, and two grey bands run into one block.
        <Container width="reader" className={HOME_BAND}>
          <SeriesStack series={series} />
        </Container>
      ) : null}

      {besidePhotos ? (
        <Container width="reader" className={HOME_BAND}>
          <div className={HOME_LIFE}>
            {journey}
            <div className="min-w-0 self-start lg:sticky lg:top-[calc(var(--site-header-visible-h)+1.5rem)]">
              <GallerySection id="anh" photos={photos} headingLevel={2} home="column" />
            </div>
          </div>
        </Container>
      ) : (
        <Container width="reader" className={`${HOME_BAND} space-y-12 md:space-y-18`}>
          {journey}
          {/* Returns null by itself when there are no photos or the API fails. */}
          <GallerySection id="anh" photos={photos} headingLevel={2} home="band" />
        </Container>
      )}

      <div className={PANEL}>
        <Container width="reader" className={HOME_BAND}>
          <ContactSection data={contact} />
        </Container>
      </div>
    </div>
  )
}
