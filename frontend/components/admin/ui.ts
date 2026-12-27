import type { Translator } from '@/i18n/translator'

/*
 * The admin visual system: one set of Tailwind classes
 * shared by every admin screen, so buttons, inputs, labels and error boxes look the same everywhere.
 *
 * String constants rather than components: usable in both Server and Client Components, and following the
 * repo's existing habit (FOCUS, TRANSITION in components/site/SectionHeading.tsx). Each class is written
 * out in full so Tailwind can scan it; a class assembled from string fragments would not get CSS generated.
 *
 * The palette is neutral, the greys of the public site. Main text neutral-900, secondary neutral-600 (it also reads on a hovered or
 * selected row), faintest neutral-500: 4.73:1 on white, 4.54:1 on neutral-50, so only there. neutral-400 is not used for text (2.59:1).
 * The brand blue means "you are here" or "selected", never decoration.
 * The admin has a single, light theme: the frame carries `data-admin`, and globals.css excludes that area from every rule
 * of the dark theme, `dark:` variants included.
 *
 * Three levels of action: primary is the main job of the screen, at most one button per area;
 * secondary for side jobs; danger for delete/unpublish operations, solid red only at the final confirmation step.
 *
 * A border goes around something that is opened, moved or filled in as a unit. A sentence with a button is a section, not a card.
 *
 * Heights: 44px on a phone, 36px (32px for a small control) from sm, and 44px again at any width under a finger (`pointer-coarse:`: a
 * tablet has room for the desktop layout, not for its targets). They live in the classes below only: with two heights on one
 * element Tailwind's output order decides, not the order written, so a caller never adds another `h-*`.
 */

/**
 * The site's focus ring (components/site/SectionHeading.tsx) for admin buttons and links.
 *
 * The `outline-brand` color is set permanently, not behind `focus-visible:`: in Tailwind 4, `transition-colors`
 * also transitions `outline-color`, so a color applied only on focus would drift from the text color to blue over 150ms
 * and the focus ring would first appear in the wrong color. When not focused the outline-style is none, so the color does not show;
 * focus only turns on the width and style of the outline, two things with no transition, so the ring appears at once in the right color.
 * Every class with a focus ring below follows the same approach.
 */
export const FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 outline-brand'

const BUTTON_BASE =
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium transition-colors duration-150 motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 outline-brand'

const BUTTON_SIZE = {
  md: 'h-11 px-3.5 text-sm sm:h-9 pointer-coarse:h-11',
  sm: 'h-10 px-3 text-[13px] sm:h-8 pointer-coarse:h-11',
} as const

const BUTTON_VARIANT = {
  primary: 'bg-neutral-900 text-white hover:bg-neutral-700',
  secondary: 'border border-neutral-300 bg-white text-neutral-900 hover:border-neutral-400 hover:bg-neutral-50',
  ghost: 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900',
  danger: 'border border-red-200 bg-white text-red-700 hover:border-red-300 hover:bg-red-50',
  dangerSolid: 'bg-red-700 text-white hover:bg-red-800',
} as const

export type ButtonVariant = keyof typeof BUTTON_VARIANT
export type ButtonSize = keyof typeof BUTTON_SIZE

/** Classes of a button (or a link that looks like a button). `extra` is appended at the end, e.g. `w-full`. */
export function button(variant: ButtonVariant, size: ButtonSize = 'md', extra?: string): string {
  const classes = `${BUTTON_BASE} ${BUTTON_SIZE[size]} ${BUTTON_VARIANT[variant]}`
  return extra ? `${classes} ${extra}` : classes
}

/** A button that waits: it keeps the focus (`aria-disabled`, not `disabled`) and shows that it was pressed. */
export const WAITING = 'aria-disabled:cursor-wait aria-disabled:opacity-60'

/**
 * A square button with only an icon (↑ ↓ ✕ …), with no border: a list of twenty rows with three framed icons each is a grid of boxes.
 * The accessible name comes from an inner `sr-only` or from `aria-label`; a `title` tells it to a mouse. `aria-disabled`
 * at the start/end of a list fades it while it still receives focus (see CuratedManager).
 */
export const ICON_BUTTON =
  'inline-flex size-10 shrink-0 items-center justify-center rounded-md text-neutral-600 transition-colors duration-150 motion-reduce:transition-none hover:bg-neutral-200/70 hover:text-neutral-900 disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:opacity-35 aria-disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:-outline-offset-2 outline-brand sm:size-8 pointer-coarse:size-11'

/** A quiet text button of a row, for the at most two actions that stay visible; a third one goes into a RowMenu. */
export const ROW_ACTION = button('ghost', 'sm', WAITING)

export const ROW_DANGER = button('ghost', 'sm', `text-red-700 hover:bg-red-50 hover:text-red-800 ${WAITING}`)

/* --- Inputs ---------------------------------------------------------------------------- */

