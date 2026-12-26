'use client'

import { useTranslations } from 'next-intl'
import { type Ref, useEffect, useId, useRef, useState } from 'react'
import type { AdminUser } from '@/lib/types'
import { confirmsAccount } from './confirm-account'
import { ErrorAlert } from './primitives'
import { button, INPUT, LABEL } from './ui'

/**
 * The confirmation step under a UserTable row that removes the personal data of a reader account: it says what goes and what stays,
 * that there is no way back, and asks to retype the login (the display name when there is none), like a role change.
 */
export function AnonymisePanel({
  ref,
  user,
  handle,
  pending,
  error,
  onConfirm,
  onCancel,
}: {
  /** The outermost frame: the row asks it whether focus is still inside (focusStayedIn). */
  ref?: Ref<HTMLDivElement>
  user: AdminUser
  /** "@login", or the display name when there is none: how the table refers to this person. */
  handle: string
  pending: boolean
  error: string | null
  onConfirm: () => void
  onCancel: () => void
}) {
  const t = useTranslations('Admin.users.table')
  const tRole = useTranslations('Admin.users.roleChange')
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [typed, setTyped] = useState('')

  useEffect(() => {
    input.current?.focus()
  }, [])

  const promptId = `${id}-prompt`
  const inputId = `${id}-confirm`
  const ready = confirmsAccount(typed, user)

  return (
    <div
      ref={ref}
      role="group"
      aria-labelledby={promptId}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        onCancel()
      }}
      className="rounded-lg border border-red-200 bg-red-50/60 p-4"
    >
      <p id={promptId} className="text-[13px] leading-5 text-red-900">
        {t.rich('anonymiseConfirm', {
          handle,
          strong: (chunks) => <strong className="font-semibold">{chunks}</strong>,
          bdi: (chunks) => <bdi>{chunks}</bdi>,
        })}
        {/* Nothing ties a new sign-in to the old row, so erasing a suspended account forgets the suspension. */}
        {user.status === 'SUSPENDED' && ` ${t('anonymiseSuspended')}`}
      </p>
      <form
        className="mt-3 space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (ready && !pending) onConfirm()
        }}
      >
        <div>
          <label htmlFor={inputId} className={LABEL}>
            {tRole.rich(user.githubLogin !== null ? 'confirmLogin' : 'confirmName', {
              handle,
              b: (chunks) => <bdi className="font-semibold">{chunks}</bdi>,
            })}
          </label>
          <input
            ref={input}
            id={inputId}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            readOnly={pending}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={`${INPUT} sm:max-w-xs`}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            aria-disabled={!ready || pending || undefined}
            className={button('dangerSolid', 'sm', 'aria-disabled:cursor-not-allowed aria-disabled:opacity-60')}
          >
            {pending ? t('anonymising') : t('anonymiseSubmit')}
          </button>
          <button
            type="button"
            aria-disabled={pending || undefined}
            onClick={onCancel}
            className={button('secondary', 'sm', 'aria-disabled:cursor-wait aria-disabled:opacity-60')}
          >
            {t('cancel')}
          </button>
        </div>
      </form>
      {error !== null && <ErrorAlert className="mt-3">{error}</ErrorAlert>}
    </div>
  )
}
