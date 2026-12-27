import { describe, expect, it } from 'vitest'
import { journeyBesidePhotos } from './home-layout'
import type { TimelineEntry } from './site-content-types'

const entry = (overrides: Partial<TimelineEntry> = {}): TimelineEntry => ({
  kind: 'experience',
  title: 'Role',
  org: 'Company',
  period: '2020 - 2024',
  summary: 'x'.repeat(100),
  ...overrides,
})

const entries = (count: number, overrides?: Partial<TimelineEntry>) => Array.from({ length: count }, () => entry(overrides))

describe('journeyBesidePhotos', () => {
  it('is false when either side is empty', () => {
    expect(journeyBesidePhotos([], 6)).toBe(false)
    expect(journeyBesidePhotos(entries(3), 0)).toBe(false)
  })

  it('is true when the two are about as high', () => {
    expect(journeyBesidePhotos(entries(3), 6)).toBe(true)
  })

  it('is false for a short journey beside many photos', () => {
    expect(journeyBesidePhotos(entries(1), 6)).toBe(false)
  })

  it('is false for a long journey beside few photos: the space under them would stay empty', () => {
    expect(journeyBesidePhotos(entries(3), 2)).toBe(false)
    expect(journeyBesidePhotos(entries(3, { highlights: Array.from({ length: 6 }, () => 'y'.repeat(90)) }), 6)).toBe(false)
  })
})
