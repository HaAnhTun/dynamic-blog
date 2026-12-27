import type { CSSProperties, ReactNode } from 'react'
import { ART_INKS, HATCH_OPACITY, type InkName } from '@/lib/cover-art'

/**
 * The large drawing beside the headline of the home page: the shapes of the generated covers (quarter discs, a queue, orbits, a
 * wedge, steps, hatching) grown into one poster, all six inks around one disc in the brand blue. The covers avoid that blue because
 * a small blue picture reads as a link; here it is one very large disc that nobody takes for a control.
 *
 * A fixed drawing, not generated from content, and pure decoration: `aria-hidden`, no text, no id, nothing sent to the browser but
 * the markup. The colors are never written here. An `Ink` group sets the variables that CoverArt sets on its <svg>, so the
 * `.cover-art` rules of app/globals.css pick the light or the dark shades; the disc is the brand token.
 *
 * The canvas is 11 by 9 cells of 70 units. The caller's box decides the size, and `slice` anchored at the bottom right keeps the
 * steps and the frame line together when the box has another ratio.
 */
const CELL = 70
const COLS = 11
const ROWS = 9

/** Cells to units, rounded to keep the markup short. */
const u = (cells: number) => Number((cells * CELL).toFixed(1))

/** Path data written in cells. */
const cells = (d: string) => d.replace(/-?\d*\.?\d+/g, (value) => String(u(Number(value))))

/** A quarter disc: its corner at x, y, opening towards sx, sy. */
const quarter = (x: number, y: number, r: number, sx: 1 | -1, sy: 1 | -1) =>
  `M${u(x)} ${u(y)}h${u(sx * r)}A${u(r)} ${u(r)} 0 0 ${sx * sy > 0 ? 1 : 0} ${u(x)} ${u(y + sy * r)}Z`

/** Diagonal hatching inside a box. */
function hatch(x: number, y: number, w: number, h: number): string {
  const step = Math.SQRT2 / 6
  let d = ''
  for (let k = x + y + step / 2; k < x + w + y + h; k += step) {
    const from = Math.max(x, k - y - h)
    const to = Math.min(x + w, k - y)
    if (to - from > 0.01) d += `M${u(from)} ${u(k - from)}L${u(to)} ${u(k - to)}`
  }
  return d
}

/** The ground at the bottom: three full-width lines in the lowest half cell. */
const GROUND = [0, 1, 2].map((line) => `M0 ${u(8.5 + 1 / 14 + line / 7)}h${u(COLS)}`).join('')
const HATCHING = hatch(0, 2, 1, 1) + hatch(5, 6, 2, 3)

const CROSSES = Array.from({ length: ROWS - 1 }, (_, row) =>
  Array.from({ length: COLS - 1 }, (_, column) => `M${u(column + 1) - 4} ${u(row + 1)}h8m-4-4v8`).join(''),
).join('')

const STROKE = 'stroke-neutral-800 dark:stroke-neutral-200'
const MARK = 'fill-neutral-800 dark:fill-neutral-200'
const THIN = { vectorEffect: 'non-scaling-stroke' } as const

/** The shapes of one ink: `fill-(--ink)`, `fill-(--tint)` and `fill-(--deep)` inside it follow the theme. */
function Ink({ name, children }: { name: InkName; children: ReactNode }) {
  const { light, dark } = ART_INKS[name]
  const shades = {
    '--ink-l': light.ink,
    '--ink-d': dark.ink,
    '--tint-l': light.tint,
    '--tint-d': dark.tint,
    '--deep-l': light.deep,
    '--deep-d': dark.deep,
  } as CSSProperties
  return (
    <g className="cover-art" style={shades}>
      {children}
    </g>
  )
}

export function SiteMural({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${u(COLS)} ${u(ROWS)}`}
      preserveAspectRatio="xMaxYMax slice"
      aria-hidden="true"
      focusable="false"
      fill="none"
      strokeWidth={1}
      className={`block h-full w-full ${className}`.trim()}
    >
      <path d={CROSSES} className="stroke-neutral-300 dark:stroke-neutral-700" {...THIN} />
      <path d={GROUND} className={STROKE} strokeOpacity={HATCH_OPACITY} {...THIN} />
      <Ink name="plum">
        <path d={quarter(1, 0, 2, 1, 1)} className="fill-(--ink)" />
        <path d={quarter(1, 2, 1, 1, 1)} className="fill-(--tint)" />
      </Ink>
      <circle cx={u(5)} cy={u(4.5)} r={u(3)} className={STROKE} {...THIN} />
      <circle cx={u(5.5)} cy={u(4)} r={u(3.5)} className={STROKE} {...THIN} />
      <path d={cells('M0 4.5L9 4.5')} className={STROKE} {...THIN} />
      {/* The queue: a station, three messages on their way into the disc. */}
      <Ink name="teal">
        <rect x={u(0.05)} y={u(4.05)} width={u(0.9)} height={u(0.9)} className="fill-(--tint)" />
        {[1.3, 1.7, 2.1].map((x) => (
          <rect key={x} x={u(x)} y={u(4.36)} width={u(0.28)} height={u(0.28)} className="fill-(--ink)" />
        ))}
      </Ink>
      <rect x={u(0.415)} y={u(4.415)} width={u(0.17)} height={u(0.17)} className={MARK} />
      <circle cx={u(5)} cy={u(4.5)} r={u(2.5)} className="fill-brand" />
      <Ink name="ochre">
        <path d={cells('M1 9L5 9L5 5Z')} className="fill-(--ink)" />
      </Ink>
      {/* Where the wedge lies over the disc, as if printed twice: darker on paper, lighter on the dark ground. The wedge meets the
          edge of the disc at 3.5, 6.5, so the shape is exact and needs no clipPath, whose id would have to be unique on the page. */}
      <path
        d={`M${u(5)} ${u(5)}L${u(3.5)} ${u(6.5)}A${u(2.5)} ${u(2.5)} 0 0 0 ${u(5)} ${u(7)}Z`}
        className="fill-board-rail dark:fill-[color-mix(in_oklab,var(--color-brand)_30%,white)]"
      />
      <path d={HATCHING} className={STROKE} strokeOpacity={HATCH_OPACITY} {...THIN} />
      <Ink name="indigo">
        <path d={cells('M7 9L7 8L8 8L8 7L9 7L9 6L10 6L10 5L11 5L11 9Z')} className="fill-(--ink)" />
        <rect x={u(9)} y={u(7)} width={u(1)} height={u(1)} className="fill-(--tint)" />
        <path d={quarter(11, 9, 1, -1, -1)} className="fill-(--deep)" />
      </Ink>
      <Ink name="ochre">
        <circle cx={u(7.98)} cy={u(1.52)} r={u(0.5)} className="fill-(--deep)" />
      </Ink>
      <Ink name="brick">
        <path d={quarter(9, 2, 1, 1, -1) + quarter(11, 3, 1, -1, -1)} className="fill-(--ink)" />
        <path d={quarter(11, 1, 1, -1, -1)} className="fill-(--tint)" />
        <rect x={u(10)} y={u(1)} width={u(1)} height={u(1)} className="fill-(--tint)" />
        <path d={quarter(9, 2, 1, 1, 1)} className="fill-(--deep)" />
      </Ink>
      <Ink name="moss">
        <path d={cells('M9 4L9.5 4.5L9 5L8.5 4.5Z')} className="fill-(--ink)" />
      </Ink>
      <rect x={u(4.9)} y={u(4.4)} width={u(0.2)} height={u(0.2)} className={MARK} />
    </svg>
  )
}
