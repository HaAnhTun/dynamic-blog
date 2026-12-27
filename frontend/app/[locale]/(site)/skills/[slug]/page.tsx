import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { ArticleBody } from '@/components/site/ArticleView'
import { CommandBox } from '@/components/site/CommandBox'
import { Container } from '@/components/site/Container'
import { displayFont } from '@/components/site/display-font'
import { httpsUrl } from '@/components/site/entry-parts'
import { PostCover } from '@/components/site/PostCover'
import {
  SKILL_BAND,
  SKILL_BODY,
  SKILL_BODY_FACTS,
  SKILL_BODY_TEXT,
  SKILL_BODY_WHEN,
  SKILL_HERO,
  SPLIT_EVEN,
} from '@/components/site/reader/reader-layout'
import { BODY_TEXT, DISPLAY, INK, MUTED, PANEL, TEXT_LINK } from '@/components/site/skill-styles'
import { TOUCH_ROW } from '@/components/site/SectionHeading'
import { BoardRail, ToolArt } from '@/components/site/ToolArt'
import type { Locale } from '@/i18n/config'
import { Link } from '@/i18n/navigation'
import { setPageLocale } from '@/i18n/page-locale'
import { routing } from '@/i18n/routing'
import { formatDate } from '@/lib/date'
import { SKILL_TITLE_SIZE, titleStep } from '@/lib/display-title'
import { listFormat } from '@/lib/format'
import { metadataLocale } from '@/lib/locale-path'
import { renderMarkdown } from '@/lib/markdown'
import { pageMetadata } from '@/lib/metadata'
import { postLinkLocale } from '@/lib/post-language'
import { fetchAllPublishedPosts } from '@/lib/published-posts'
import { getSiteContent } from '@/lib/site-content'
import { type AgentSkill, findAgentSkill } from '@/lib/site-content-types'
import { assignTools, type Tool } from '@/lib/tool-art'
import type { PostSummary } from '@/lib/types'

/** `dynamicParams` stays `true`, as on the case-study page: `notFound()` below already answers an unknown slug with a 404. */
export async function generateStaticParams() {
  const perLocale = await Promise.all(
    routing.locales.map(async (locale) => {
      const { agentSkills } = await getSiteContent(locale)
      return agentSkills.map((skill) => ({ locale, slug: skill.slug }))
    }),
  )
  return perLocale.flat()
}

export async function generateMetadata(props: PageProps<'/[locale]/skills/[slug]'>): Promise<Metadata> {
  const locale = await metadataLocale(props.params)
  const t = await getTranslations({ locale, namespace: 'Site.agentSkills' })
  const { slug } = await props.params
  const skill = findAgentSkill(await getSiteContent(locale), slug)
  // No notFound() here: it would lose the metadata of the 404 response. The page answers the request.
  if (!skill) return { title: t('notFoundTitle') }
  return pageMetadata({ locale, title: skill.name, description: skill.summary, canonical: `/skills/${skill.slug}` })
}

/**
 * The related article, as the public list of published posts knows it (any language). An unknown, unpublished or unreachable one is
 * null and renders nothing: never a dead link, never the title of a draft.
 */
async function relatedPost(slug: string | null): Promise<PostSummary | null> {
  if (!slug) return null
  try {
    return (await fetchAllPublishedPosts()).find((post) => post.slug === slug) ?? null
  } catch {
    return null
  }
}

/** Host and path of the source, the part that says where the link goes. Null for anything but https. */
function sourceOf(url: string | null): { href: string; label: string } | null {
  const href = httpsUrl(url)
  if (!href) return null
  const { host, pathname } = new URL(href)
  return { href, label: `${host}${pathname.replace(/\/$/, '')}` }
}

/** The next three skills in the order of the list, going round at its end. */
function nextSkills(skills: readonly AgentSkill[], slug: string): AgentSkill[] {
  const at = skills.findIndex((skill) => skill.slug === slug)
  return [...skills.slice(at + 1), ...skills.slice(0, at)].slice(0, 3)
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className={`text-sm ${MUTED}`}>{label}</dt>
      <dd className={`mt-0.5 font-medium [overflow-wrap:anywhere] ${INK}`}>{children}</dd>
    </div>
  )
}

