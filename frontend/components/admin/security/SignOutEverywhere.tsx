'use client'

import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { clearClientSessionData } from '@/lib/client-session-data'
import { postMfa } from '@/lib/mfa-client'
import { ErrorAlert } from '../primitives'
import { button, CONFIRM_PANEL, H2, SECTION_DESC } from '../ui'
import { useKeepFocus } from '../useKeepFocus'
import { ENDPOINTS } from './endpoints'

/**
 * "Sign out everywhere": ends every session of the account, this one included, through the existing `revoke-all` (lib/admin-security-bff.ts
 * clears the cookies). One meaning only: no "everywhere else" variant. It asks first, in place, because it ends the session that is
 * pressing the button; it needs no recent sign-in (ending sessions is never the dangerous direction).
 *
 * The question opens with the focus on Cancel; Cancel and Escape give it back to the button that asked.
 *
 * Like the Sign out button, it empties what the browser keeps for the writer (the editor's drafts, recent searches; they follow the
 * writer, not the machine) and goes to the sign-in.
 */
export default function SignOutEverywhere() {
  const t = useTranslations('Admin.security')
  const router = useRouter()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const keepFocus = useKeepFocus(busy)
  const [error, setError] = useState<string | null>(null)

  const askButton = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  // Whichever of the two appears takes the focus of the one that went away; not on the first render.
  const wasAsking = useRef(false)
  useEffect(() => {
    if (asking === wasAsking.current) return
    wasAsking.current = asking
    ;(asking ? cancelButton : askButton).current?.focus()
  }, [asking])

  async function confirm() {
    setError(null)
    keepFocus()
    setBusy(true)
    const reply = await postMfa(ENDPOINTS.signOutEverywhere, {})
    if (!reply.ok) {
      setBusy(false)
      setError(reply.error ?? t('errors.unreachable'))
      return
    }
    clearClientSessionData()
    router.replace(typeof reply.body.next === 'string' ? reply.body.next : '/admin/login')
  }

  return (
    <section aria-labelledby="security-sign-out">
      <h2 id="security-sign-out" className={H2}>
        {t('signOutEverywhere')}
      </h2>
      <p className={SECTION_DESC}>{t('signOutLead')}</p>
      {error !== null && <ErrorAlert className="mt-4">{error}</ErrorAlert>}
      {asking ? (
        <div
          role="group"
          aria-label={t('signOutConfirm')}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !busy) setAsking(false)
          }}
          className={`mt-4 ${CONFIRM_PANEL}`}
        >
          <p className="text-sm font-semibold text-red-900">{t('signOutConfirm')}</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={confirm} className={button('dangerSolid', 'sm')}>
              {busy ? t('working') : t('signOutEverywhere')}
            </button>
            <button
              ref={cancelButton}
              type="button"
              disabled={busy}
              onClick={() => setAsking(false)}
              className={button('secondary', 'sm')}
            >
              {t('cancel')}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4">
          <button ref={askButton} type="button" onClick={() => setAsking(true)} className={button('danger')}>
            {t('signOutEverywhere')}
          </button>
        </div>
      )}
    </section>
  )
}
