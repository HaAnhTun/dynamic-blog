import { describe, expect, it } from 'vitest'
import { button, FILE_INPUT, FILTER_SELECT, ICON_BUTTON, INPUT, INPUT_MONO, SELECT } from './ui'

const classes = (value: string) => value.split(' ')

describe('admin control sizes', () => {
  it('a finger gets 44px at any width: a tablet shows the desktop layout, whose controls are 32 and 36px', () => {
    expect(classes(button('primary'))).toContain('pointer-coarse:h-11')
    expect(classes(button('ghost', 'sm'))).toContain('pointer-coarse:h-11')
    expect(classes(ICON_BUTTON)).toContain('pointer-coarse:size-11')
    expect(classes(FILE_INPUT)).toContain('pointer-coarse:file:h-11')
    for (const field of [INPUT, INPUT_MONO, SELECT]) {
      expect(classes(field)).toEqual(expect.arrayContaining(['pointer-coarse:min-h-11', 'pointer-coarse:text-base']))
    }
  })

  it('the selects of a filter grow from a small base until xl, so that the button stays on their line', () => {
    expect(classes(FILTER_SELECT)).toEqual(expect.arrayContaining(['grow', 'sm:basis-30', 'xl:grow-0']))
    expect(classes(FILTER_SELECT)).not.toContain('sm:grow-0')
  })
})
