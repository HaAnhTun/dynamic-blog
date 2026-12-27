'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'
import { formatDateTime } from '@/lib/date'
import { asLocale } from '@/lib/format'
import type { Session } from '@/lib/types'
import { ErrorAlert, ToneBadge } from './primitives'
import { button, META, STATUS_TEXT } from './ui'
import { useFocusAfterRemoval } from './useFocusAfterRemoval'
import { useRowAction } from './useRowAction'

export type EndSessionOutcome = { done: true } | { error: string }

/**
 * The live sessions of one account (the Security page: your own; the Users page: somebody else's), each with a button that ends it.
 * The session of this browser has none: Sign out is the way to leave it, and it clears what the browser keeps. Ending is one click,
 * with no confirmation: it only signs a browser out, and the person signs in again. A row leaves the list once the backend says so.
 */
export function SessionList({
  sessions,
  onEnd,
}: {
  sessions: Session[]
  onEnd: (sessionId: string) => Promise<EndSessionOutcome>
}) {
  const t = useTranslations('Admin.sessions')
  const [rows, setRows] = useState(sessions)
  const [ended, setEnded] = useState(false)
  const action = useRowAction('Session end')
  const { containerRef, removing } = useFocusAfterRemoval(rows)

  // A fresh list from the server wins over the rows removed here.
  const [source, setSource] = useState(sessions)
  if (sessions !== source) {
    setSource(sessions)
    setRows(sessions)
  }

  function end(id: string) {
    setEnded(false)
    void action.run(
      () => onEnd(id),
      () => {
        removing(rows, id)
        setRows((current) => current.filter((row) => row.id !== id))
        setEnded(true)
      },
    )
  }

  return (
    <div ref={containerRef}>
      {rows.length === 0 ? (
        <p data-empty-list tabIndex={-1} className={META}>
          {t('none')}
        </p>
      ) : (
        <ul className="divide-y divide-neutral-100">
          {rows.map((session) => (
            <li key={session.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm text-neutral-900">
                  <SessionTime message="started" iso={session.startedAt} />
                  {session.current && <ToneBadge label={t('current')} tone="text-emerald-700" />}
                  {session.secondStepVerified && <ToneBadge label={t('secondStep')} tone="text-neutral-600" />}
                </p>
                <p className={META}>
                  <SessionTime message="lastUsed" iso={session.lastUsedAt} />
                </p>
              </div>
              {!session.current && (
                <button
                  type="button"
                  data-remove-for={session.id}
                  aria-disabled={action.pending || undefined}
                  onClick={() => end(session.id)}
                  className={button(
                    'ghost',
                    'sm',
                    'text-red-700 hover:bg-red-50 hover:text-red-800 aria-disabled:cursor-wait aria-disabled:opacity-60',
                  )}
                >
                  {t('end')}{' '}
                  <span className="sr-only">
                    <SessionTime message="started" iso={session.startedAt} />
                  </span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {/* Always present: a live region must exist before its content changes for the change to be announced. */}
      <p role="status" className={STATUS_TEXT}>
        {ended ? t('ended') : ''}
      </p>
      {action.error !== null && <ErrorAlert className="mt-3">{action.error}</ErrorAlert>}
    </div>
  )
}

/** "Signed in {date}" and "Last used {date}": an unreadable instant prints a dash rather than breaking the list. */
function SessionTime({ message, iso }: { message: 'started' | 'lastUsed'; iso: string }) {
  const t = useTranslations('Admin.sessions')
  const locale = asLocale(useLocale())
  return <span>{t(message, { date: formatDateTime(iso, locale) ?? '-' })}</span>
}
