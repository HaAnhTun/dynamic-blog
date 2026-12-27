import { describe, expect, it } from 'vitest'
import { displayFont } from './display-font'

describe('displayFont', () => {
  it('can be imported in a test, so a page that uses it can be rendered there', () => {
    expect(displayFont.variable).toEqual(expect.any(String))
  })
})
