import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mediaPath } from '@/lib/media'
import type { GalleryPhoto } from '@/lib/types'
import { tileSizes } from './GalleryGrid'
import { GallerySection } from './GallerySection'
import { HOME_HEAD_SPLIT } from './reader/reader-layout'
import { msg } from '@/test/render-intl'

/**
 * The photos section of the home page and the About page: the same component, the six newest
 * photos, a grid, a "view all photos →" link. No photos means no section — no stray
 * heading, no hole.
 */

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const photo = (n: number): GalleryPhoto => ({
  id: uuid(100 + n),
  image: {
    id: uuid(n),
    fileName: `${uuid(n)}.jpg`,
    width: 1600,
    height: 1200,
    altText: `Photo description number ${n}`,
    dominantColor: null,
  },
  caption: null,
  takenOn: null,
})

const SIX = [1, 2, 3, 4, 5, 6].map(photo)

const classesOf = (el: Element | null) => (el?.getAttribute('class') ?? '').split(/\s+/).filter(Boolean)

describe('GallerySection', () => {
  it('renders nothing when there are no photos', () => {
    const { container } = render(<GallerySection id="anh" photos={[]} headingLevel={2} />)

    expect(container.innerHTML).toBe('')
  })

  it('band: the <section> is a reader-width Container carrying the margins, named by the h2 "Photos", link "See all photos" in the heading row', () => {
    const { container } = render(<GallerySection id="anh" photos={SIX} headingLevel={2} />)

    const section = container.firstElementChild!
    expect(section.tagName).toBe('SECTION')
    expect(section).toHaveAttribute('aria-labelledby', 'anh')
    // The same margins as every other home page section (page.test.tsx pins this for the whole page).
    expect(classesOf(section)).toEqual(
      expect.arrayContaining(['mx-auto', 'w-full', 'max-w-[87.5rem]', 'px-4', 'sm:px-6', 'py-8', 'sm:py-14']),
    )
    expect(classesOf(section)).not.toContain('max-w-5xl')

    const heading = screen.getByRole('heading', { level: 2, name: msg('Site.footer.links.gallery') })
    expect(heading).toHaveAttribute('id', 'anh')
    expect(screen.getByRole('region', { name: msg('Site.footer.links.gallery') })).toBe(section)

    const all = screen.getByRole('link', { name: msg('Site.gallery.seeAll') })
    expect(all).toHaveAttribute('href', '/gallery')
  })

  it('every passed photo is present, each a cell pointing to the original file, with a viewer', () => {
    const { container } = render(<GallerySection id="anh" photos={SIX} headingLevel={2} />)

    const tiles = within(container.querySelector('ul')!).getAllByRole('link')
    expect(tiles.map((a) => a.getAttribute('href'))).toEqual(SIX.map((p) => mediaPath(p.image)))
    expect(container.querySelectorAll('dialog')).toHaveLength(1)
    // The band grid: 6 columns from lg (3 below), images loaded by the band cell width.
    expect(classesOf(container.querySelector('ul'))).toEqual(
      expect.arrayContaining(['grid-cols-3', 'lg:grid-cols-6', 'gap-1', 'sm:gap-2']),
    )
    expect(container.querySelector('img')).toHaveAttribute('sizes', tileSizes(SIX[0]!.image, 'band'))
    // A block below the first screen: every cell is still lazy, none is prioritized.
    for (const img of container.querySelectorAll('img')) {
      expect(img).toHaveAttribute('loading', 'lazy')
      expect(img).not.toHaveAttribute('fetchpriority')
    }
  })

  it('bare: the heading and the grid only, no Container wrapper and no vertical padding', () => {
    const { container } = render(<GallerySection id="anh" photos={SIX} headingLevel={2} bare />)

    const section = container.firstElementChild!
    expect(section.tagName).toBe('SECTION')
    expect(section).toHaveAttribute('aria-labelledby', 'anh')
    // Nothing of the Container: no margins, no max width, no gutter, no py- padding.
    expect(section.getAttribute('class')).toBeNull()
    expect(container.querySelector(`:not(dialog, dialog *)[class*="max-w-"]`)).toBeNull()
    expect(container.querySelector(`:not(dialog, dialog *)[class*="px-"]`)).toBeNull()
    expect(container.querySelector(`:not(dialog, dialog *)[class*="py-"]`)).toBeNull()

    // Still the whole section: the named heading, the "see all" link in the heading row, the 6-column grid and the viewer.
    expect(screen.getByRole('region', { name: msg('Site.footer.links.gallery') })).toBe(section)
    expect(screen.getByRole('heading', { level: 2, name: msg('Site.footer.links.gallery') })).toHaveAttribute('id', 'anh')
    expect(screen.getByRole('link', { name: msg('Site.gallery.seeAll') })).toHaveAttribute('href', '/gallery')
    expect(classesOf(container.querySelector('ul'))).toContain('lg:grid-cols-6')
    expect(container.querySelectorAll('dialog')).toHaveLength(1)
  })

  it('bare with no photos still renders nothing', () => {
    const { container } = render(<GallerySection id="anh" photos={[]} headingLevel={2} bare />)

    expect(container.innerHTML).toBe('')
  })

  it('the arrow of "See all photos →" is not part of the accessible name', () => {
    render(<GallerySection id="anh" photos={SIX} headingLevel={2} />)

    const all = screen.getByRole('link', { name: msg('Site.gallery.seeAll') })
    expect(all.textContent).toContain('→')
    expect(within(all).getByText('→')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('GallerySection home look', () => {
  it('has the heading of the home bands and the photos at their own ratio, without a Container', () => {
    const { container } = render(<GallerySection id="anh" photos={SIX} headingLevel={2} home="column" />)

    const section = container.firstElementChild!
    expect(section).toHaveAttribute('aria-labelledby', 'anh')
    expect(classesOf(section)).toEqual([])
    expect(classesOf(container.querySelector('h2#anh'))).toContain('font-display')
    expect(screen.getByRole('link', { name: msg('Site.gallery.seeAll') }).textContent).not.toContain('→')
    // Two photos to a row of the narrow column.
    expect(classesOf(container.querySelector('ul'))).toEqual(expect.arrayContaining(['flex-wrap', 'lg:[--row-h:6.5rem]']))
  })

  it('as a band puts three or more photos in one row from lg, under the heading', () => {
    const { container } = render(<GallerySection id="anh" photos={SIX} headingLevel={2} home="band" />)

    expect(classesOf(container.querySelector('ul'))).toContain('lg:flex-nowrap')
    expect(classesOf(container.firstElementChild)).toEqual([])
  })

  it.each([1, 2])('as a band with %i photo(s) stands them right of the heading', (count) => {
    const { container } = render(<GallerySection id="anh" photos={SIX.slice(0, count)} headingLevel={2} home="band" />)

    expect(container.firstElementChild!.className).toBe(HOME_HEAD_SPLIT)
    expect(within(container.firstElementChild as HTMLElement).getAllByRole('listitem')).toHaveLength(count)
  })

  it('renders nothing without photos', () => {
    const { container } = render(<GallerySection id="anh" photos={[]} headingLevel={2} home="band" />)
    expect(container.innerHTML).toBe('')
  })
})
