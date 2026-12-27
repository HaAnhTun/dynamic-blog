import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { PostSummary } from '@/lib/types'
import { msg } from '@/test/render-intl'
import { PostTiles } from './PostTiles'

const post = (n: number, overrides: Partial<PostSummary> = {}): PostSummary => ({
  id: `p${n}`,
  title: `Post ${n}`,
  slug: `post-${n}`,
  excerpt: `Excerpt ${n}.`,
  status: 'PUBLISHED',
  category: null,
  tags: [],
  publishedAt: '2026-10-03T18:23:29Z',
  featured: false,
  readingMinutes: 7,
  ...overrides,
})

const items = () => screen.getAllByRole('listitem')

describe('PostTiles', () => {
  it('three posts: the first across both columns, the other two side by side', () => {
    const { container } = render(<PostTiles posts={[post(1), post(2), post(3)]} />)

    expect(container.querySelector('ul')!.classList).toContain('sm:grid-cols-2')
    expect(items().map((item) => item.classList.contains('sm:col-span-2'))).toEqual([true, false, false])
  })

  it('two posts share the row, one takes the whole width', () => {
    const { container, rerender } = render(<PostTiles posts={[post(1), post(2)]} />)
    expect(container.querySelector('ul')!.classList).toContain('sm:grid-cols-2')
    expect(items().some((item) => item.classList.contains('sm:col-span-2'))).toBe(false)

    rerender(<PostTiles posts={[post(1)]} />)
    expect(container.querySelector('ul')!.classList).not.toContain('sm:grid-cols-2')
  })

  it('is one link per post that covers the tile, with the focus ring around the tile', () => {
    render(<PostTiles posts={[post(1)]} />)

    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(1)
    expect(links[0]).toHaveAttribute('href', '/posts/post-1')
    expect(links[0]!.closest('h3')).not.toBeNull()
    for (const cls of ['after:absolute', 'after:inset-0', 'focus-visible:after:outline-2', 'focus-visible:after:outline-brand']) {
      expect(links[0]!.classList).toContain(cls)
    }
    expect(links[0]!.closest('article')!.classList).toContain('relative')
  })

  it('shows the series with the part, the category and the reading time, each only when there is one', () => {
    const series = { id: 's', slug: 'queues', title: 'Queues', position: 5, partNumber: 2, partCount: 4 }
    const category = { id: 'c', name: 'Operations', slug: 'operations', description: null }
    const { rerender } = render(<PostTiles posts={[post(1, { series, category })]} />)

    const tile = within(screen.getByRole('article'))
    const seriesLink = tile.getByRole('link', { name: 'Queues' })
    expect(seriesLink).toHaveAttribute('href', '/series/queues')
    // Above the link that covers the tile, or it could not be pressed.
    expect(seriesLink.classList).toContain('z-10')
    expect(tile.getByText(msg('Site.listing.partLabel', { number: 2, total: 4 }))).toBeInTheDocument()
    expect(tile.getByRole('link', { name: 'Operations' })).toHaveAttribute('href', '/categories/operations')
    expect(tile.getByText(msg('Site.article.readingTime', { minutes: 7 }))).toBeInTheDocument()

    rerender(<PostTiles posts={[post(1, { excerpt: null })]} />)
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(screen.queryByText('Excerpt 1.')).not.toBeInTheDocument()
  })
})
