import { useTranslations } from 'next-intl'
import type { Timeline as TimelineContent } from '@/lib/site-content-types'
import { BandHeading } from './BandHeading'
import { HOME_HEAD_SPLIT } from './reader/reader-layout'
import { EntryLogo, HighlightList, OrgName, TechPills, textOf } from './entry-parts'

/**
 * The journey: an ordered list (the owner chose the order) on one vertical line. A filled node is an experience, an outlined one an
 * education; the word is next to it, so the node is only a hint for the eye.
 *
 * `org`, `period` and the other optional facts may be absent, and an absent fact renders as nothing: no "N/A", no separator and no
 * empty element holding a margin open. A date is never invented.
 *
 * `columns={2}` when the journey has the width of the page: the entries run down the first column and on into the second. Each entry
 * draws its own piece of the line, so the line is right in both columns. In one column the entries share the spare height, so the
 * journey ends level with the photos beside it.
 */
export function Timeline({ data, columns = 1 }: { data: TimelineContent; columns?: 1 | 2 }) {
  const t = useTranslations('Site.home.timeline')
  // One entry in a full-width band stands right of the heading, not at the left of an empty half.
  const alone = columns === 2 && data.entries.length === 1
  return (
    <section aria-labelledby="chang-duong" className={alone ? HOME_HEAD_SPLIT : 'flex min-w-0 flex-col'}>
      {/* `experienceSummary` is the lead: the content's answer to "how much experience", in prose. */}
      <BandHeading id="chang-duong" title={t('title')} lead={textOf(data.experienceSummary)} />

      {data.entries.length > 0 ? (
        <ol className={alone ? undefined : `mt-7 ${columns === 2 ? 'lg:columns-2 lg:gap-x-16' : 'flex grow flex-col'}`}>
          {data.entries.map((entry, index) => {
            const org = textOf(entry.org)
            const period = textOf(entry.period)
            const summary = textOf(entry.summary)
            const places = [entry.location, entry.department].map(textOf).filter((place) => place !== '')
            return (
              <li
                key={`${index}-${entry.kind}-${entry.title}`}
                className="relative grow break-inside-avoid content-start ps-7 pb-9 before:absolute before:start-[0.25rem] before:top-2 before:-bottom-2 before:w-0.5 before:bg-neutral-300 last:grow-0 last:pb-0 last:before:bottom-0 md:grid md:grid-cols-[8.5rem_minmax(0,1fr)] md:gap-x-6 dark:before:bg-neutral-700"
              >
                <span
                  aria-hidden="true"
                  className={`absolute start-0 top-2 size-2.5 border-2 border-brand ${
                    entry.kind === 'experience' ? 'bg-brand' : 'bg-white dark:bg-neutral-950'
                  }`}
                />
                <p className="flex flex-wrap gap-x-4 pt-0.5 text-sm text-neutral-600 max-md:mb-1 md:block dark:text-neutral-400">
                  {/* The message keys are the two `kind` values. */}
                  <span className="md:block">{t(entry.kind)}</span>
                  {period !== '' ? <span className="md:block">{period}</span> : null}
                </p>
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-display text-lg leading-[1.4] font-medium [overflow-wrap:anywhere]">{entry.title}</h3>
                      {org !== '' ? (
                        <p className="mt-0.5 text-[0.9375rem] text-neutral-700 dark:text-neutral-300">
                          <OrgName name={org} url={entry.url} />
                        </p>
                      ) : null}
                      {places.length > 0 ? (
                        <p className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-neutral-600 dark:text-neutral-400">
                          {places.map((place, at) => (
                            <span key={at}>{place}</span>
                          ))}
                        </p>
                      ) : null}
                    </div>
                    <EntryLogo src={entry.logo} className="h-9 w-9" />
                  </div>
                  {summary !== '' ? (
                    <p className="mt-2 max-w-2xl [overflow-wrap:anywhere] text-neutral-700 dark:text-neutral-300">{summary}</p>
                  ) : null}
                  <HighlightList items={entry.highlights} className="mt-3" collapse />
                  <TechPills items={entry.tech} className="mt-3" />
                </div>
              </li>
            )
          })}
        </ol>
      ) : null}
    </section>
  )
}
