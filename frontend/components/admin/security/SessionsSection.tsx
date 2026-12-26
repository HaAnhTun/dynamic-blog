'use client'

import { useTranslations } from 'next-intl'
import type { Session } from '@/lib/types'
import { type EndSessionOutcome, SessionList } from '../SessionList'
import { CARD, H2, SECTION_DESC } from '../ui'

/** "Sessions": where this account is signed in now, with a way to end each one that is not this browser. */
export default function SessionsSection({
  sessions,
  onEnd,
}: {
  sessions: Session[]
  onEnd: (sessionId: string) => Promise<EndSessionOutcome>
}) {
  const t = useTranslations('Admin.security')
  return (
    <section aria-labelledby="security-sessions" className={`${CARD} p-5 sm:p-6`}>
      <h2 id="security-sessions" className={H2}>
        {t('sessionsTitle')}
      </h2>
      <p className={SECTION_DESC}>{t('sessionsLead')}</p>
      <div className="mt-3">
        <SessionList sessions={sessions} onEnd={onEnd} />
      </div>
    </section>
  )
}
