import type { Now } from '@/lib/site-content-types'
import { Link } from '@/i18n/navigation'
import { BAND_LINK } from './BandHeading'
import type { Locale } from '@/i18n/config'
import { formatDate } from '@/lib/date'
import { useLocale, useTranslations } from 'next-intl'
import { asLocale } from '@/lib/format'

/**
 * `lastUpdated` is a plain 'YYYY-MM-DD' string in the content file, and this section is
 * the one part of the site that is EXPECTED to go stale — so the date is rendered rather
 * than hidden, and a reader can judge the list's age for themselves.
 *
 * `timeZone: 'UTC'` is not decoration. '2026-10-04' parses as UTC midnight; formatted in
 * a zone west of UTC it is the 3rd. The suite pins TZ to Asia/Ho_Chi_Minh for exactly
 * this class of bug, and lib/date.ts makes the same call for every post date.
 *
 * The NaN branch exists because `Intl.DateTimeFormat.format` THROWS a RangeError on an
 * invalid date rather than returning a placeholder, which would take the whole homepage
 * down over a typo in a content file. Falling back to the raw string shows the author
 * what they typed, which is also the fastest way for them to spot it.
 */
function formatUpdated(lastUpdated: string, locale: Locale): string {
  // Falls back to the raw string rather than to nothing: this value comes from a content
  // file an author edits by hand, and showing them what they typed is the fastest way to
  // spot a typo. formatDate returns null for an unparseable value, which is the right
  // answer for an API timestamp and the wrong one here.
  return formatDate(lastUpdated, 'long', locale) ?? lastUpdated
}

/**
 * What the owner is busy with, on a tinted card. The card takes the height its cell gives it and keeps the date at the bottom, so it
 * ends level with the column beside it.
 */
export function NowSection({ data }: { data: Now }) {
  const locale = asLocale(useLocale())
  const t = useTranslations('Site.home.now')
  return (
    <section
      aria-labelledby="hien-tai"
      className="flex h-full flex-col rounded-card bg-neutral-100 p-5 [overflow-wrap:anywhere] sm:p-7 dark:bg-neutral-900"
    >
      <h2 id="hien-tai" className="font-display text-[1.375rem] leading-[1.3] font-semibold tracking-[-0.02em]">
        {t('title')}
      </h2>
      <p className="mt-2 text-neutral-700 dark:text-neutral-300">{data.intro}</p>
      {data.items.length > 0 ? (
        <ul className="mt-5 space-y-3.5">
          {data.items.map((item) => (
            <li
              key={item.text}
              className="relative ps-5 before:absolute before:start-0 before:top-[0.55rem] before:size-2 before:bg-neutral-900 dark:before:bg-neutral-100"
            >
              {item.text}
              {/* Evidence, only when there is any: "learning X" is a claim, a link to something written about X can be checked. An
                  item without it gets no filler link. */}
              {item.evidence ? (
                <span className="block">
                  <Link href={item.evidence.href} className={BAND_LINK}>
                    {item.evidence.label}
                  </Link>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-auto pt-6 text-sm text-neutral-600 dark:text-neutral-400">
        {/* dateTime carries the machine-readable value even when the visible text is a
            fallback, so the markup stays honest in both branches. */}
        <span className="inline-block first-letter:uppercase">
          {t.rich('updated', {
            date: formatUpdated(data.lastUpdated, locale),
            time: (chunks) => <time dateTime={data.lastUpdated}>{chunks}</time>,
          })}
        </span>
      </p>
    </section>
  )
}