const CARD_HEADING = `text-[1.375rem] ${DISPLAY} ${INK}`
const SMALL_HEADING = `text-lg ${DISPLAY} ${INK}`

/**
 * One shared skill. The ids start with `_`: the headings of the Markdown body are on the same page, and the renderer keeps their slugs
 * away from that prefix only.
 */
export default async function SkillPage(props: PageProps<'/[locale]/skills/[slug]'>) {
  const locale = await setPageLocale(props.params)
  const { slug } = await props.params
  const { agentSkills } = await getSiteContent(locale)
  const skill = findAgentSkill({ agentSkills }, slug)
  if (!skill) notFound()

  const t = await getTranslations({ locale, namespace: 'Site.agentSkills' })
  const [body, related] = await Promise.all([
    skill.body.trim() === '' ? null : renderMarkdown(skill.body, { demoteTopHeading: true }),
    relatedPost(skill.postSlug),
  ])
  const tools = assignTools(agentSkills.map((item) => item.slug))
  const tool = tools.get(skill.slug)!

  const when = (
    <section aria-labelledby="_when" className={`rounded-card p-5 sm:p-8 ${PANEL}`}>
      <h2 id="_when" className={CARD_HEADING}>
        {t('whenTitle')}
      </h2>
      <ul className="mt-4 space-y-3">
        {/* Keys by place: the owner may write the same line twice. */}
        {skill.useWhen.map((item, index) => (
          <li
            key={index}
            className={`relative ps-6.5 text-[1.0625rem] leading-[1.6] [overflow-wrap:anywhere] before:absolute before:start-0 before:top-[0.55em] before:h-[0.6rem] before:w-[0.6rem] before:bg-brand ${BODY_TEXT}`}
          >
            {item}
          </li>
        ))}
      </ul>
    </section>
  )
  const facts = (
    <Facts skill={skill} related={related} others={nextSkills(agentSkills, skill.slug)} tools={tools} locale={locale} />
  )

  return (
    <article aria-labelledby="_skill" className={`flex flex-1 flex-col ${displayFont.variable}`}>
      <div className={SKILL_HERO}>
        <div className="relative min-w-0 bg-board">
          <BoardRail className="top-9 h-3 max-lg:hidden" />
          <div className="flex h-52 items-center justify-center px-6 py-8 lg:hidden">
            <ToolArt tool={tool} mode="lying" surface="board" silhouette className="h-auto max-h-full w-full max-w-[26rem]" />
          </div>
          <div className="relative flex justify-center pt-5 pb-10 max-lg:hidden">
            <ToolArt tool={tool} mode="hung" surface="board" silhouette className="h-120 w-auto" />
          </div>
        </div>
        <div className="min-w-0 px-4 pt-6 pb-2 sm:px-6 lg:px-12 lg:pt-8 lg:pb-14">
          <Link href="/skills" className={`text-[0.9375rem] font-medium ${TEXT_LINK} ${TOUCH_ROW}`}>
            {t('allSkills')}
          </Link>
          <h1
            id="_skill"
            className={`mt-3 font-display leading-[1.2] font-semibold tracking-[-0.02em] text-balance [overflow-wrap:anywhere] lg:mt-5 ${SKILL_TITLE_SIZE[titleStep(skill.name)]} ${INK}`}
          >
            {skill.name}
          </h1>
          <p className={`mt-4 max-w-[42rem] text-[1.1875rem] leading-[1.6] [overflow-wrap:anywhere] ${BODY_TEXT}`}>
            {skill.summary}
          </p>
          {skill.install.length > 0 ? (
            <section aria-labelledby="_install" className="mt-9 max-w-[54rem]">
              <h2 id="_install" className={CARD_HEADING}>
                {t('installTitle')}
              </h2>
              {skill.install.map((item, index) => (
                <div key={index} className="mt-4">
                  <h3 className={`mb-1.5 text-[0.9375rem] font-semibold [overflow-wrap:anywhere] ${INK}`}>{item.label}</h3>
                  <CommandBox command={item.command} name={skill.name} label={item.label} />
                </div>
              ))}
              <p className={`mt-4 text-sm leading-relaxed ${MUTED}`}>{t('readFirst')}</p>
            </section>
          ) : null}
        </div>
      </div>

      <Container width="reader" className={SKILL_BAND}>
        {body ? (
          <div className={SKILL_BODY}>
            <div className={SKILL_BODY_WHEN}>{when}</div>
            <div className={SKILL_BODY_TEXT}>
              <ArticleBody
                content={body.content}
                className="mt-0 max-w-[46rem] prose-headings:font-display prose-headings:font-semibold [&>:first-child]:mt-0"
              />
            </div>
            <div className={SKILL_BODY_FACTS}>{facts}</div>
          </div>
        ) : (
          // No text about the skill: the two others share the width instead of leaving half of it empty.
          <div className={SPLIT_EVEN}>
            <div className="min-w-0">{when}</div>
            <div className="min-w-0">{facts}</div>
          </div>
        )}
      </Container>
    </article>
  )
}

