export type NavItem = {
  href: string
  /** Key in the `Site.nav` message namespace. */
  labelKey: string
  /**
   * Extra path prefixes that belong to this section. `/posts/<slug>` is a reader
   * arriving at an article, which is the writing section even though the URL does not
   * start with /writing.
   */
  readonly owns?: readonly string[]
}

/**
 * Five items. Four was the cap for a long time; the owner asked for the fifth, the AI agent skills shared on this site, as a tab of
 * its own (2026-12-27). A sixth is again a decision about the whole menu, not a one-line addition: the row is full at 320px in both
 * languages (the sizes of the tabs are in Header.tsx).
 *
 * 'Skills' are instructions for AI agents (`agent_skills` of the site content), not the professional skills of the About page.
 *
 * 'Case study' points at /case-studies, which carries only projects the author owns outright. It is not the old projects item coming
 * back: that one was removed with the portfolio (commit f26ef8f, a privacy decision), and the old /projects path stays gone.
 *
 * There is no home item: the site name beside the nav already links to '/', and it carries `aria-current` there.
 *
 * What each section owns is every route a reader reaches from inside it: the writing section is all
 * the ways of browsing the writing (one post, a series, the topic and archive indexes, a
 * tag or category listing); the gallery is part of the author's profile, so it sits under
 * the About section. /search belongs to no section, and marks none.
 */
export const navItems: readonly NavItem[] = [
  {
    href: '/writing',
    labelKey: 'writing',
    owns: ['/posts', '/series', '/topics', '/archive', '/tags', '/categories'],
  },
  { href: '/start-here', labelKey: 'startHere' },
  { href: '/case-studies', labelKey: 'caseStudies' },
  { href: '/skills', labelKey: 'skills' },
  { href: '/about', labelKey: 'about', owns: ['/gallery'] },
]
