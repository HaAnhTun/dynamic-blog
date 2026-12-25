import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import githubDark from '@shikijs/themes/github-dark'
import githubLight from '@shikijs/themes/github-light'
import tailwind from 'tailwindcss/colors'
import { describe, expect, it } from 'vitest'
import { CODE_LANGUAGES } from './blocks/code-languages'
import { CODE_COLOR_REPLACEMENTS } from './code-colors'
import { LANGUAGE_LOADERS, renderMarkdown } from './markdown'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement, Fragment } from 'react'
import { IntlWrapper } from '@/test/intl'

/**
 * Every colour a code block can draw text in, against every background it can draw behind it: the background of the theme and the
 * tints of the highlighted and the added or removed lines (components/site/CodeBlock.tsx). WCAG 2.x asks for 4.5:1.
 */
const MINIMUM = 4.5

/** Scopes of the two themes that no loaded grammar produces; the theme gives them a background that Shiki never draws. */
const UNUSED_SCOPES = ['carriage-return', 'markup.ignored', 'markup.untracked']

type Rgb = [number, number, number]

function hex(value: string): Rgb {
  const digits = value.slice(1)
  const full = digits.length === 3 ? [...digits].map((digit) => digit + digit).join('') : digits
  return [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16)) as Rgb
}

/** A colour of the stylesheets: a hex value, or the `oklch()` of the Tailwind palette and of the brand token. */
function parseColor(value: string): Rgb {
  if (value.startsWith('#')) return hex(value)
  const [lightness, chroma, hue] = /oklch\(([\d.]+%?) ([\d.]+) ([\d.]+)\)/.exec(value)!.slice(1)
  const l = lightness!.endsWith('%') ? parseFloat(lightness!) / 100 : Number(lightness)
  const a = Number(chroma) * Math.cos((Number(hue) * Math.PI) / 180)
  const b = Number(chroma) * Math.sin((Number(hue) * Math.PI) / 180)
  const long = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const medium = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const short = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
  ].map((linear) => {
    const channel = Math.min(1, Math.max(0, linear))
    return 255 * (channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055)
  }) as Rgb
}

function luminance(color: Rgb): number {
  const [r, g, b] = color.map((value) => {
    const channel = value / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  }) as Rgb
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(one: Rgb, other: Rgb): number {
  const [high, low] = [luminance(one), luminance(other)].sort((x, y) => y - x) as [number, number]
  return (high + 0.05) / (low + 0.05)
}

const source = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')

function brandColor(dark: boolean): Rgb {
  const values = [...source('app/globals.css').matchAll(/^\s*--color-brand: ([^;]+);/gm)].map((match) => match[1]!)
  expect(values).toHaveLength(2)
  return parseColor(values[dark ? 1 : 0]!)
}

/** The tints CodeBlock puts behind a marked line, composed over the background of the theme. */
function lineTints(dark: boolean, background: Rgb): Rgb[] {
  const tints = source('components/site/CodeBlock.tsx')
    .split(/[\s'"`]+/)
    .filter((name) => name.startsWith('dark:') === dark)
    .flatMap((name) => {
      const match = /\]:bg-(brand|green|red)(?:-(\d+))?\/(\d+)!?$/.exec(name)
      if (!match) return []
      const [, family, shade, percent] = match
      const palette = tailwind as unknown as Record<string, Record<string, string>>
      const tint = family === 'brand' ? brandColor(dark) : parseColor(palette[family!]![shade!]!)
      const alpha = Number(percent) / 100
      return [tint.map((value, i) => value * alpha + background[i]! * (1 - alpha)) as Rgb]
    })
  expect(tints).toHaveLength(3)
  return tints
}

const THEMES = [
  { name: 'github-light', theme: githubLight, dark: false },
  { name: 'github-dark', theme: githubDark, dark: true },
] as const

describe('code block colours', () => {
  it.each(THEMES)('$name: every token colour reaches 4.5:1 on every code background', ({ name, theme, dark }) => {
    const background = hex(theme.colors!['editor.background']!)
    const replacements: Record<string, string> = CODE_COLOR_REPLACEMENTS[name]
    const used = (theme.tokenColors ?? []).filter(
      (rule) => ![rule.scope ?? []].flat().some((scope) => UNUSED_SCOPES.includes(scope)),
    )
    const colours = new Set(
      [theme.colors!['editor.foreground'], ...used.map((rule) => rule.settings.foreground)]
        .filter((colour) => colour !== undefined)
        .map((colour) => replacements[colour.toLowerCase()] ?? colour),
    )

    const failures = [...colours].flatMap((colour) =>
      [background, ...lineTints(dark, background)]
        .map((behind) => contrast(hex(colour), behind))
        .filter((ratio) => ratio < MINIMUM)
        .map((ratio) => `${colour} ${ratio.toFixed(2)}`),
    )

    expect(colours.size).toBeGreaterThan(5)
    expect(failures).toEqual([])
  })

  it('leaves out only scopes that no loaded grammar produces', async () => {
    const grammars = JSON.stringify(await Promise.all(CODE_LANGUAGES.map((language) => LANGUAGE_LOADERS[language]())))

    for (const scope of UNUSED_SCOPES) expect(grammars, scope).not.toContain(scope)
  })

  it('draws a fence with the replaced colours in both themes', async () => {
    const { content } = await renderMarkdown('```python\n# note\ndef f(x: int):\n    return "a" + str(x)\n```')
    const html = renderToStaticMarkup(createElement(IntlWrapper, null, createElement(Fragment, null, content))).toLowerCase()

    for (const [theme, property] of [
      ['github-light', 'color'],
      ['github-dark', '--shiki-dark'],
    ] as const) {
      const drawn = [...html.matchAll(new RegExp(`[";]${property}:(#[0-9a-f]+)`, 'g'))].map((match) => match[1])
      // The comment and the keyword of this fence are two of the replaced colours in either theme.
      expect(drawn).toContain(CODE_COLOR_REPLACEMENTS[theme]['#6a737d'])
      for (const old of Object.keys(CODE_COLOR_REPLACEMENTS[theme])) expect(drawn).not.toContain(old)
    }
  })
})
