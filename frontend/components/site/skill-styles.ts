import { FOCUS_RING, TRANSITION } from './SectionHeading'

/** Class strings shared by the board of the home page and the skills pages. Whole literals, so Tailwind's scan finds them. */

/** A heading in the display font. `anywhere`: a name is owner text and may be one unbroken word of 120 characters. */
export const DISPLAY = 'font-display leading-[1.3] font-semibold tracking-[-0.02em] [overflow-wrap:anywhere]'

export const INK = 'text-neutral-900 dark:text-neutral-100'
export const BODY_TEXT = 'text-neutral-700 dark:text-neutral-300'
export const MUTED = 'text-neutral-600 dark:text-neutral-400'
export const PANEL = 'bg-neutral-100 dark:bg-neutral-900'

/** An underlined link in the blue that reads on a panel as well as on the page. */
export const TEXT_LINK = `rounded-sm text-link-ink underline decoration-1 underline-offset-4 hover:decoration-2 ${FOCUS_RING}`

export const SOLID_BUTTON = `inline-flex min-h-11 items-center justify-center rounded-md bg-neutral-900 px-4.5 text-[0.9375rem] font-semibold text-white hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300 ${FOCUS_RING} ${TRANSITION}`

export const OUTLINED_BUTTON = `inline-flex min-h-11 items-center justify-center rounded-md border border-neutral-500 px-4.5 text-[0.9375rem] font-semibold text-neutral-900 hover:bg-neutral-100 dark:text-neutral-100 dark:hover:bg-neutral-800 ${FOCUS_RING} ${TRANSITION}`
