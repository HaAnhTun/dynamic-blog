import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { BrandIcon } from '@/components/BrandIcon'
import { headlineStep, type HeadlineStep } from '@/lib/home-layout'
import type { Hero as HeroContent } from '@/lib/site-content-types'
import { githubUrl } from './ContactSection'
import { HOME_HERO } from './reader/reader-layout'
import { FOCUS_RING, TRANSITION } from './SectionHeading'
import { SiteMural } from './SiteMural'

const BUTTON = `inline-flex min-h-11 items-center justify-center gap-2 rounded-md border px-4 sm:px-5 text-[0.9375rem] font-medium ${FOCUS_RING} ${TRANSITION}`
const SOLID =
  'border-neutral-900 bg-neutral-900 text-white hover:border-neutral-700 hover:bg-neutral-700 dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:border-neutral-300 dark:hover:bg-neutral-300'
const OUTLINED = 'border-neutral-500 hover:border-neutral-900 dark:hover:border-neutral-100'

/** Reading first, so it is the filled one. */
const CALLS_TO_ACTION = [
  { href: '/writing', labelKey: 'readPosts', look: SOLID },
  { href: '/about', labelKey: 'about', look: OUTLINED },
] as const

/** The largest size of the headline by its length: a short one is the poster line, a long one still ends beside the mural. */
const HEADLINE_SIZE: Record<HeadlineStep, string> = {
  short: 'text-[clamp(2.125rem,1.2rem+3.7vw,4.5rem)]',
  medium: 'text-[clamp(1.875rem,1.35rem+1.7vw,2.75rem)]',
  long: 'text-[clamp(1.5rem,1.2rem+1.1vw,2rem)]',
}

/**
 * The page's single `<h1>` is the headline, what the author does, not the greeting and not the name: the greeting above it already
 * says the name, and so do the header and the document title.
 *
 * `github` and `seeking` may be null, because the owner may clear either field, and the hero has to look finished without them. The
 * location is only shown together with what is being sought: a line with a city alone answers nothing. No placeholder for either, no
 * "open to work" badge, no GitHub statistics: there is no data behind such a number in this repository.
 *
 * The hero is flush with the header and the frame lines, so it owns its gutter instead of sitting in a Container: `px-4 sm:px-6`,
 * the gutter of the `reader` Container, keeps the text under the logo.
 */
export function Hero({
  hero,
  github,
  seeking,
  location,
}: {
  hero: HeroContent
  github: string | null
  seeking: string | null
  location: string
}) {
  const t = useTranslations('Site.hero')

  // `header` and not `main`: app/layout.tsx owns the document's only <main>. Inside it a <header> is not a banner landmark, so this
  // does not compete with components/site/Header.tsx.
  return (
    <header
      className={`${HOME_HERO} border-b border-neutral-200 bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900 print:block`}
    >
      <div className="flex min-w-0 flex-col justify-center px-4 py-9 [overflow-wrap:anywhere] sm:px-6 sm:py-12 lg:pe-10">
        <p className="font-semibold">{hero.greeting}</p>
        <h1
          className={`font-display mt-3 leading-[1.2] font-semibold tracking-[-0.02em] text-balance ${HEADLINE_SIZE[headlineStep(hero.headline)]}`}
        >
          {hero.headline}
        </h1>
        <p className="mt-5 max-w-[36rem] text-lg leading-[1.65] text-neutral-700 dark:text-neutral-300">{hero.subline}</p>
        {seeking ? (
          <p className="mt-3 flex max-w-[36rem] flex-wrap gap-x-4 gap-y-1 text-[0.9375rem] text-neutral-600 dark:text-neutral-400">
            <span>{location}</span> <span>{seeking}</span>
          </p>
        ) : null}
        <ul className="mt-7 flex flex-wrap gap-3">
          {CALLS_TO_ACTION.map((cta) => (
            <li key={cta.href}>
              <Link href={cta.href} className={`${BUTTON} ${cta.look}`}>
                {t(cta.labelKey)}
              </Link>
            </li>
          ))}
          {github ? (
            <li>
              {/* The mark says before the text is read that this link leaves the site. It is aria-hidden: the name stays "GitHub". */}
              <a href={githubUrl(github)} className={`${BUTTON} ${OUTLINED}`} rel="me noreferrer">
                <BrandIcon name="github" />
                GitHub
              </a>
            </li>
          ) : null}
        </ul>
      </div>
      {/* The drawing is taken out of the flow, so it takes the height of the text and never adds to it. */}
      <div className="relative aspect-[11/9] overflow-hidden sm:aspect-[11/6.5] lg:aspect-auto print:hidden">
        <SiteMural className="absolute inset-0" />
      </div>
    </header>
  )
}
