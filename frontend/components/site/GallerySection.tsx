import { useTranslations } from 'next-intl'
import type { GalleryPhoto } from '@/lib/types'
import { Container } from './Container'
import { GalleryGrid } from './GalleryGrid'
import { GalleryLightbox } from './GalleryLightbox'
import { BAND, HOME_HEAD_SPLIT } from './reader/reader-layout'
import { BandHeading } from './BandHeading'
import { SectionHeading } from './SectionHeading'

/**
 * The "Photos" section: the first few gallery photos, a grid, a way to /gallery. The same
 * component on the home page and the About page — the site owner calls it "the personal profile part", and both pages
 * read that way.
 *
 * With no photos it returns null: no stray heading, no hole. The calling page catches API errors itself and passes
 * an empty array, so an error and empty are the same result here.
 *
 * Inside the site frame it is a full frame band: a `Container` of the `reader` width like every other band of those pages, the
 * SectionHeading title with the "view all photos →" link in the heading row, and a grid of 6 columns from lg (3 below). With
 * fewer than 6 photos the row ends early and the cells keep their size.
 *
 * `bare` drops the Container and the vertical padding: the section is only the heading and the grid, so a page can place it in
 * a grid cell or inside a band it already owns.
 *
 * `headingLevel` only accepts 2: both places that use it put the section right under the h1. A literal type so a
 * new use at another level must change the component on purpose, instead of receiving a wrong-level h2.
 */
export function GallerySection({
  id,
  photos,
  bare = false,
  home,
}: {
  /** The id of the heading, also the name of the section (`aria-labelledby`) and the `#anh` anchor. */
  id: string
  photos: GalleryPhoto[]
  headingLevel: 2
  /** No Container wrapper and no vertical padding, so the page places the section itself. */
  bare?: boolean
  /**
   * The home page look: the heading of its bands, and the photos at their own ratio. `column` in the narrow cell beside the journey,
   * `band` when the section has a row of the page; there one or two photos stand right of the heading instead of at the left of an
   * empty row. The caller owns the Container, as with `bare`.
   */
  home?: 'column' | 'band'
}) {
  const t = useTranslations('Site.gallery')
  if (photos.length === 0) return null
  const title = t('title')
  const all = { href: '/gallery', label: t('seeAll') }

  if (home) {
    const grid = (
      <GalleryLightbox photos={photos}>
        <GalleryGrid
          photos={photos}
          layout="justified"
          space={home === 'column' ? 'column' : photos.length === 1 ? 'page' : 'row'}
        />
      </GalleryLightbox>
    )
    return (
      <section aria-labelledby={id} className={home === 'band' && photos.length <= 2 ? HOME_HEAD_SPLIT : undefined}>
        <BandHeading id={id} title={title} actions={[all]} />
        {home === 'band' && photos.length <= 2 ? <div>{grid}</div> : <div className="mt-6">{grid}</div>}
      </section>
    )
  }

  const content = (
    <>
      <SectionHeading id={id} title={title} action={all} />
      <div className="mt-6">
        <GalleryLightbox photos={photos}>
          <GalleryGrid photos={photos} columns={6} width="band" />
        </GalleryLightbox>
      </div>
    </>
  )

  if (bare) {
    return <section aria-labelledby={id}>{content}</section>
  }

  return (
    <Container as="section" width="reader" labelledBy={id} className={BAND}>
      {content}
    </Container>
  )
}
