import Link from 'next/link'
import { redirect } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import NoAccess from '@/components/admin/NoAccess'
import { EmptyState, ErrorAlert, PageHeader, StatusBadge } from '@/components/admin/primitives'
import { StatList } from '@/components/admin/StatList'
import {
  button,
  FOCUS_RING,
  H2,
  INPUT,
  LABEL,
  META,
  PAGE,
  TABLE_HEAD,
  TABLE_HEAD_CELL,
  TABLE_ROW,
  TEXT_LINK,
} from '@/components/admin/ui'
import { adminErrorMessage } from '@/lib/admin-action'
import { SessionExpiredError, getAnalytics } from '@/lib/admin-api'
import { adminRole } from '@/lib/admin-role'
import { ApiError } from '@/lib/api'
import type { Locale } from '@/i18n/config'
import { formatDate } from '@/lib/date'
import { asLocale, numberFormat } from '@/lib/format'
import type { Analytics, AnalyticsSource, AnalyticsTopPost } from '@/lib/types'
import { DailyChart } from './DailyChart'
import { type DateRange, MAX_RANGE_DAYS, parseDateRange } from './range'

/*
 * The Analytics page: views per day, the most read posts and traffic sources over a date range. The table is
 * the main part; the small SVG chart is only for a quick look.
 */

/* The page text by role is `Admin.analytics.copy.<role>`: AUTHOR's figures only cover their own posts (the backend filters in the SQL statement). */

/** The six fixed source groups, in display order (labels: `Admin.analytics.sources.<group>`). An unknown group (added by the backend later) shows verbatim, last. */
const SOURCE_ORDER = ['direct', 'search', 'social', 'github', 'internal', 'other']

/** A zero steps back, so that the days and sources with views stand out. */
const number = (value: number) => (value === 0 ? 'text-neutral-500' : 'text-neutral-900')

function dayText(day: string, locale: Locale): string {
  return formatDate(day, 'medium', locale) ?? day
}

function Day({ day }: { day: string }) {
  const locale = asLocale(useLocale())
  return <time dateTime={day}>{dayText(day, locale)}</time>
}

/**
 * A GET form like the other admin filters: the result is a pasteable URL. `key` is the range being viewed: Next keeps the React tree when
 * only searchParams change (the "Last 30 days" link), and an already drawn `defaultValue` field keeps its old value.
 */
function RangeForm({
  from,
  to,
  error,
  custom,
  data,
}: {
  from: string
  to: string
  error: DateRange['error']
  custom: boolean
  /** The report on screen, or null: its range is said beside the fields. */
  data: Analytics | null
}) {
  const t = useTranslations('Admin.analytics')
  const invalid = (field: 'from' | 'to') => (error?.fields.includes(field) ? true : undefined)
  const describedBy = error === null ? undefined : 'analytics-range-error'
  // `basis-36`: below sm the two fields share one row and the button wraps to the next one. With less room the calendar icon covers the year
  // (the text is 16px on a phone); at 320px each field has its own row.
  const field = 'min-w-0 flex-1 basis-36 sm:flex-none'
  return (
    <form
      key={`${from}|${to}`}
      action="/admin/analytics"
      method="get"
      aria-label={t('range.label')}
      className="flex flex-wrap items-end gap-x-2 gap-y-3"
    >
      <div className={field}>
        <label htmlFor="analytics-from" className={LABEL}>
          {t('range.from')}
        </label>
        <input
          id="analytics-from"
          type="date"
          name="from"
          defaultValue={from}
          aria-invalid={invalid('from')}
          aria-describedby={describedBy}
          className={`${INPUT} sm:w-44`}
        />
      </div>
      <div className={field}>
        <label htmlFor="analytics-to" className={LABEL}>
          {t('range.to')}
        </label>
        <input
          id="analytics-to"
          type="date"
          name="to"
          defaultValue={to}
          aria-invalid={invalid('to')}
          aria-describedby={describedBy}
          className={`${INPUT} sm:w-44`}
        />
      </div>
      <div className="flex items-center gap-4">
        <button type="submit" className={button('secondary')}>
          {t('range.submit')}
        </button>
        {custom && (
          <Link href="/admin/analytics" className={`${TEXT_LINK} text-sm`}>
            {t('range.last30')}
          </Link>
        )}
      </div>
      {data !== null && (
        <p className={`${META} sm:ml-2 sm:flex sm:min-h-9 sm:items-center pointer-coarse:min-h-11`}>
          <span>
            {t.rich('report.range', {
              from: () => <Day day={data.from} />,
              to: () => <Day day={data.to} />,
              timeZone: data.timeZone,
            })}
          </span>
        </p>
      )}
      {error !== null && (
        <div id="analytics-range-error" className="w-full">
          <ErrorAlert>{t(error.message, { days: MAX_RANGE_DAYS })}</ErrorAlert>
        </div>
      )}
    </form>
  )
}

