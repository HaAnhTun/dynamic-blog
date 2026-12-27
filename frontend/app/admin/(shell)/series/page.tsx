import { getTranslations } from 'next-intl/server'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import AdminOnly from '@/components/admin/AdminOnly'
import { EmptyState, PageHeader, ToneBadge } from '@/components/admin/primitives'
import { LIST, META, PAGE_NARROW, TEXT_LINK } from '@/components/admin/ui'
import { ChevronRightIcon } from '@/components/icons'
import { SessionExpiredError, listAdminSeries } from '@/lib/admin-api'
import { adminRole } from '@/lib/admin-role'
import { ApiError } from '@/lib/api'
import type { Translator } from '@/i18n/translator'
import type { SeriesAdmin } from '@/lib/types'
import { addSeries } from './actions'
import CreateSeries from './CreateSeries'

/** "3 posts · 1 published"; the published count only when it differs from the total, since "2 posts · 2 published" says it twice. */
function countLine(series: SeriesAdmin, t: Translator): string {
  const total = series.posts.length
  if (total === 0) return t('countNone')
  const published = series.posts.filter((post) => post.status === 'PUBLISHED').length
  return published === total ? t('countAll', { total }) : t('countPartlyPublished', { total, published })
}

/**
 * A link covering the whole row: `after:absolute after:inset-0` spreads the click area over the whole <li> (which carries `relative`),
 * so clicking the secondary line or the blank space also reaches the edit page. The focus ring is drawn on that overlay.
 */
const ROW_LINK =
  'block text-sm leading-5 font-semibold text-neutral-900 [overflow-wrap:anywhere] outline-none after:absolute after:inset-0 after:rounded-sm focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 after:outline-brand'

function SeriesRow({ series }: { series: SeriesAdmin }) {
  const t = useTranslations('Admin.series')
  // The public page only shows a series with at least one published post: say so, so nobody
  // looks for a just-created series on /series and thinks it is broken.
  const hidden = !series.posts.some((post) => post.status === 'PUBLISHED')
  return (
    <li className="group relative flex items-center gap-3 py-2 transition-colors duration-150 motion-reduce:transition-none hover:bg-neutral-50">
      <div className="min-w-0 flex-1">
        <Link href={`/admin/series/${encodeURIComponent(series.id)}`} className={ROW_LINK}>
          {/* The spoken name sits entirely in ONE span, the visible name is aria-hidden. Splitting into
              sr-only "Edit series “" + name + sr-only "”" breaks in a real browser: sr-only is
              position:absolute so the span becomes a block, and Chrome (and Playwright) insert whitespace
              around each block, giving "Edit series “ Name ”" (measured with Chrome). */}
          <span className="sr-only">{t('editAria', { title: series.title })}</span>
          <span aria-hidden="true">{series.title}</span>
        </Link>
        <p className={`${META} flex flex-wrap gap-x-3.5`}>
          {/* break-words, not break-all: the slug breaks at hyphens like ordinary text, splitting mid-word
              only when one segment is longer than a whole line. */}
          <span className="min-w-0 font-mono text-xs leading-[18px] break-words">/series/{series.slug}</span>
          <span>{countLine(series, t)}</span>
          {hidden && <ToneBadge label={t('hiddenOnSite')} tone="text-amber-700" hollow />}
        </p>
      </div>
      <ChevronRightIcon className="text-neutral-500 transition-colors duration-150 motion-reduce:transition-none group-hover:text-neutral-900" />
    </li>
  )
}

export default async function SeriesListPage() {
  const t = await getTranslations('Admin.series')
  if ((await adminRole()) !== 'ADMIN') return <AdminOnly title={t('title')} />

  let all: SeriesAdmin[]
  try {
    all = await listAdminSeries()
  } catch (error) {
    // Only an expired session goes to the login page; a 403 sent there is a loop.
    if (error instanceof SessionExpiredError) redirect('/admin/login')
    if (error instanceof ApiError && error.status === 403) return <AdminOnly title={t('title')} />
    throw error
  }

  return (
    <div className={PAGE_NARROW}>
      <PageHeader
        title={t('title')}
        description={t('description')}
        help={
          <p>
            {t.rich('publicNote', {
              link: (chunks) => (
                <Link href="/series" className={TEXT_LINK}>
                  {chunks}
                </Link>
              ),
            })}
          </p>
        }
      />

      <CreateSeries defaultOpen={all.length === 0} onSubmit={addSeries} />

      {all.length === 0 ? (
        <EmptyState title={t('emptyTitle')}>{t('emptyBody')}</EmptyState>
      ) : (
        <ul aria-label={t('listLabel')} className={LIST}>
          {all.map((series) => (
            <SeriesRow key={series.id} series={series} />
          ))}
        </ul>
      )}
    </div>
  )
}
