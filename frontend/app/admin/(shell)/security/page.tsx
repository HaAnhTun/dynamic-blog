import { getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/admin/primitives'
import SecurityPanel from '@/components/admin/security/SecurityPanel'
import SessionsSection from '@/components/admin/security/SessionsSection'
import { PAGE } from '@/components/admin/ui'
import { SessionExpiredError, getMfaStatus, listMySessions } from '@/lib/admin-api'
import { adminRole } from '@/lib/admin-role'
import type { MfaStatus, Session } from '@/lib/types'
import { endOwnSession } from './actions'

export async function generateMetadata() {
  const t = await getTranslations('Admin.security')
  return { title: t('title') }
}

/**
 * Security (/admin/security): the signed-in account's two-step verification, password and sessions, for ADMIN and AUTHOR (the shell
 * layout already refuses every other role). The status and the sessions come from the backend (`GET /me/mfa`, `GET /auth/sessions`);
 * every change of the account goes through the route handlers next to this page, because it may hand back a new session that only a
 * route handler can put into the cookies. Ending another session hands back nothing and is a Server Action (actions.ts).
 * The role is read from the token for drawing only (the administrator has no "Turn off"); the backend is where the rules are enforced.
 */
export default async function SecurityPage() {
  const t = await getTranslations('Admin.security')
  let status: MfaStatus
  let sessions: Session[]
  try {
    ;[status, sessions] = await Promise.all([getMfaStatus(), listMySessions()])
  } catch (error) {
    // Like every admin page: a dead session goes to the sign-in; any other failure is the shell's error page ("Try again").
    if (error instanceof SessionExpiredError) redirect('/admin/login')
    throw error
  }
  const role = await adminRole()

  return (
    <div className={PAGE}>
      <PageHeader title={t('title')} description={t('lead')} />
      <SecurityPanel status={status} role={role}>
        <SessionsSection sessions={sessions} onEnd={endOwnSession} />
      </SecurityPanel>
    </div>
  )
}
