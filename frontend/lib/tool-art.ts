import { ART_INKS, fnv1a32, type InkName } from './cover-art'

/**
 * The tool that stands for a shared skill: a head, a handle and an ink picked from the slug, drawn as flat shapes that hang on the board
 * of the home page and of /skills. The tool is an identifier, not a picture of what the skill does.
 *
 * Pure data, no React: `components/site/ToolArt.tsx` draws it. The canvas is 80 by 200 with the hole of the handle at (40, 14), so every
 * tool hangs from the same point. Workshop shapes only: a scoop, a fork or a plain blade (a wide ruler too, once it lies on its side)
 * turns the board into a kitchen, and a ring with two marks in it is a face. Look at every head hanging and lying, on the board and on the
 * panel, in both themes, before you change one.
 */
export const TOOL_W = 80
export const TOOL_H = 200

export type ToolHead = {
  id: string
  /** Where the metal neck that comes out of the handle ends, inside the head. */
  neck: number
  /** The outline; holes by the even-odd rule. */
  d: string
  /** Lines drawn on the metal. */
  marks?: string
}

export const HEADS: readonly ToolHead[] = [
  {
    id: 'plumb-bob',
    neck: 124,
    d: 'M28 116H52V128H64V152L40 196L16 152V128H28Z',
    marks: 'M16 140H64',
  },
  { id: 'open-spanner', neck: 126, d: 'M28 189.9V158H52V189.9A36 36 0 1 0 28 189.9Z' },
  { id: 'set-square', neck: 162, d: 'M6 196H74V116ZM40 183V171L61 147V183Z' },
  {
    id: 'saw',
    neck: 124,
    d: 'M16 116H58L64 122L57 128L62 130L55 136L60 138L53 144L57 146L50 152L55 154L48 160L53 162L46 168L51 170L44 176L49 178L42 184L46 186L39 192L36 196H16Z',
    marks: 'M23 122V190',
  },
  { id: 'screwdriver', neck: 124, d: 'M34 116H46V168L52 178V196H28V178L34 168Z' },
  {
    id: 'ring-spanner',
    neck: 128,
    d: 'M6 158A34 34 0 1 0 74 158A34 34 0 1 0 6 158ZM40 138L57.3 148V168L40 178L22.7 168V148Z',
  },
  { id: 'hammer', neck: 124, d: 'M34 116H46V150H58L76 158V172L58 182H8V150H34Z', marks: 'M20 150V182' },
  {
    id: 'caliper',
    neck: 124,
    d: 'M26 116H44V130H74L66 144H44V168H66L74 182H44V196H26Z',
    marks: 'M26 126H34M26 138H34M26 150H34M26 162H34M26 174H34M26 186H34',
  },
]

/** Three grips: round top, tapered, waisted. */
export const HANDLES: readonly string[] = [
  'M40 2A12 12 0 0 1 52 14V104H28V14A12 12 0 0 1 40 2Z',
  'M29 2H51L55 104H25Z',
  'M28 2H52V40H48V66H52V104H28V66H32V40H28Z',
]

/** The handle inks: the lighter shade of the cover-art palette in both themes, because the board is dark in both. Indigo is left out: it is lost on the blue. */
export const HANDLE_INKS: readonly InkName[] = ['ochre', 'brick', 'moss', 'plum', 'teal']

export type Tool = { head: number; handle: number; ink: number }

/** How many of the tools assigned just before are looked at: 7 heads and 4 inks, one less than there are, so a free one always exists. */
const HEAD_MEMORY = HEADS.length - 1
const INK_MEMORY = HANDLE_INKS.length - 1

function nextFree(count: number, start: number, used: readonly number[]): number {
  let index = start
  while (used.includes(index)) index = (index + 1) % count
  return index
}

/**
 * The tool of every skill. The list is walked from its LAST item to its first, so a skill added at the top (the usual place of a
 * new one) leaves every other skill with the tool it had. Neighbours never share a head or an ink. Pass the same full list on every
 * page: a shorter list would give a skill another tool.
 */
export function assignTools(slugs: readonly string[]): ReadonlyMap<string, Tool> {
  const heads: number[] = []
  const inks: number[] = []
  const tools = new Map<string, Tool>()
  for (const slug of [...slugs].reverse()) {
    const head = nextFree(HEADS.length, fnv1a32(`dau:${slug}`) % HEADS.length, heads.slice(-HEAD_MEMORY))
    const ink = nextFree(HANDLE_INKS.length, fnv1a32(`mau:${slug}`) % HANDLE_INKS.length, inks.slice(-INK_MEMORY))
    heads.push(head)
    inks.push(ink)
    tools.set(slug, { head, handle: fnv1a32(`can:${slug}`) % HANDLES.length, ink })
  }
  return tools
}

export function handleColor(tool: Tool): string {
  return ART_INKS[HANDLE_INKS[tool.ink]!].dark.ink
}
