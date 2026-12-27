import { describe, expect, it } from 'vitest'
import { assignTools, handleColor, HANDLE_INKS, HANDLES, HEADS, TOOL_H, TOOL_W } from './tool-art'

const SLUGS = Array.from({ length: 30 }, (_, index) => `skill-${index}`)

/** The points of an absolute path of M, L, H, V, A and Z, as the module writes them (an arc is checked by its end points). */
function points(d: string): [number, number][] {
  const result: [number, number][] = []
  let x = 0
  let y = 0
  for (const [, command, rest] of d.matchAll(/([A-Z])([^A-Z]*)/g)) {
    const n = (rest!.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)
    const size = { M: 2, L: 2, C: 6, H: 1, V: 1, A: 7, Z: 0 }[command!]
    if (size === undefined) throw new Error(`unexpected path command ${command}`)
    for (let i = 0; i + size <= n.length && size > 0; i += size) {
      if (command === 'H') x = n[i]!
      else if (command === 'V') y = n[i]!
      else [x, y] = [n[i + size - 2]!, n[i + size - 1]!]
      result.push([x, y])
    }
  }
  return result
}

describe('tool art', () => {
  it('every head and handle stays on the canvas, and the neck reaches into the head', () => {
    for (const d of [...HEADS.flatMap((head) => [head.d, head.marks ?? '']), ...HANDLES]) {
      for (const [x, y] of points(d)) {
        expect(x, d).toBeGreaterThanOrEqual(0)
        expect(x, d).toBeLessThanOrEqual(TOOL_W)
        expect(y, d).toBeGreaterThanOrEqual(0)
        expect(y, d).toBeLessThanOrEqual(TOOL_H)
      }
    }
    for (const head of HEADS) {
      // The neck ends inside the head, or the two come apart. The round heads (the spanners) have their top at 124, between the points.
      const top = head.d.includes('A') ? 124 : Math.min(...points(head.d).map(([, y]) => y))
      expect(head.neck, head.id).toBeGreaterThan(top)
    }
  })

  it('has no kitchen shape among the heads', () => {
    expect(HEADS.map((head) => head.id)).toEqual([
      'plumb-bob',
      'open-spanner',
      'set-square',
      'saw',
      'screwdriver',
      'ring-spanner',
      'hammer',
      'caliper',
    ])
  })

  it('gives every slug a tool, the same one for the same list', () => {
    const tools = assignTools(SLUGS)
    expect([...tools.keys()].sort()).toEqual([...SLUGS].sort())
    expect(assignTools(SLUGS)).toEqual(tools)
  })

  it('five skills in a row never share a head or an ink, also when their hashes collide', () => {
    const tools = assignTools(SLUGS)
    for (let start = 0; start + 5 <= SLUGS.length; start += 1) {
      const row = SLUGS.slice(start, start + 5).map((slug) => tools.get(slug)!)
      expect(new Set(row.map((tool) => tool.head)).size, `heads from ${start}`).toBe(5)
      expect(new Set(row.map((tool) => tool.ink)).size, `inks from ${start}`).toBe(HANDLE_INKS.length)
    }
  })

  it('a skill added at the top leaves the others with their tools', () => {
    const before = assignTools(SLUGS)
    const after = assignTools(['a-new-skill', ...SLUGS])
    for (const slug of SLUGS) expect(after.get(slug)).toEqual(before.get(slug))
  })

  it('colours the handle with a shade of the cover palette', () => {
    expect(handleColor({ head: 0, handle: 0, ink: 0 })).toMatch(/^#[0-9a-f]{6}$/)
  })
})
