import { useLocale, useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { seriesCoverInput } from '@/lib/cover-art'
import { formatDate } from '@/lib/date'
import { asLocale } from '@/lib/format'
import type { SeriesSummary } from '@/lib/types'
import { BandHeading } from './BandHeading'
import { CoverArt } from './CoverArt'
import { HOME_HEAD_SPLIT } from './reader/reader-layout'
import { TITLE_LINK, TITLE_TOUCH } from './SectionHeading'
import { seriesPath } from './SeriesEntry'

/** The most sheets drawn behind a cover: a series of twelve is a thick stack, not twelve lines. */
const MAX_SHEETS = 4

/** Offsets of the sheets behind the cover, 5px right and up each; written out so Tailwind sees them. */
const SHEETS = [
  'translate-x-[5px] -translate-y-[5px]',
  'translate-x-[10px] -translate-y-[10px]',
  'translate-x-[15px] -translate-y-[15px]',
  'translate-x-[20px] -translate-y-[20px]',
]

/** A series as a stack of paper: its cover on top and one sheet for each further part. The text beside it says the number. */
function Stack({ series, large }: { series: SeriesSummary; large: boolean }) {
  const t = useTranslations('Site.listing')
  const locale = asLocale(useLocale())
  const updated = formatDate(series.latestPublishedAt, 'long', locale)
  const sheets = Math.min(Math.max(series.postCount - 1, 0), MAX_SHEETS)
  return (
    <article className="flex min-w-0 items-start gap-8 lg:max-xl:gap-7">
      <div
        aria-hidden="true"
        className={`relative mt-5 aspect-square w-[5.5rem] shrink-0 ${large ? 'sm:w-44' : 'sm:w-28 lg:max-xl:w-20'}`}
      >
        {SHEETS.slice(0, sheets)
          .reverse()
          .map((offset) => (
            <span
              key={offset}
              data-sheet=""
              className={`absolute inset-0 rounded-sm border border-neutral-300 bg-white dark:border-neutral-700 dark:bg-neutral-950 ${offset}`}
            />
          ))}
        <span className="absolute inset-0 overflow-hidden rounded-sm border border-neutral-300 dark:border-neutral-700">
          <CoverArt input={seriesCoverInput(series)} />
        </span>
      </div>
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <h3
          className={`font-display ${large ? 'text-[1.375rem] leading-[1.3] font-semibold' : 'text-lg leading-[1.4] font-medium'}`}
        >
          <Link href={seriesPath(series.slug)} className={`${TITLE_LINK} ${TITLE_TOUCH}`}>
            {series.title}
          </Link>
        </h3>
        {series.description ? (
          <p className="mt-1.5 line-clamp-3 max-w-[36rem] text-neutral-700 dark:text-neutral-300">{series.description}</p>
        ) : null}
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-neutral-600 dark:text-neutral-400">
          <span>{t('seriesMeta.parts', { count: series.postCount })}</span>
          <span>{t('seriesMeta.readingMinutes', { minutes: series.readingMinutes })}</span>
          {updated ? (
            <span>
              {t.rich('seriesMeta.updated', {
                date: updated,
                time: (chunks) => <time dateTime={series.latestPublishedAt}>{chunks}</time>,
              })}
            </span>
          ) : null}
        </p>
      </div>
    </article>
  )
}

/**
 * The series of the home page. Three share a row, two take half each, and one stands right of the heading, so no number of series
 * leaves a hole. With none the section renders nothing.
 */
export function SeriesStack({ series }: { series: readonly SeriesSummary[] }) {
  const t = useTranslations('Site.home')
  if (series.length === 0) return null
  const single = series.length === 1
  const columns = single ? '' : series.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3'
  return (
    <section aria-labelledby="series" className={single ? HOME_HEAD_SPLIT : undefined}>
      <BandHeading
        id="series"
        title={t('seriesTitle')}
        lead={t('seriesLead')}
        actions={[{ href: '/series', label: t('allSeries') }]}
      />
      <ul className={`grid gap-x-10 gap-y-8 ${single ? '' : 'mt-6'} ${columns}`.trim()}>
        {series.map((entry, index) => (
          <li
            key={entry.id}
            className={`min-w-0 ${series.length % 2 === 1 && index === series.length - 1 && !single ? 'md:max-lg:col-span-2' : ''}`.trim()}
          >
            <Stack series={entry} large={single} />
          </li>
        ))}
      </ul>
    </section>
  )
}
