import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { BrandIcon } from '@/components/BrandIcon'
import { MailIcon } from '@/components/icons'
import type { Contact } from '@/lib/site-content-types'
import { BandHeading } from './BandHeading'
import { ContactForm } from './ContactForm'
import { CONTACT_FORM, CONTACT_GRID, CONTACT_LEAD, CONTACT_NOTES } from './reader/reader-layout'
import { INLINE_LINK } from './SectionHeading'

const NOTE_TITLE = 'font-display text-base font-medium text-neutral-900 dark:text-neutral-100'

/**
 * `contact.github` is documented as "a URL or a username", so a bare
 * username has to be turned into an absolute URL — `href="octocat"` is a relative path on
 * this site and would 404 silently.
 *
 * Exported because Hero and Footer need the same normalisation for the same field, and
 * two copies of a regex that decides whether a link leaves the site is one copy too many.
 * The right home for it is a shared `lib/contact.ts`; that file is not mine to create this
 * run, so it lives next to the data it describes and is imported from there.
 */
export function githubUrl(github: string): string {
  return /^https?:\/\//i.test(github) ? github : `https://github.com/${github.replace(/^@/, '')}`
}

/** The visible text for a GitHub link: a username, whichever of the two forms the data
 *  used. Falls back to 'GitHub' rather than rendering an empty link. */
export function githubLabel(github: string): string {
  return github.replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\/+$/, '') || 'GitHub'
}

/**
 * `email` and `github` are filled in by the owner, and either may be null: an invented address is worse than no address. So prose
 * with no links at all is a real state, and the list is then absent, not empty.
 *
 * Three blocks in the order a phone shows them: what this is, the form, the two notes. reader-layout.ts places them from `md`.
 */
export function ContactSection({ data }: { data: Contact }) {
  const t = useTranslations('Site.contact')
  // `rel` is per-link, not blanket: `rel="me"` on a profile URL is the IndieWeb claim
  // that the two identities are the same person, and it says nothing useful on a mailto.
  //
  // One leading icon per channel (Mail/GitHub added to the contact section), aria-hidden: the link name
  // stays the address itself, which is what a screen reader user needs to hear.
  const links: { href: string; label: string; rel?: string; icon: ReactNode }[] = []
  if (data.email) links.push({ href: `mailto:${data.email}`, label: data.email, icon: <MailIcon /> })
  if (data.github) {
    links.push({
      href: githubUrl(data.github),
      label: githubLabel(data.github),
      rel: 'me noreferrer',
      icon: <BrandIcon name="github" />,
    })
  }

  return (
    <section aria-labelledby="lien-he" className={CONTACT_GRID}>
      <div className={CONTACT_LEAD}>
        <BandHeading id="lien-he" title={t('title')} />
        <p className="mt-3 max-w-[34rem] text-lg leading-[1.65] [overflow-wrap:anywhere] text-neutral-700 dark:text-neutral-300">
          {data.blurb}
        </p>
        {links.length > 0 ? (
          <ul className="mt-4">
            {links.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className={`inline-flex min-h-11 items-center gap-2.5 [overflow-wrap:anywhere] ${INLINE_LINK}`}
                  rel={link.rel}
                >
                  {link.icon}
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className={`${CONTACT_FORM} rounded-card bg-white p-5 sm:p-8 dark:bg-neutral-950`}>
        <ContactForm />
      </div>
      <div className={`${CONTACT_NOTES} space-y-5 text-[0.9375rem] text-neutral-700 dark:text-neutral-300`}>
        <div>
          <h3 className={NOTE_TITLE}>{t('info.expectTitle')}</h3>
          <p className="mt-1">{t('info.expectReply')}</p>
          <p className="mt-1">{t('info.expectWelcome')}</p>
        </div>
        <div>
          <h3 className={NOTE_TITLE}>{t('info.responseTitle')}</h3>
          <p className="mt-1">{t('info.responseBody')}</p>
        </div>
      </div>
    </section>
  )
}
