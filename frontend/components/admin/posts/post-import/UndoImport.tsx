'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { formatDate } from '@/lib/date'
import { asLocale } from '@/lib/format'
import { formatLocalDateTime } from '@/lib/local-time'
import type { LastPostImport, PostImportStatus, PostUndoResult } from '@/lib/post-import'
import { isRedirectError } from '../../redirect-error'
import { ErrorAlert } from '../../primitives'
import { button, CONFIRM_PANEL, H2, SECTION_DESC } from '../../ui'
import { useKeepFocus } from '../../useKeepFocus'

/** `stale`: the import shown is not the one the backend would undo any more, so the status must be loaded again. */
type Failure = { error: string; stale?: boolean }
export type PostUndoActions = {
  onUndo: (importId: number) => Promise<PostUndoResult | Failure>
  onStatus: () => Promise<PostImportStatus | Failure>
}

type Phase = 'idle' | 'confirm' | 'undoing'

/** What an undo does not put back (`PostImportUndoService`): the page says it before the person confirms. */
const KEPT = ['keptTaxonomy', 'keptDescriptions', 'keptImages'] as const

function subscribeNever(): () => void {
  return () => {}
}

/**
 * The undo of the person's latest post import. A button only when the backend's status says it can be undone, and it always
 * sends the id of the import it shows, so that an import the person has not seen is never undone. It asks in place first. The
 * status is loaded again after an import on this page, after an undo and after a refusal that says the shown import is stale.
 *
 * Focus: the cancel button when the confirmation opens, the undo button when it is cancelled, and after the call the control
 * that still stands ({@link useKeepFocus}): the confirm button after a refusal that can be retried, else the heading.
 *
 * The time follows the person's clock, so it exists only after hydration (the pattern of the profile import's card).
 */
