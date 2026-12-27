'use client'

import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { type RefObject, useEffect, useId, useRef, useState } from 'react'
import { ErrorAlert, ToneBadge } from '@/components/admin/primitives'
import { button, CONFIRM_PANEL, FOCUS_RING, LIST, META, ROW_DANGER, STATUS_TEXT, WAITING } from '@/components/admin/ui'
import { focusStayedIn, useRowAction } from '@/components/admin/useRowAction'
import { LANGUAGE_NAMES } from '@/components/site/language-names'
import { isLocale } from '@/i18n/config'
import { formatDate } from '@/lib/date'
import { asLocale } from '@/lib/format'
import type { HeldNewsletterIssue } from '@/lib/types'

export type HeldNewsletterIssuesProps = {
  /** The held newsletters, oldest first, as the backend returns them. */
  issues: HeldNewsletterIssue[]
  /** The version is the one of the card (what the administrator reads): null means done. */
  onRelease: (postId: string, version: string) => Promise<{ error: string } | null>
  /** null means done. */
  onDiscard: (postId: string) => Promise<{ error: string } | null>
}

type Notice = { kind: 'released' | 'discarded'; title: string }

/**
 * The newsletters that wait for an administrator: one entry per post that an author published for the first time, with what
 * subscribers would read (title and excerpt as plain React text), who wrote it, and how many confirmed subscribers of its
 * language would get it. Release sends it, and only the text that is on the card (its version goes back with the click: a post that
 * changed since the page loaded is refused and the card then shows the new text); discard keeps a record and never sends it (asked twice, in place). The result of each
 * action is applied to the list at once and the action revalidates the page; one `role="status"` region announces each result.
 */
export default function HeldNewsletterIssues({ issues, onRelease, onDiscard }: HeldNewsletterIssuesProps) {
  const t = useTranslations('Admin.newsletter.held')
  const [rows, setRows] = useState(issues)
  const [source, setSource] = useState(issues)
  const [notice, setNotice] = useState<Notice | null>(null)
  const status = useRef<HTMLParagraphElement>(null)
  if (issues !== source) {
    setSource(issues)
    setRows(issues)
  }

  return (
    <>
      <ul aria-label={t('listLabel')} className={`mt-3 ${LIST}`}>
        {rows.map((row) => (
          <li key={row.postId}>
            <IssueCard
              issue={row}
              status={status}
              announce={setNotice}
              onRelease={onRelease}
              onDiscard={onDiscard}
              onDecided={(id) => setRows((current) => current.filter((item) => item.postId !== id))}
            />
          </li>
        ))}
      </ul>
      {/* Always present: a live region must exist before its content changes for the change to be announced. */}
      <p ref={status} role="status" tabIndex={-1} className={`rounded-sm [&:not(:empty)]:mt-3 ${STATUS_TEXT} ${FOCUS_RING}`}>
        {notice !== null && t.rich(`notice.${notice.kind}`, { title: notice.title, bdi: (chunks) => <bdi>{chunks}</bdi> })}
      </p>
    </>
  )
}

