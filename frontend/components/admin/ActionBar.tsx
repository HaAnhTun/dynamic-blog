'use client'

import { useTranslations } from 'next-intl'
import { useEffect, type ReactNode } from 'react'
import { useLeavePrompt } from './LeavePrompt'
import { ToneBadge } from './primitives'
import { STATUS_TEXT } from './ui'

/**
 * The bar with the main button of a form, or of a list whose order was changed: it stays at the bottom of the window while the form is
 * longer than it, and says whether there is something to save. It knows nothing about what is saved.
 *
 * The "unsaved changes" text is outside the live region, or it would be announced on every keystroke. The live region is always there, so
 * that the result is announced.
 *
 * A link pressed meanwhile (the menu, a language tab, another section) asks in the bar first; closing the tab is `useUnsavedWarning`.
 *
 * `data-action-bar`: globals.css keeps the focused field above the bar.
 */
export function ActionBar({
  children,
  dirty = false,
  pending = false,
  notice = '',
  moved = '',
  unsavedText,
  hint,
  error,
}: {
  /** The buttons. */
  children: ReactNode
  /** Something is not saved yet. */
  dirty?: boolean
  pending?: boolean
  /** What the last save did. */
  notice?: string
  /** What just happened to a list that is not saved yet ("… is now at position 2"): said although there are unsaved changes. */
  moved?: string
  /** Names the unsaved change; without it "Unsaved changes". */
  unsavedText?: string
  /** Shown while there is nothing else to say, such as why the button is disabled. */
  hint?: string
  /** What went wrong, above the buttons so that it is seen where the button was pressed. */
  error?: ReactNode
}) {
  const t = useTranslations('Admin.common')
  const leavePrompt = useLeavePrompt(dirty)
  return (
    <div
      data-action-bar=""
      className="sticky bottom-0 z-10 -mx-4 border-t border-neutral-300 bg-white px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:-mx-0.5 sm:px-0.5 sm:py-3"
    >
      {leavePrompt}
      {error !== undefined && error !== null && <div className="mb-3 max-h-[40dvh] overflow-y-auto">{error}</div>}
      <div className="flex flex-row-reverse items-center justify-between gap-x-4 sm:flex-row sm:justify-start">
        <div className="flex shrink-0 items-center gap-2">{children}</div>
        <div className="min-w-0">
          {dirty && !pending && <ToneBadge label={unsavedText ?? t('unsaved')} tone="text-amber-700" hollow />}
          <p role="status" className={STATUS_TEXT}>
            {pending ? t('saving') : dirty ? moved : notice}
          </p>
          {hint !== undefined && !dirty && !pending && notice === '' && <p className={STATUS_TEXT}>{hint}</p>}
        </div>
      </div>
    </div>
  )
}

/** Around the bar right under a LIST: its top line lies on the last line of the list, or the page shows two lines with nothing between them. */
export const UNDER_LIST = '-mt-px'

/** Asks before the tab is closed or reloaded with unsaved changes. */
export function useUnsavedWarning(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
}