/** The label above an input. The spacing to the input lives here, so the input works even with no label. */
export const LABEL = 'mb-1.5 block text-sm font-medium text-neutral-900'

/** An explanatory sentence under an input, linked to it through `aria-describedby`. */
export const HINT = 'mt-1.5 text-[13px] leading-[18px] text-neutral-600'

/**
 * Text input, select, textarea. A neutral-500 border, over 3:1 on white like the public contact form; focus is a 2px outer outline
 * in the brand color, like everything focusable on the site. Placeholder neutral-500: hint text is still text
 * and must be readable (neutral-400 is only 2.59:1).
 *
 * `py-[7px]`: 7 + 20 (a text-sm line) + 7 + 2 border = 36px, exactly the height of a md button, so an input and a
 * button sharing a row (the add-post box plus its add button) line up at the edges. py-2 gives 38px, 2px off.
 * On a phone and a tablet the text is 16px, or iOS zooms the page on focus, and the box is 44px high.
 */
const FIELD =
  'block w-full min-h-11 rounded-md border border-neutral-500 bg-white px-3 py-[7px] text-neutral-900 placeholder:text-neutral-500 transition-colors duration-150 motion-reduce:transition-none hover:border-neutral-700 focus-visible:border-neutral-700 focus-visible:outline-2 focus-visible:-outline-offset-1 outline-brand disabled:cursor-not-allowed disabled:border-neutral-300 disabled:bg-neutral-50 disabled:text-neutral-500 sm:min-h-9 pointer-coarse:min-h-11'

export const INPUT = `${FIELD} text-base sm:text-sm pointer-coarse:text-base`

/** Slug/path input: monospace text, because every character of a URL matters. */
export const INPUT_MONO = `${FIELD} font-mono text-base sm:text-[13px] pointer-coarse:text-base`

/** A select with the site's own chevron; a long option is cut with an ellipsis instead of running under it. */
export const SELECT = `${INPUT} cursor-pointer appearance-none truncate pr-8 bg-no-repeat bg-[position:right_0.5rem_center] bg-[url(data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2216%22%20height=%2216%22%20viewBox=%220%200%2024%2024%22%20fill=%22none%22%20stroke=%22%23525252%22%20stroke-width=%222%22%20stroke-linecap=%22round%22%20stroke-linejoin=%22round%22%3E%3Cpath%20d=%22m6%209%206%206%206-6%22/%3E%3C/svg%3E)]`

export const CHECKBOX =
  'h-4 w-4 shrink-0 rounded border-neutral-500 accent-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 outline-brand disabled:cursor-not-allowed'

/** The browser's native file input, its choose-file button redrawn to match the secondary button. */
export const FILE_INPUT =
  'block w-full text-sm text-neutral-600 file:mr-3 file:h-8 file:cursor-pointer file:rounded-md file:border file:border-neutral-300 file:bg-white file:px-3 file:text-[13px] file:font-medium file:text-neutral-900 hover:file:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 outline-brand pointer-coarse:file:h-11'

/* --- Filter bar --------------------------------------------------------------------------- */

/**
 * A GET form above a list: the search box, then the selects, then the submit button, in this DOM order.
 * From xl one line, the search box growing; from sm the search box has the first line and the selects share the second with the button (it
 * never ends up alone on a third); on a phone the button sits beside the search
 * box and the selects follow in two columns.
 */
export const FILTER_BAR = 'flex flex-wrap items-start gap-2 xl:flex-nowrap'
/** The frame of the search box and its icon. The 7rem left free on a phone hold the submit button. */
export const FILTER_SEARCH = 'relative order-1 min-w-0 grow basis-[calc(100%-7rem)] sm:order-none sm:basis-full xl:basis-56'
/** Around a select of the bar. */
export const FILTER_SELECT =
  'order-3 min-w-0 grow basis-[calc(50%-0.25rem)] sm:order-none sm:basis-30 xl:grow-0 xl:basis-[9.875rem]'
/** Appended to the submit button. */
export const FILTER_SUBMIT = 'order-2 grow sm:order-none sm:grow-0'

/* --- Form layout -------------------------------------------------------------------------- */

/** Six columns from sm, one below: a field is as wide as what goes into it (`SPAN`), not as wide as the page. */
export const FORM_GRID = 'grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-6'

/** How many of the six columns a field takes: 2 a date or a kind, 3 a name or a slug, 4 a URL, 6 a sentence or more. */
export const SPAN = {
  2: 'sm:col-span-2',
  3: 'sm:col-span-3',
  4: 'sm:col-span-4',
  6: 'sm:col-span-6',
} as const

export type FieldSpan = keyof typeof SPAN

/** A main column and a side column from lg. The side column comes second in the DOM, so on a phone it comes last. */
export const WITH_RAIL = 'grid grid-cols-1 items-start gap-y-10 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-x-14'

/* --- Surfaces and text ------------------------------------------------------------------- */

