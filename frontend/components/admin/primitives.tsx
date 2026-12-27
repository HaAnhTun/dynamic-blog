import { useTranslations } from 'next-intl'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { ChevronLeftIcon, CircleAlertIcon } from '@/components/icons'
import { BACK_LINK, FOCUS_RING, H1, LEAD, postStatusLabel, postStatusMark } from './ui'

/*
 * Prebuilt admin blocks, shared by every screen. No
 * directive: usable in both Server Components and Client Components (the only hook is next-intl's `useTranslations`,
 * which works in both).
 */

/**
 * Page header: back link (if any), h1 title, description sentence, and a place for the buttons on the right, level with the title. On a
 * phone the buttons stay beside the title and wrap below it only when they do not fit. The DOM order is the reading order: back,
 * title, description, action.
 *
 * `description` is one short sentence. What takes longer to explain goes into `help`, closed until asked for.
 */
export function PageHeader({
  title,
  description,
  help,
  actions,
  back,
}: {
  title: ReactNode
  description?: ReactNode
  help?: ReactNode
  actions?: ReactNode
  back?: { href: string; label: string }
}) {
  const t = useTranslations('Admin.common')
  return (
    <div className="mb-4 sm:mb-5">
      {back !== undefined && (
        <Link href={back.href} className={`${BACK_LINK} mb-1 -ml-0.5`}>
          <ChevronLeftIcon />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 sm:flex-1">
          <h1 className={H1}>{title}</h1>
          {description !== undefined && <p className={LEAD}>{description}</p>}
        </div>
        {actions !== undefined && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {help !== undefined && (
        <details className="mt-1 max-w-2xl text-[13px] leading-5 text-neutral-600">
          <summary
            className={`w-fit cursor-pointer rounded-sm py-1 font-medium hover:text-neutral-900 pointer-coarse:-my-2 pointer-coarse:py-3 ${FOCUS_RING}`}
          >
            {t('aboutPage')}
          </summary>
          <div className="space-y-2 pt-1">{help}</div>
        </details>
      )}
    </div>
  )
}

/**
 * Empty state: what is empty (the title), why that matters and what to do next (the
 * explanatory sentence), then the action if there is one. Text at the page's left edge, no box: a dashed line means "drop a file here"
 * in the admin, nothing else.
 *
 * `focusTarget`: the title carries `data-empty-list` and `tabIndex={-1}`, the focus target of
 * useFocusAfterRemoval when the last row of the list was just removed.
 */
export function EmptyState({
  title,
  children,
  action,
  focusTarget = false,
}: {
  title: string
  children?: ReactNode
  action?: ReactNode
  focusTarget?: boolean
}) {
  return (
    <div className="py-5">
      <p
        className="w-fit rounded-sm text-sm font-semibold text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 outline-brand"
        {...(focusTarget ? { 'data-empty-list': true, tabIndex: -1 } : {})}
      >
        {title}
      </p>
      {children !== undefined && <p className="mt-0.5 max-w-lg text-sm leading-5 text-neutral-600">{children}</p>}
      {action !== undefined && <div className="mt-4">{action}</div>}
    </div>
  )
}

/**
 * An in-place error, right next to the operation that just failed (`role="alert"`, announced at once). The icon has no text,
 * so the `textContent` of the frame is exactly the error sentence: the editor tests match it verbatim.
 */
export function ErrorAlert({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      role="alert"
      className={`flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm leading-6 text-red-800 ${className ?? ''}`}
    >
      <CircleAlertIcon className="mt-1 text-red-600" />
      <span className="min-w-0">{children}</span>
    </p>
  )
}

/**
 * One status: a small square and text, the mark of the public timeline. Filled: readers see it, or it is saved. `hollow`: they do not,
 * or it is not. The square reads without color, and the text is always there.
 * No border, no background: a list of twenty posts with twenty colored pills is noise.
 * `tone` is a text color class (`text-…`) for the square, taken from ui.ts (posts) or statuses.ts (comments, accounts).
 */
export function ToneBadge({
  label,
  tone,
  hollow = false,
  className,
}: {
  label: string
  tone: string
  hollow?: boolean
  className?: string
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-neutral-700 ${className ?? ''}`}
    >
      <span aria-hidden="true" className={`size-2 shrink-0 border-2 border-current ${hollow ? '' : 'bg-current'} ${tone}`} />
      {label}
    </span>
  )
}

/** Post status. */
export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const t = useTranslations('Admin.statuses')
  return <ToneBadge label={postStatusLabel(status, t)} {...postStatusMark(status)} className={className} />
}