/** Every day of the range (up to 366 rows), so it scrolls in its own frame; the frame takes focus to scroll by keyboard. */
function DailyTable({ data }: { data: Analytics }) {
  const locale = asLocale(useLocale())
  const t = useTranslations('Admin.analytics.daily')
  // The line under a sticky cell is a shadow: a border of a collapsed table scrolls away with the rows.
  const head = `${TABLE_HEAD_CELL} sticky top-0 bg-white px-3 shadow-[inset_0_-1px_0_var(--color-neutral-300)]`
  return (
    <div
      role="region"
      aria-label={t('tableLabel')}
      tabIndex={0}
      className={`max-h-72 overflow-auto rounded-lg border border-neutral-200 ${FOCUS_RING}`}
    >
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{t('caption', { from: dayText(data.from, locale), to: dayText(data.to, locale) })}</caption>
        <thead>
          <tr>
            <th scope="col" className={head}>
              {t('day')}
            </th>
            <th scope="col" className={`${head} text-right`}>
              {t('views')}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-200">
          {data.daily.map((row) => (
            <tr key={row.day}>
              <th scope="row" className="px-3 py-1.5 font-normal text-neutral-700">
                <Day day={row.day} />
              </th>
              <td className={`px-3 py-1.5 text-right tabular-nums ${number(row.views)}`}>
                {/* Before `since` the backend returns 0, but that day was not measured yet: do not print a made-up 0. */}
                {data.since !== null && row.day < data.since ? (
                  <>
                    <span aria-hidden="true">—</span>
                    <span className="sr-only">{t('noData')}</span>
                  </>
                ) : (
                  numberFormat(locale).format(row.views)
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TopPosts({ posts }: { posts: AnalyticsTopPost[] }) {
  const locale = asLocale(useLocale())
  const t = useTranslations('Admin.analytics.top')
  if (posts.length === 0) return <p className={`mt-3 ${META}`}>{t('empty')}</p>
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{t('caption')}</caption>
        <thead className={TABLE_HEAD}>
          <tr>
            <th scope="col" className={`${TABLE_HEAD_CELL} pr-4`}>
              {t('post')}
            </th>
            <th scope="col" className={`${TABLE_HEAD_CELL} hidden w-28 pr-4 sm:table-cell`}>
              {t('status')}
            </th>
            <th scope="col" className={`${TABLE_HEAD_CELL} w-20 text-right`}>
              {t('views')}
            </th>
          </tr>
        </thead>
        <tbody>
          {posts.map((post) => (
            <tr key={post.id} className={TABLE_ROW}>
              <td className="py-2 pr-4">
                <Link
                  href={`/admin/posts/${encodeURIComponent(post.id)}/edit`}
                  className={`rounded-sm font-semibold text-neutral-900 pointer-coarse:-my-2 pointer-coarse:inline-block pointer-coarse:py-3 [overflow-wrap:anywhere] hover:underline hover:underline-offset-4 ${FOCUS_RING}`}
                >
                  {post.title}
                </Link>
                {/* The status column exists from sm; below that the status sits under the title. */}
                <div className="sm:hidden">
                  <StatusBadge status={post.status} />
                </div>
              </td>
              <td className="hidden py-2 pr-4 sm:table-cell">
                <StatusBadge status={post.status} />
              </td>
              <td className="py-2 text-right tabular-nums text-neutral-900">{numberFormat(locale).format(post.views)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Sources({ sources }: { sources: AnalyticsSource[] }) {
  const locale = asLocale(useLocale())
  const t = useTranslations('Admin.analytics.sources')
  const total = sources.reduce((sum, row) => sum + row.views, 0)
  const rank = (source: string) => {
    const index = SOURCE_ORDER.indexOf(source)
    return index === -1 ? SOURCE_ORDER.length : index
  }
  const rows = [...sources].sort((a, b) => rank(a.source) - rank(b.source))
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{t('caption')}</caption>
        <thead className={TABLE_HEAD}>
          <tr>
            <th scope="col" className={`${TABLE_HEAD_CELL} pr-4`}>
              {t('source')}
            </th>
            <th scope="col" className={`${TABLE_HEAD_CELL} pr-4 text-right`}>
              {t('views')}
            </th>
            <th scope="col" className={`${TABLE_HEAD_CELL} text-right`}>
              {t('share')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.source} className={TABLE_ROW}>
              <th scope="row" className="py-2 pr-4 font-normal text-neutral-700">
                {SOURCE_ORDER.includes(row.source) ? t(`group.${row.source}`) : row.source}
              </th>
              <td className={`py-2 pr-4 text-right tabular-nums ${number(row.views)}`}>
                {numberFormat(locale).format(row.views)}
              </td>
              <td className={`py-2 text-right tabular-nums ${row.views === 0 ? 'text-neutral-500' : 'text-neutral-600'}`}>
                {total === 0
                  ? '—'
                  : numberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(row.views / total)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** How the views are counted, for "About this page". */
function Note({ since }: { since: string | null }) {
  const t = useTranslations('Admin.analytics.report')
  return (
    <p>
      {t('note')} {since === null ? t('noDaily') : t.rich('dailySince', { day: () => <Day day={since} /> })}
    </p>
  )
}

function Report({ data }: { data: Analytics }) {
  const locale = asLocale(useLocale())
  const t = useTranslations('Admin.analytics.report')
  const tTotals = useTranslations('Admin.analytics.totals')
  const since = data.since
  return (
    <>
      <StatList
        className="mt-6"
        stats={[
          { label: tTotals('inRange'), value: numberFormat(locale).format(data.totals.views) },
          { label: tTotals('allTime'), value: numberFormat(locale).format(data.totals.allTimeViews) },
        ]}
      />

      {data.totals.views === 0 ? (
        <div className="mt-4">
          <EmptyState title={t('emptyTitle')}>
            {since === null ? t('emptyNoDaily') : t('emptySince', { date: dayText(since, locale) })}
          </EmptyState>
        </div>
      ) : (
        <>
          <section aria-labelledby="analytics-daily" className="mt-10">
            <h2 id="analytics-daily" className={H2}>
              {t('byDay')}
            </h2>
            {/* Side by side from lg: in the full width a day and its number are too far apart to read as one row. */}
            <div className="mt-3 grid grid-cols-1 gap-x-14 gap-y-4 lg:grid-cols-[minmax(0,1fr)_16rem] xl:grid-cols-[minmax(0,1fr)_20rem]">
              <DailyChart days={data.daily} since={data.since} />
              <DailyTable data={data} />
            </div>
          </section>
          <div className="mt-10 grid grid-cols-1 gap-x-14 gap-y-10 lg:grid-cols-5">
            <section aria-labelledby="analytics-top" className="min-w-0 lg:col-span-3">
              <h2 id="analytics-top" className={H2}>
                {t('topPosts')}
              </h2>
              <TopPosts posts={data.topPosts} />
            </section>
            <section aria-labelledby="analytics-sources" className="min-w-0 lg:col-span-2">
              <h2 id="analytics-sources" className={H2}>
                {t('sources')}
              </h2>
              <Sources sources={data.sources} />
            </section>
          </div>
        </>
      )}
    </>
  )
}

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const t = await getTranslations('Admin.analytics')
  const params = await searchParams
  const role = (await adminRole()) === 'ADMIN' ? 'admin' : 'author'
  const copy = { title: t(`copy.${role}.title`), lead: t(`copy.${role}.lead`) }
  const range = parseDateRange(params.from, params.to)

  // Invalid date range: a local message next to the form, no backend call with garbage.
  let data: Analytics | null = null
  let loadError: string | null = null
  if (range.error === null) {
    try {
      data = await getAnalytics({ from: range.from || undefined, to: range.to || undefined })
    } catch (error) {
      // Like the Comments page: expired session goes to login; 403 is a token with an old role; other 4xx is a local message, the form
      // stays intact to change the date range; server error or lost connection is rethrown to error.tsx ("Try again").
      if (error instanceof SessionExpiredError) redirect('/admin/login')
      if (error instanceof ApiError && error.status === 403) return <NoAccess title={copy.title} reason="account" />
      if (error instanceof ApiError && error.status < 500)
        loadError = adminErrorMessage(error, await getTranslations('Errors.admin'))
      else throw error
    }
  }

  return (
    <div className={PAGE}>
      <PageHeader title={copy.title} description={copy.lead} help={data === null ? undefined : <Note since={data.since} />} />
      <RangeForm
        from={data?.from ?? range.from}
        to={data?.to ?? range.to}
        error={range.error}
        custom={range.from !== '' || range.to !== ''}
        data={data}
      />
      {loadError !== null && <ErrorAlert className="mt-6">{loadError}</ErrorAlert>}
      {data !== null && <Report data={data} />}
    </div>
  )
}