async function Facts({
  skill,
  related,
  others,
  tools,
  locale,
}: {
  skill: AgentSkill
  related: PostSummary | null
  others: readonly AgentSkill[]
  tools: ReadonlyMap<string, Tool>
  locale: Locale
}) {
  const t = await getTranslations({ locale, namespace: 'Site.agentSkills' })
  const updated = formatDate(skill.updated, 'long', locale)
  const source = sourceOf(skill.sourceUrl)
  const hasFacts = skill.agents.length > 0 || Boolean(updated) || source !== null || related !== null
  return (
    <div
      className={`grid gap-x-10 gap-y-10 ${hasFacts && others.length > 0 ? 'sm:grid-cols-[repeat(2,minmax(0,1fr))] lg:grid-cols-1 xl:grid-cols-[repeat(2,minmax(0,1fr))]' : ''}`}
    >
      {hasFacts ? (
        <section aria-label={t('factsLabel')} className="min-w-0">
          <dl className="space-y-4">
            {skill.agents.length > 0 ? <Fact label={t('agentsLabel')}>{listFormat(locale).format(skill.agents)}</Fact> : null}
            {updated ? <Fact label={t('updatedLabel')}>{updated}</Fact> : null}
            {source ? (
              <Fact label={t('sourceLabel')}>
                <a href={source.href} rel="noreferrer" className={TEXT_LINK}>
                  {source.label}
                </a>
              </Fact>
            ) : null}
            {related ? (
              <Fact label={t('relatedLabel')}>
                <span className="mt-1.5 grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-x-4 gap-y-2 xl:grid-cols-[6rem]">
                  <PostCover post={related} variant="thumb" sizes="6rem" />
                  <Link
                    href={`/posts/${related.slug}`}
                    locale={postLinkLocale(related, locale)}
                    className={`w-max max-w-full xl:max-w-60 ${TEXT_LINK}`}
                  >
                    {related.title}
                  </Link>
                </span>
              </Fact>
            ) : null}
          </dl>
        </section>
      ) : null}
      {others.length > 0 ? (
        <section aria-labelledby="_others" className="min-w-0">
          <h2 id="_others" className={SMALL_HEADING}>
            {t('othersTitle')}
          </h2>
          <ul className="mt-3 space-y-1">
            {others.map((item) => (
              <li key={item.slug}>
                <Link
                  href={`/skills/${item.slug}`}
                  className={`grid min-h-13 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-x-4 font-medium [overflow-wrap:anywhere] hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-brand ${INK}`}
                >
                  <ToolArt tool={tools.get(item.slug)!} mode="lying" surface="sheet" className="h-auto w-full" />
                  <span className="line-clamp-2">{item.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
