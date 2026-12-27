import Link from 'next/link'
import { redirect } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import AdminOnly from '@/components/admin/AdminOnly'
import { EmptyState, ErrorAlert, PageHeader, ToneBadge } from '@/components/admin/primitives'
import { StatList } from '@/components/admin/StatList'
import {
  FOCUS_RING,
  H2,
  META,
  PAGE,
  SECTION_DESC,
  STATUS_TEXT,
  TABLE_HEAD,
  TABLE_HEAD_CELL,
  TABLE_ROW,
} from '@/components/admin/ui'
import { adminErrorMessage } from '@/lib/admin-action'
import { SessionExpiredError, getHeldNewsletterIssues, getNewsletterStats } from '@/lib/admin-api'
import { adminRole } from '@/lib/admin-role'
import { ApiError } from '@/lib/api'
import { formatDate } from '@/lib/date'
import { asLocale, numberFormat } from '@/lib/format'
import type { HeldNewsletterIssue, NewsletterIssue, NewsletterStats } from '@/lib/types'
import { discardHeldIssue, releaseHeldIssue } from './actions'
import HeldNewsletterIssues from './HeldNewsletterIssues'

/*
 * Newsletter page, ADMIN only: the newsletters waiting for approval (a post an author published for the first time is not sent
 * until an administrator releases it), subscribers by status, the bounce-suppression row count, the latest sends by post, and
 * failures by code. Counts only: no page lists addresses.
 */

/** Status of one send (`Admin.newsletter.issueStatus.<code>`); a code not listed here is shown verbatim. */
const ISSUE_STATUSES: readonly string[] = ['PENDING', 'EXPANDED', 'HELD', 'DISCARDED']

/** Safe failure code the worker writes, never the provider's message (`Admin.newsletter.failureReason.<code>`); a code not listed here is shown verbatim. */
const FAILURE_REASONS: readonly string[] = [
  'CONNECTION_FAILED',
  'TIMEOUT',
  'AUTH_FAILED',
  'REJECTED',
  'INVALID_ADDRESS',
  'SUPPRESSED',
  'UNKNOWN',
]

/** The four delivery counters of a send; labels are `Admin.newsletter.delivery.<key>`. */
const DELIVERY_COUNTS = ['sent', 'retrying', 'dead', 'pending'] as const

/** The mark of a send: filled once it went out to the subscribers. */
const ISSUE_MARK: Record<string, { tone: string; hollow: boolean }> = {
  EXPANDED: { tone: 'text-emerald-700', hollow: false },
  PENDING: { tone: 'text-amber-700', hollow: true },
  HELD: { tone: 'text-amber-700', hollow: true },
  DISCARDED: { tone: 'text-neutral-500', hollow: true },
}

/** A zero is nothing to look at: the numbers that are not stand out. */
const dim = (count: number) => (count === 0 ? 'text-neutral-500' : 'text-neutral-900')

/** How many held newsletters the backend lists (`GET /api/v1/admin/newsletter/held`): as many shown means there may be more. */
const HELD_LIST_LIMIT = 100

function Subscribers({ stats }: { stats: NewsletterStats }) {
  const locale = asLocale(useLocale())
  const t = useTranslations('Admin.newsletter.subscribers')
  const items = [
    { key: 'confirmed', value: stats.subscribers.confirmed },
    { key: 'pending', value: stats.subscribers.pending },
    { key: 'suppressed', value: stats.suppressed },
  ] as const
  return (
    <StatList
      className="mt-3"
      stats={items.map(({ key, value }) => ({ label: t(`${key}.label`), value: numberFormat(locale).format(value) }))}
    />
  )
}

function IssueStatus({ status }: { status: string }) {
  const t = useTranslations('Admin.newsletter.issues')
  const mark = ISSUE_MARK[status] ?? { tone: 'text-neutral-600', hollow: false }
  return <ToneBadge label={ISSUE_STATUSES.includes(status) ? t(`issueStatus.${status}`) : status} {...mark} />
}

