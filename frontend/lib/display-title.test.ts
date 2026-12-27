import { describe, expect, it } from 'vitest'
import { titleStep } from './display-title'

describe('titleStep', () => {
  it.each([
    [0, 'short'],
    [60, 'short'],
    [61, 'medium'],
    [110, 'medium'],
    [111, 'long'],
    [160, 'long'],
  ] as const)('%i characters: %s', (length, step) => {
    expect(titleStep('x'.repeat(length))).toBe(step)
  })

  it('counts characters, not UTF-16 units, and ignores the space around', () => {
    expect(titleStep(` ${'\u{1F527}'.repeat(60)} `)).toBe('short')
  })

  it('counts a letter with separate combining marks once', () => {
    // e, circumflex, tilde: one Vietnamese letter typed as three code points.
    const decomposed = 'e\u0302\u0303'.repeat(60)
    expect(decomposed).toHaveLength(180)
    expect(titleStep(decomposed)).toBe('short')
  })
})