/**
 * Page frame for screens with a sidebar. Every page starts at the same left edge, so the title does not jump from page to page; only
 * the width depends on the kind of page.
 */
export const PAGE = 'w-full max-w-[77.5rem] px-4 pt-5 pb-12 sm:px-6 lg:px-10 lg:pt-7 lg:pb-16'

/** The frame of a page with one narrow list or one message. */
export const PAGE_NARROW = 'w-full max-w-3xl px-4 pt-5 pb-12 sm:px-6 lg:px-10 lg:pt-7 lg:pb-16'

export const H1 = 'text-[1.375rem] leading-7 font-semibold tracking-tight text-neutral-900 sm:text-2xl sm:leading-8'

/** The description sentence under the page title: says what this screen is for. */
export const LEAD = 'mt-0.5 max-w-2xl text-sm leading-5 text-neutral-600'

export const H2 = 'text-base font-semibold text-neutral-900'

/** The description sentence under a section title. */
export const SECTION_DESC = 'mt-1 max-w-2xl text-sm leading-5 text-neutral-600'

/**
 * The frame of something opened, moved or filled in as a unit (the create-series form, the image upload area). Not every area is a
 * card: lists, titles and plain sections stand directly on the page background.
 */
export const CARD = 'rounded-lg border border-neutral-200 bg-white'

/**
 * A list with rows (series, parts, images): lines between the rows and no outer box, so the rows start at the page's left edge.
 * `[&>li]:px-0` takes away the side padding rows had inside the box.
 */
export const LIST = 'divide-y divide-neutral-200 border-y border-neutral-200 border-t-neutral-300 [&>li]:px-0'

/** The head row of a data table, on `<thead>`; its cells take TABLE_HEAD_CELL. */
export const TABLE_HEAD = 'border-b border-neutral-300'
export const TABLE_HEAD_CELL = 'h-9 text-left text-[13px] font-medium text-neutral-600'

/** A row of a data table: 55px with two lines of text (cells take `py-2`). A selected row is tinted, a pointer only greys it. */
export const TABLE_ROW =
  'border-b border-neutral-200 transition-colors duration-150 motion-reduce:transition-none hover:bg-neutral-50 has-[[data-row-select]:checked]:bg-brand/7'

/** The secondary line under a row title: category, date, post count. */
export const META = 'text-[13px] leading-[18px] text-neutral-600'

/** A text link inside a sentence (explanation, instructions). */
export const TEXT_LINK =
  'rounded-sm font-medium text-neutral-900 underline decoration-neutral-300 underline-offset-4 transition-colors duration-150 motion-reduce:transition-none hover:decoration-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 outline-brand'

/** Back link (to the all-series list): small, faint, above the page title. */
export const BACK_LINK =
  'inline-flex items-center gap-1 rounded-sm text-[13px] font-medium text-neutral-600 transition-colors duration-150 motion-reduce:transition-none hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 outline-brand pointer-coarse:-my-3 pointer-coarse:py-3'

/* --- Feedback ------------------------------------------------------------------------------ */

/** Status line (`role="status"`) under an operation: "order saved.", image upload progress. */
export const STATUS_TEXT = 'text-sm leading-5 text-neutral-600'

/** A reminder of unfinished work, not an error: "order not saved yet.", "not shown on the page yet". */
export const WARN_TEXT = 'text-[13px] leading-5 text-amber-700'

/** The in-place question before something is deleted or cannot be undone, under the thing it is about. */
export const CONFIRM_PANEL = 'rounded-lg border border-red-200 bg-red-50/60 px-3.5 py-3 text-left'

/* --- Post status --------------------------------------------------------------------------- */

/**
 * Label and mark of each post status. A single place replacing three STATUS_LABEL tables scattered across
 * the post list, the featured posts screen and the series parts. An unknown status (the backend adds one later) shows
 * its name verbatim, never an empty cell. `hollow`: readers do not see it (see ToneBadge).
 */
const POST_STATUS: Record<string, { labelKey: string; tone: string; hollow?: boolean }> = {
  PUBLISHED: { labelKey: 'post.PUBLISHED', tone: 'text-emerald-700' },
  DRAFT: { labelKey: 'post.DRAFT', tone: 'text-amber-700', hollow: true },
  ARCHIVED: { labelKey: 'post.ARCHIVED', tone: 'text-neutral-500', hollow: true },
}

/** `t` is the `Admin.statuses` translator. An unknown status is shown as it is. */
export function postStatusLabel(status: string, t: Translator): string {
  const entry = POST_STATUS[status]
  return entry === undefined ? status : t(entry.labelKey)
}

/** The mark of a post status, as ToneBadge takes it. */
export function postStatusMark(status: string): { tone: string; hollow: boolean } {
  const entry = POST_STATUS[status]
  return { tone: entry?.tone ?? 'text-neutral-600', hollow: entry?.hollow ?? false }
}
