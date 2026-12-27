import { describe, expect, it } from 'vitest'
import { titleStep } from './display-title'

describe('titleStep', () => {
  it.each([
    [1, 'short'],
    [60, 'short'],
    [61, 'medium'],
    [110, 'medium'],
    [111, 'long'],
  ] as const)('%i characters: %s', (length, step) => {
    expect(titleStep('x'.repeat(length))).toBe(step)
  })

  it('counts characters, not UTF-16 units, and ignores the space around', () => {
    expect(titleStep(` ${'\u{1F527}'.repeat(60)} `)).toBe('short')
  })
})
