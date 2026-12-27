import type { CSSProperties } from 'react'
import { handleColor, HANDLES, HEADS, TOOL_H, TOOL_W, type Tool } from '@/lib/tool-art'

/** Room for the 9-unit stroke of the silhouette around the canvas. */
const PAD = 6
const HUNG = `${-PAD} ${-PAD} ${TOOL_W + 2 * PAD} ${TOOL_H + 2 * PAD}`
const LYING = `${-PAD} ${-PAD} ${TOOL_H + 2 * PAD} ${TOOL_W + 2 * PAD}`

/** The metal of a tool on the board, and the darker one on a page or a panel, where the light metal would vanish. */
const METAL = { board: 'fill-metal', sheet: 'fill-metal-sheet' } as const

function Outline({ tool }: { tool: Tool }) {
  const head = HEADS[tool.head]!
  return (
    <>
      <rect x="36" y="100" width="8" height={head.neck - 98} />
      <path fillRule="evenodd" d={head.d} />
    </>
  )
}

/**
 * One tool (lib/tool-art.ts), hanging or lying on its side, with or without the silhouette painted behind it. Decoration in every
 * place it is used: the name of the skill is always text beside it, so the drawing is hidden from assistive technology.
 *
 * The colours are classes and one custom property, never `fill="var()"`. `data-tool` marks the layer that a hanging tool lifts and
 * that disappears while the tool is on the desk; the silhouette stays.
 */
export function ToolArt({
  tool,
  mode,
  surface,
  silhouette = false,
  className = '',
}: {
  tool: Tool
  mode: 'hung' | 'lying'
  surface: 'board' | 'sheet'
  silhouette?: boolean
  className?: string
}) {
  const head = HEADS[tool.head]!
  const handle = HANDLES[tool.handle]!
  const drawing = (
    <>
      {silhouette ? (
        <g className="fill-board-shadow stroke-board-shadow" strokeWidth="9" strokeLinejoin="round">
          <Outline tool={tool} />
          <path d={handle} />
        </g>
      ) : null}
      <g data-tool="" className={METAL[surface]}>
        <Outline tool={tool} />
        {head.marks ? <path d={head.marks} className="fill-none stroke-metal-line" strokeWidth="2.5" /> : null}
        <path d={handle} className="fill-(--handle)" />
        <path d="M30 88H50" className="fill-none stroke-black/30" strokeWidth="4" />
        <circle cx="40" cy="14" r="4.5" className={surface === 'board' ? 'fill-board-shadow' : 'fill-neutral-900/60'} />
      </g>
    </>
  )
  return (
    <svg
      viewBox={mode === 'hung' ? HUNG : LYING}
      preserveAspectRatio={mode === 'hung' ? 'xMidYMin meet' : 'xMidYMid meet'}
      aria-hidden="true"
      focusable="false"
      className={className}
      style={{ '--handle': handleColor(tool) } as CSSProperties}
    >
      {mode === 'hung' ? drawing : <g transform={`matrix(0 -1 1 0 0 ${TOOL_W})`}>{drawing}</g>}
    </svg>
  )
}

/** The rail that the tools hang from, over the whole width of its positioned parent. */
export function BoardRail({ className = 'top-3 h-2' }: { className?: string }) {
  return <div aria-hidden="true" className={`absolute inset-x-0 bg-board-rail ${className}`} />
}

/** A hook with nothing on it: a free place on the board. */
export function BareHook({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 60" aria-hidden="true" focusable="false" className={className}>
      <path d="M14 4V34A9 9 0 0 0 32 34V30" className="fill-none stroke-metal" strokeWidth="6" strokeLinecap="round" />
    </svg>
  )
}
