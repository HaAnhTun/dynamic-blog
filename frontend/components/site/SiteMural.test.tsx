import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ART_INKS, INK_NAMES } from '@/lib/cover-art'
import { SiteMural } from './SiteMural'

const draw = () => render(<SiteMural />).container.querySelector('svg')!

describe('SiteMural', () => {
  it('is decoration: hidden from assistive technology, no text and no focus stop', () => {
    const svg = draw()

    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg).toHaveAttribute('focusable', 'false')
    expect(svg.textContent).toBe('')
    expect(svg.querySelector('title, desc, a, [tabindex]')).toBeNull()
  })

  it('uses all six inks with the light and the dark shades of lib/cover-art.ts', () => {
    const styles = Array.from(draw().querySelectorAll<SVGGElement>('g.cover-art')).map(
      (group) => group.getAttribute('style') ?? '',
    )

    for (const name of INK_NAMES) {
      const { light, dark } = ART_INKS[name]
      const style = styles.find((value) => value.includes(light.ink))
      expect(style, name).toBeDefined()
      for (const shade of [light.tint, light.deep, dark.ink, dark.tint, dark.deep]) expect(style, name).toContain(shade)
    }
  })

  it('writes no color of its own and no fill or stroke attribute with a variable', () => {
    const source = readFileSync(join(process.cwd(), 'components/site/SiteMural.tsx'), 'utf8')
    expect(source).not.toMatch(/#[0-9a-f]{3,8}\b/i)
    for (const shape of draw().querySelectorAll('path, rect, circle')) {
      expect(shape.hasAttribute('fill')).toBe(false)
      expect(shape.hasAttribute('stroke')).toBe(false)
      expect(shape.getAttribute('class')).toMatch(/(?:fill|stroke)-/)
    }
  })

  it('has exactly one large disc in the brand blue, and no id that could repeat on a page', () => {
    const svg = draw()

    expect(svg.querySelectorAll('.fill-brand')).toHaveLength(1)
    expect(svg.querySelector('circle.fill-brand')).toHaveAttribute('r', '175')
    expect(svg.querySelector('[id]')).toBeNull()
  })

  it('draws only finite coordinates and thin lines that do not scale', () => {
    const svg = draw()

    expect(svg.innerHTML).not.toMatch(/NaN|Infinity|undefined/)
    for (const line of svg.querySelectorAll('[class*="stroke-"]')) {
      expect(line).toHaveAttribute('vector-effect', 'non-scaling-stroke')
    }
  })
})