function IssueCard({
  issue,
  status,
  announce,
  onRelease,
  onDiscard,
  onDecided,
}: Pick<HeldNewsletterIssuesProps, 'onRelease' | 'onDiscard'> & {
  issue: HeldNewsletterIssue
  status: RefObject<HTMLParagraphElement | null>
  announce: (notice: Notice | null) => void
  onDecided: (postId: string) => void
}) {
  const t = useTranslations('Admin.newsletter.held')
  const locale = asLocale(useLocale())
  const id = useId()
  const [confirming, setConfirming] = useState(false)
  const action = useRowAction('Held newsletter')
  const group = useRef<HTMLDivElement>(null)
  const discardButton = useRef<HTMLButtonElement>(null)
  const keepButton = useRef<HTMLButtonElement>(null)
  // The question opens on the button that changes nothing, and gives the focus back to the button that asked; not on the first render.
  const asked = useRef(false)
  useEffect(() => {
    if (confirming === asked.current) return
    asked.current = confirming
    ;(confirming ? keepButton : discardButton).current?.focus()
  }, [confirming])
  const busy = action.pending || undefined
  const held = formatDate(issue.heldAt, 'medium', locale)
  const target = t('target', { title: issue.title })
  const language = isLocale(issue.language) ? LANGUAGE_NAMES[issue.language] : issue.language.toUpperCase()

  function decide(call: () => Promise<{ error: string } | null>, kind: Notice['kind']) {
    announce(null)
    void action.run(call, () => {
      // The card is about to disappear: focus goes to the status line, which stays.
      if (focusStayedIn(group.current)) status.current?.focus()
      announce({ kind, title: issue.title })
      onDecided(issue.postId)
    })
  }

  return (
    <article aria-labelledby={`${id}-title`} className="py-4">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 id={`${id}-title`} className="min-w-0 text-sm font-semibold text-neutral-900 [overflow-wrap:anywhere]">
          <Link
            href={`/admin/posts/${encodeURIComponent(issue.postId)}/edit`}
            className={`rounded-sm hover:underline hover:underline-offset-4 pointer-coarse:-my-3 pointer-coarse:inline-block pointer-coarse:py-3 ${FOCUS_RING}`}
          >
            <bdi>{issue.title}</bdi>
          </Link>
        </h3>
        <p className={`${META} flex flex-wrap items-center gap-x-3.5`}>
          {!issue.published && <ToneBadge label={t('unpublished')} tone="text-amber-700" hollow />}
          {held !== null && <time dateTime={issue.heldAt}>{held}</time>}
        </p>
      </header>

      <p className={`mt-0.5 flex flex-wrap gap-x-3.5 ${META}`}>
        <span>{issue.authorName !== null ? t('by', { name: issue.authorName }) : t('noAuthor')}</span>
        <span>{t('language', { language })}</span>
        <span>{t('recipients', { count: issue.recipients })}</span>
      </p>
      {!issue.published && <p className="mt-2 text-[13px] leading-5 text-amber-700">{t('notPublished')}</p>}

      {/* Plain React text: never HTML or Markdown. `pre-wrap` keeps the author's line breaks. */}
      <p className="mt-2 max-w-3xl text-sm leading-5 whitespace-pre-wrap text-neutral-900 [overflow-wrap:anywhere]">
        {issue.excerpt ?? <span className="text-neutral-600">{t('noExcerpt')}</span>}
      </p>

      {!confirming && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            aria-disabled={busy}
            onClick={() => {
              if (action.busy()) return
              decide(() => onRelease(issue.postId, issue.version), 'released')
            }}
            className={button('secondary', 'sm', WAITING)}
          >
            {action.pending ? t('releasing') : t('release')} <span className="sr-only">{target}</span>
          </button>
          <button
            ref={discardButton}
            type="button"
            aria-disabled={busy}
            onClick={() => {
              if (action.busy()) return
              action.setError(null)
              setConfirming(true)
            }}
            className={ROW_DANGER}
          >
            {t('discard')} <span className="sr-only">{target}</span>
          </button>
        </div>
      )}

      {confirming && (
        <div
          ref={group}
          role="group"
          aria-labelledby={`${id}-prompt`}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || action.busy()) return
            event.preventDefault()
            setConfirming(false)
          }}
          className={`mt-3 ${CONFIRM_PANEL}`}
        >
          <p id={`${id}-prompt`} className="text-[13px] leading-5 text-red-900">
            {t('confirmDiscard')}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              aria-disabled={busy}
              onClick={() => {
                if (action.busy()) return
                decide(() => onDiscard(issue.postId), 'discarded')
              }}
              className={button('dangerSolid', 'sm', WAITING)}
            >
              {action.pending ? t('discarding') : t('discard')}
            </button>
            <button
              ref={keepButton}
              type="button"
              aria-disabled={busy}
              onClick={() => {
                if (action.busy()) return
                action.setError(null)
                setConfirming(false)
              }}
              className={button('secondary', 'sm', WAITING)}
            >
              {t('keep')}
            </button>
          </div>
        </div>
      )}

      {action.error !== null && <ErrorAlert className="mt-3">{action.error}</ErrorAlert>}
    </article>
  )
}