export default function UndoImport({
  lastImport,
  writtenImportId,
  disabled,
  onUndo,
  onStatus,
  onUndoing,
  onUndone,
}: PostUndoActions & {
  /** The latest import of the status loaded with the page. */
  lastImport: LastPostImport | null
  /** The id of an import this page has just written, which is newer than `lastImport`; null when there is none. */
  writtenImportId: number | null
  disabled: boolean
  /** Whether the undo request is running: the page holds its own writes back meanwhile. */
  onUndoing: (running: boolean) => void
  /** The import is undone: what the page shows of posts and previews is out of date. */
  onUndone: () => void
}) {
  const t = useTranslations('Admin.posts.import.undo')
  const tErrors = useTranslations('Admin.posts.import.errors')
  const locale = asLocale(useLocale())
  const id = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const undoButton = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const hydrated = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  )

  const [current, setCurrent] = useState<LastPostImport | null>(lastImport)
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<PostUndoResult | null>(null)
  // A newer import was written on this page: the one shown is no longer the latest, so drop it before the status is read.
  const [seen, setSeen] = useState<number | null>(null)
  if (writtenImportId !== null && writtenImportId !== seen) {
    setSeen(writtenImportId)
    setCurrent(null)
    setPhase('idle')
    setError(null)
    setDone(null)
  }
  const keepFocus = useKeepFocus(phase === 'undoing')
  const before = useRef<Phase>('idle')

  useEffect(() => {
    const previous = before.current
    before.current = phase
    if (phase === 'confirm' && previous === 'idle') cancelButton.current?.focus()
  }, [phase])

  const offered = current !== null && current.undoable && !current.undone ? current : null

  /** The status as the backend has it now; a failure offers nothing rather than an id that may be stale. */
  async function readStatus(): Promise<LastPostImport | null> {
    try {
      const status = await onStatus()
      return 'error' in status ? null : status.lastImport
    } catch (caught) {
      if (isRedirectError(caught)) throw caught
      console.error('Post import status failed', caught)
      return null
    }
  }

  useEffect(() => {
    if (writtenImportId === null) return
    let superseded = false
    readStatus().then(
      (next) => {
        if (!superseded) setCurrent(next)
      },
      () => {},
    )
    return () => {
      superseded = true
    }
    // Only a new import reads the status; the callback is the page's Server Action.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [writtenImportId])

  function cancel() {
    setPhase('idle')
    setError(null)
    // The button is on the page already; the confirmation that holds the focus is about to leave it.
    undoButton.current?.focus()
  }

  async function undo() {
    if (phase === 'undoing' || offered === null) return
    keepFocus(undoButton, heading)
    setPhase('undoing')
    setError(null)
    onUndoing(true)
    try {
      const outcome = await onUndo(offered.id)
      if ('error' in outcome) {
        setError(outcome.error)
        if (outcome.stale === true) {
          setCurrent(await readStatus())
          setPhase('idle')
        } else {
          setPhase('confirm')
        }
        return
      }
      onUndone()
      setDone(outcome)
      setCurrent(await readStatus())
      setPhase('idle')
    } catch (caught) {
      if (isRedirectError(caught)) return
      console.error('Post import undo failed', caught)
      setError(tErrors('unreachable'))
      setPhase('confirm')
    } finally {
      onUndoing(false)
    }
  }

  const confirming = phase === 'confirm' || phase === 'undoing'
  const when = (iso: string) => (hydrated ? formatLocalDateTime(iso) : formatDate(iso, 'medium', locale)) ?? iso
  const shown = offered !== null || done !== null || error !== null

  return (
    <>
      {/* Always mounted, so that what it says is announced; not a second role="status" beside the page's own. */}
      <p aria-live="polite" className="sr-only">
        {phase === 'undoing' ? t('undoing') : ''}
      </p>
      {shown && (
        <section aria-labelledby={`${id}-u`} className="mt-10">
          {/* The focus lands here after an undo: the description is how a screen reader hears what was put back. */}
          <h2
            id={`${id}-u`}
            ref={heading}
            tabIndex={-1}
            aria-describedby={done === null ? undefined : `${id}-done`}
            className={`${H2} outline-none`}
          >
            {t('heading')}
          </h2>
          {done !== null && (
            <p id={`${id}-done`} className="mt-2 text-sm text-neutral-800">
              {t('done', { deleted: done.deleted, restored: done.restored })}
            </p>
          )}
          {error !== null && (
            <div className="mt-3">
              <ErrorAlert>{error}</ErrorAlert>
            </div>
          )}
          {offered !== null && (
            <>
              <p className={SECTION_DESC}>
                {t('last', { when: when(offered.createdAt), created: offered.created, updated: offered.updated })}
              </p>
              <div className="mt-3">
                <button
                  ref={undoButton}
                  type="button"
                  disabled={disabled || phase === 'undoing'}
                  aria-expanded={confirming}
                  aria-controls={confirming ? `${id}-confirm` : undefined}
                  onClick={() => {
                    setDone(null)
                    setError(null)
                    setPhase('confirm')
                  }}
                  className={button('danger')}
                >
                  {t('button')}
                </button>
              </div>
              {confirming && (
                <div
                  id={`${id}-confirm`}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape' && phase !== 'undoing') cancel()
                  }}
                  className={`mt-3 max-w-3xl ${CONFIRM_PANEL}`}
                >
                  <p className="text-[13px] leading-5 font-semibold text-red-900">{t('confirmText')}</p>
                  <p className="mt-2 text-[13px] leading-5 text-red-900">{t('keptHeading')}</p>
                  <ul className="mt-0.5 list-disc space-y-0.5 pl-5 text-[13px] leading-5 text-red-900">
                    {KEPT.map((key) => (
                      <li key={key}>{t(key)}</li>
                    ))}
                  </ul>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={disabled || phase === 'undoing'}
                      onClick={() => void undo()}
                      className={button('dangerSolid', 'sm')}
                    >
                      {t('confirm')}
                    </button>
                    <button
                      ref={cancelButton}
                      type="button"
                      disabled={phase === 'undoing'}
                      onClick={cancel}
                      className={button('secondary', 'sm')}
                    >
                      {t('cancel')}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </>
  )
}
