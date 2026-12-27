'use client'

import { useTranslations } from 'next-intl'
import { type Ref, useEffect, useId, useRef, useState } from 'react'
import type { Session } from '@/lib/types'
import { isRedirectError } from './PostEditor'
import { ErrorAlert } from './primitives'
import { type EndSessionOutcome, SessionList } from './SessionList'
import { button, META } from './ui'

/**
 * The sessions of one account under its UserTable row: loaded when the panel opens, so that the list is the one of now, and each
 * can be ended. No address or device is recorded, so a session is told apart by when it started and when it was last used.
 */
export function SessionsPanel({
  ref,
  handle,
  onLoad,
  onEnd,
  onClose,
}: {
  ref?: Ref<HTMLDivElement>
  /** "@login", or the display name when there is none: how the table refers to this person. */
  handle: string
  onLoad: () => Promise<Session[] | { error: string }>
  onEnd: (sessionId: string) => Promise<EndSessionOutcome>
  onClose: () => void
}) {
  const t = useTranslations('Admin.users.table')
  const tErrors = useTranslations('Errors.admin')
  const id = useId()
  const [sessions, setSessions] = useState<Session[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  // The row renders again while the panel is open: the load happens once, with the function of the first render.
  const load = useRef(onLoad)

  useEffect(() => {
    closeButton.current?.focus()
    let open = true
    load
      .current()
      .then((outcome) => {
        if (!open) return
        if (Array.isArray(outcome)) setSessions(outcome)
        else setError(outcome.error)
      })
      .catch((caught: unknown) => {
        // A redirect (expired session) means the router is navigating by itself.
        if (!open || isRedirectError(caught)) return
        console.error('Session list failed', caught)
        setError(tErrors('unreachable'))
      })
    return () => {
      open = false
    }
  }, [tErrors])

  const headingId = `${id}-heading`

  return (
    <div
      ref={ref}
      role="group"
      aria-labelledby={headingId}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        onClose()
      }}
      className="rounded-lg border border-neutral-200 bg-neutral-50/60 p-4"
    >
      <p id={headingId} className="text-[13px] font-semibold text-neutral-900">
        {t.rich('sessionsHeading', { handle, bdi: (chunks) => <bdi>{chunks}</bdi> })}
      </p>
      <p className={META}>{t('sessionsLead')}</p>
      <div className="mt-2">
        {sessions !== null ? (
          <SessionList sessions={sessions} onEnd={onEnd} />
        ) : error !== null ? (
          <ErrorAlert>{error}</ErrorAlert>
        ) : (
          <p role="status" className={META}>
            {t('sessionsLoading')}
          </p>
        )}
      </div>
      <div className="mt-3">
        <button ref={closeButton} type="button" onClick={onClose} className={button('secondary', 'sm')}>
          {t('close')}
        </button>
      </div>
    </div>
  )
}
