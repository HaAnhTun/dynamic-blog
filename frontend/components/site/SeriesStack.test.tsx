import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { SeriesSummary } from '@/lib/types'
import { msg } from '@/test/render-intl'
import { HOME_HEAD_SPLIT } from './reader/reader-layout'
import { SeriesStack } from './SeriesStack'

const series = (n: number, postCount = 3): SeriesSummary => ({
  id: `s${n}`,
  title: `Series ${n}`,
  slug: `series-${n}`,
  description: `Description ${n}.`,
  postCount,
  readingMinutes: 12,
  latestPublishedAt: '2026-10-05T10:00:00Z',
  parts: [],
})

const items = () => screen.getAllByRole('listitem')

describe('SeriesStack', () => {
  it('renders nothing without series', () => {
    const { container } = render(<SeriesStack series={[]} />)
    expect(container.innerHTML).toBe('')
  })

  it.each([
    [1, 0],
    [2, 1],
    [5, 4],
    [12, 4],
  ])('a series of %i part(s) has %i sheet(s) behind its cover', (parts, sheets) => {
    const { container } = render(<SeriesStack series={[series(1, parts)]} />)

    expect(container.querySelectorAll('[data-sheet]')).toHaveLength(sheets)
    expect(container.querySelectorAll('svg.cover-art')).toHaveLength(1)
    // The stack is decoration; the number is in the text.
    expect(container.querySelector('[data-sheet]')?.closest('[aria-hidden="true"]') ?? null).toEqual(
      sheets > 0 ? expect.anything() : null,
    )
    expect(screen.getByText(msg('Site.listing.seriesMeta.parts', { count: parts }))).toBeInTheDocument()
  })

  it('one series stands right of the heading', () => {
    const { container } = render(<SeriesStack series={[series(1)]} />)
    expect(container.querySelector('section')!.className).toBe(HOME_HEAD_SPLIT)
  })

  it('two series take half the row each, three a third; on a tablet the odd last one spans both columns', () => {
    const { container, rerender } = render(<SeriesStack series={[series(1), series(2)]} />)
    expect(container.querySelector('ul')!.className).toContain('md:grid-cols-2')
    expect(container.querySelector('ul')!.className).not.toContain('lg:grid-cols-3')
    expect(items().some((item) => item.className.includes('col-span-2'))).toBe(false)

    rerender(<SeriesStack series={[series(1), series(2), series(3)]} />)
    expect(container.querySelector('ul')!.className).toContain('lg:grid-cols-3')
    expect(items().map((item) => item.className.includes('md:max-lg:col-span-2'))).toEqual([false, false, true])
  })

  it('links each title to its series and the heading row to all of them, with no middle dot', () => {
    const { container } = render(<SeriesStack series={[series(1), series(2)]} />)

    expect(screen.getByRole('link', { name: 'Series 2' })).toHaveAttribute('href', '/series/series-2')
    expect(screen.getByRole('link', { name: msg('Site.home.allSeries') })).toHaveAttribute('href', '/series')
    expect(container.textContent).not.toMatch(/[·→]/)
  })
})
