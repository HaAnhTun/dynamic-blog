import { Link } from '@/i18n/navigation'
import { FOCUS, TOUCH_ROW, TRANSITION, type SectionAction } from './SectionHeading'

/** A lone link of the home page (a heading row, the end of a text): underlined, no arrow, 44px tall on a phone. */
export const BAND_LINK = `${FOCUS} ${TRANSITION} ${TOUCH_ROW} text-[0.9375rem] font-medium text-link-ink underline decoration-1 underline-offset-4 hover:decoration-2`

/**
 * The heading row of a home page band: the title in the display font, the lead beside it, the links at the far end, all on one
 * baseline; it wraps on a phone. There is no rule above it (SectionHeading, which the other pages keep, draws one): the bands are
 * separated by space and tint. `id` is on the `<h2>`, as there, so an anchor scrolls to the heading itself.
 */
export function BandHeading({
  id,
  title,
  lead,
  actions = [],
}: {
  id: string
  title: string
  lead?: string
  actions?: readonly SectionAction[]
}) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
      <h2 id={id} className="font-display text-[1.75rem] leading-[1.3] font-semibold tracking-[-0.02em]">
        {title}
      </h2>
      {lead ? (
        <p className="max-w-[40rem] min-w-0 text-neutral-600 max-sm:basis-full sm:flex-1 sm:basis-40 dark:text-neutral-400">
          {lead}
        </p>
      ) : null}
      {actions.length > 0 ? (
        <p className="flex flex-wrap gap-x-5 sm:ms-auto">
          {actions.map((action) => (
            <Link key={action.href} href={action.href} className={BAND_LINK}>
              {action.label}
            </Link>
          ))}
        </p>
      ) : null}
    </div>
  )
}