function Issues({ issues }: { issues: NewsletterIssue[] }) {
  const locale = asLocale(useLocale())
  const t = useTranslations('Admin.newsletter.issues')
  return (
    <table className="mt-3 w-full table-fixed border-collapse text-left text-sm">
      <caption className="sr-only">{t('caption')}</caption>
      <thead className={TABLE_HEAD}>
        <tr>
          {/* Below md only the post column remains; date, status and the four numbers wrap to a second line under the title. */}
          <th scope="col" className={`${TABLE_HEAD_CELL} pr-4`}>
            {t('post')}
          </th>
          <th scope="col" className={`${TABLE_HEAD_CELL} hidden w-31 pr-4 md:table-cell`}>
            {t('created')}
          </th>
          <th scope="col" className={`${TABLE_HEAD_CELL} hidden w-36 pr-4 md:table-cell`}>
            {t('status')}
          </th>
          {DELIVERY_COUNTS.map((key) => (
            <th key={key} scope="col" className={`${TABLE_HEAD_CELL} hidden w-24 pl-2 md:table-cell`}>
              <span className="block text-right">{t(`delivery.${key}`)}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {issues.map((issue) => {
          const created = formatDate(issue.createdAt, 'medium', locale)
          return (
            <tr key={issue.postId} className={TABLE_ROW}>
              <td className="py-3 pr-4 md:py-2.5">
                <Link
                  href={`/admin/posts/${encodeURIComponent(issue.postId)}/edit`}
                  className={`rounded-sm font-semibold text-neutral-900 break-words hover:underline hover:underline-offset-4 pointer-coarse:-my-3 pointer-coarse:inline-block pointer-coarse:py-3 ${FOCUS_RING}`}
                >
                  {issue.title}
                </Link>
                <div className="md:hidden">
                  <p className={`${META} flex flex-wrap gap-x-3.5`}>
                    <IssueStatus status={issue.status} />
                    {created !== null && <span>{created}</span>}
                  </p>
                  <p className={`${META} mt-1 grid max-w-xs grid-cols-2 gap-x-4 tabular-nums`}>
                    {DELIVERY_COUNTS.map((key) => (
                      <span key={key} className={dim(issue[key])}>
                        {t(`deliveryCount.${key}`, { count: issue[key] })}
                      </span>
                    ))}
                  </p>
                </div>
              </td>
              <td className="hidden py-2.5 pr-4 whitespace-nowrap text-neutral-700 md:table-cell">
                {created !== null && <time dateTime={issue.createdAt}>{created}</time>}
              </td>
              <td className="hidden py-2.5 pr-4 md:table-cell">
                <IssueStatus status={issue.status} />
              </td>
              {DELIVERY_COUNTS.map((key) => (
                <td key={key} className={`hidden py-2.5 pl-2 text-right tabular-nums md:table-cell ${dim(issue[key])}`}>
                  {numberFormat(locale).format(issue[key])}
                </td>
              ))}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function Failures({ failures }: { failures: NewsletterStats['failures'] }) {
  const locale = asLocale(useLocale())
  const t = useTranslations('Admin.newsletter.failures')
  return (
    <table className="mt-3 w-full max-w-xl table-fixed border-collapse text-left text-sm">
      <caption className="sr-only">{t('caption')}</caption>
      <thead className={TABLE_HEAD}>
        <tr>
          <th scope="col" className={`${TABLE_HEAD_CELL} pr-4`}>
            {t('error')}
          </th>
          <th scope="col" className={`${TABLE_HEAD_CELL} w-24`}>
            <span className="block text-right">{t('emails')}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {failures.map(({ reason, count }) => (
          <tr key={reason} className={TABLE_ROW}>
            <td className="py-2.5 pr-4">
              {FAILURE_REASONS.includes(reason) && <span className="block text-neutral-900">{t(`reason.${reason}`)}</span>}
              <code className="font-mono text-[13px] break-all text-neutral-600">{reason}</code>
            </td>
            <td className="py-2.5 text-right text-neutral-700 tabular-nums">{numberFormat(locale).format(count)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default async function AdminNewsletterPage() {
  const t = await getTranslations('Admin.newsletter')
  // Before any backend call: AUTHOR (or a stray token) sees the "admin only" page, nothing else.
  if ((await adminRole()) !== 'ADMIN') return <AdminOnly title={t('title')} />

  let stats: NewsletterStats | null = null
  let held: HeldNewsletterIssue[] = []
  let loadError: string | null = null
  try {
    ;[stats, held] = await Promise.all([getNewsletterStats(), getHeldNewsletterIssues()])
  } catch (error) {
    // Like the Author applications page: session expired → login; 403 → no longer ADMIN; other 4xx → local message; anything else error.tsx.
    if (error instanceof SessionExpiredError) redirect('/admin/login')
    if (error instanceof ApiError && error.status === 403) return <AdminOnly title={t('title')} />
    if (error instanceof ApiError && error.status < 500)
      loadError = adminErrorMessage(error, await getTranslations('Errors.admin'))
    else throw error
  }

  return (
    <div className={PAGE}>
      <PageHeader
        title={t('title')}
        description={t('description')}
        help={
          <>
            <p>{t('help')}</p>
            <p>{t('held.help')}</p>
            <p>{t.rich('transport', { code: (chunks) => <code className="font-mono text-[13px]">{chunks}</code> })}</p>
            <dl className="space-y-1">
              {(['confirmed', 'pending', 'suppressed'] as const).map((key) => (
                <div key={key}>
                  <dt className="inline font-medium text-neutral-900">{t(`subscribers.${key}.label`)}:</dt>{' '}
                  <dd className="inline">{t(`subscribers.${key}.hint`)}</dd>
                </div>
              ))}
            </dl>
          </>
        }
      />

      {stats === null ? (
        <ErrorAlert>{loadError}</ErrorAlert>
      ) : (
        <>
          {held.length > 0 && (
            <section aria-labelledby="cho-duyet" className="mb-9">
              <h2 id="cho-duyet" className={H2}>
                {t('held.title')}
              </h2>
              <p className={SECTION_DESC}>{t('held.description')}</p>
              <HeldNewsletterIssues issues={held} onRelease={releaseHeldIssue} onDiscard={discardHeldIssue} />
              {held.length >= HELD_LIST_LIMIT && (
                <p className={`mt-3 ${STATUS_TEXT}`}>{t('held.more', { count: held.length })}</p>
              )}
            </section>
          )}

          <section aria-labelledby="nguoi-dang-ky">
            <h2 id="nguoi-dang-ky" className={H2}>
              {t('subscribers.title')}
            </h2>
            <Subscribers stats={stats} />
          </section>

          <section aria-labelledby="lan-gui" className="mt-9">
            <h2 id="lan-gui" className={H2}>
              {t('issues.title')}
            </h2>
            <p className={SECTION_DESC}>{t('issues.description')}</p>
            {stats.issues.length === 0 ? (
              <div>
                <EmptyState title={t('issues.emptyTitle')}>{t('issues.emptyBody')}</EmptyState>
              </div>
            ) : (
              <Issues issues={stats.issues} />
            )}
          </section>

          <section aria-labelledby="loi-gui" className="mt-9">
            <h2 id="loi-gui" className={H2}>
              {t('failures.title')}
            </h2>
            <p className={SECTION_DESC}>{t('failures.description')}</p>
            {stats.failures.length === 0 ? (
              <p className={`mt-3 ${STATUS_TEXT}`}>{t('failures.none')}</p>
            ) : (
              <Failures failures={stats.failures} />
            )}
          </section>
        </>
      )}
    </div>
  )
}
