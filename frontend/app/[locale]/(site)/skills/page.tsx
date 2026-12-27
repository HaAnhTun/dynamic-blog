import type { Metadata } from 'next'
import { useTranslations } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import { CommandBox, CopyInstallButton } from '@/components/site/CommandBox'
import { Container } from '@/components/site/Container'
import { displayFont } from '@/components/site/display-font'
import { SKILL_BAND, SKILL_SPLIT } from '@/components/site/reader/reader-layout'
import { BODY_TEXT, DISPLAY, INK, MUTED, OUTLINED_BUTTON, PANEL, SOLID_BUTTON } from '@/components/site/skill-styles'
import { BareHook, BoardRail, ToolArt } from '@/components/site/ToolArt'
import type { Locale } from '@/i18n/config'
import { Link } from '@/i18n/navigation'
import { setPageLocale } from '@/i18n/page-locale'
import { formatDate } from '@/lib/date'
import { listFormat } from '@/lib/format'
import { metadataLocale } from '@/lib/locale-path'
import { pageMetadata } from '@/lib/metadata'
import { getSiteContent } from '@/lib/site-content'
import type { AgentSkill } from '@/lib/site-content-types'
import { pageDescription } from '@/lib/site-pages'
import { assignTools, type Tool } from '@/lib/tool-art'

/**
 * The skills for AI agents that the owner shares, read from the `agent_skills` site content (never an error: without a backend the
 * packaged example answers). A SHOWCASE page: bands in the frame, no sidebar. Every skill is a tool on a shadow board, the same one on
 * the home page, here and on its own page.
 */
export async function generateMetadata(props: PageProps<'/[locale]/skills'>): Promise<Metadata> {
  const locale = await metadataLocale(props.params)
  const t = await getTranslations({ locale, namespace: 'Site.agentSkills' })
  const descriptions = await getTranslations({ locale, namespace: 'Site.pageDescriptions' })
  const { site, profile } = await getSiteContent(locale)
  return pageMetadata({
    locale,
    title: t('title'),
    description: pageDescription('/skills', descriptions, { siteName: site.name, galleryLead: profile.galleryLead }),
    canonical: '/skills',
  })
}

const STEPS = [
  { title: 'steps.copyTitle', text: 'steps.copyText' },
  { title: 'steps.runTitle', text: 'steps.runText' },
  { title: 'steps.askTitle', text: 'steps.askText' },
] as const

function Steps() {
  const t = useTranslations('Site.agentSkills')
  return (
    <div className="min-w-0">
      <h2 className={`text-[1.375rem] ${DISPLAY} ${INK}`}>{t('howToTitle')}</h2>
      <ol className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-[repeat(3,minmax(0,1fr))]">
        {STEPS.map((step, index) => (
          <li key={step.title} className="grid grid-cols-[1.5rem_minmax(0,1fr)] sm:block">
            <span aria-hidden="true" className="font-display text-[1.375rem] leading-[1.3] font-semibold text-link-ink">
              {index + 1}
            </span>
            <div>
              <p className={`font-semibold max-sm:pt-0.5 ${INK}`}>{t(step.title)}</p>
              <p className={`text-[0.9375rem] leading-relaxed ${BODY_TEXT}`}>{t(step.text)}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** Which agents it works with and when it changed: two spans, no separator. Nothing when the owner filled in neither. */
function SkillMeta({ skill, locale }: { skill: AgentSkill; locale: Locale }) {
  const t = useTranslations('Site.agentSkills')
  const updated = formatDate(skill.updated, 'long', locale)
  if (skill.agents.length === 0 && !updated) return null
  return (
    <p className={`flex flex-wrap gap-x-4 gap-y-0.5 text-sm leading-normal ${MUTED}`}>
      {skill.agents.length > 0 ? (
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {t('worksWith', { agents: listFormat(locale).format(skill.agents) })}
        </span>
      ) : null}
      {updated ? <span>{t('updated', { date: updated })}</span> : null}
    </p>
  )
}

const NAME_LINK =
  'rounded-sm hover:underline hover:decoration-2 hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-brand'

/** The first skill of the list, large. The only skill there is says every situation it is for; otherwise the first one is enough. */
function FirstSkill({ skill, tool, locale, only }: { skill: AgentSkill; tool: Tool; locale: Locale; only: boolean }) {
  const [install] = skill.install
  return (
    <section aria-labelledby="_first-skill" className={SKILL_SPLIT}>
      <div className="flex min-h-52 min-w-0 items-center justify-center bg-board px-6 py-8">
        <ToolArt tool={tool} mode="lying" surface="board" silhouette className="h-auto w-full max-w-[26rem]" />
      </div>
      <div className={`min-w-0 px-4 py-8 sm:px-6 lg:px-10 lg:py-12 ${PANEL}`}>
        <h2 id="_first-skill" className={`text-[1.625rem] sm:text-[1.875rem] ${DISPLAY} ${INK}`}>
          <Link href={`/skills/${skill.slug}`} className={NAME_LINK}>
            {skill.name}
          </Link>
        </h2>
        {(only ? skill.useWhen : skill.useWhen.slice(0, 1)).map((when, index) => (
          // By place: the owner may write the same line twice.
          <p key={index} className={`mt-3 max-w-[42rem] text-lg leading-snug font-medium [overflow-wrap:anywhere] ${INK}`}>
            {when}
          </p>
        ))}
        <p className={`mt-3 max-w-[42rem] leading-[1.65] [overflow-wrap:anywhere] ${BODY_TEXT}`}>{skill.summary}</p>
        {install ? (
          <div className="mt-6">
            <CommandBox command={install.command} name={skill.name} label={install.label} limited />
          </div>
        ) : null}
        <div className="mt-4">
          <SkillMeta skill={skill} locale={locale} />
        </div>
      </div>
    </section>
  )
}

/** One row of the grid: a tile of the board and the text beside it. The tile has a fixed size, so a long text never stretches the blue. */
const ROW =
  'grid min-w-0 grid-cols-[5.5rem_minmax(0,1fr)] gap-x-5 md:grid-cols-[6rem_minmax(0,1fr)] lg:grid-cols-[9rem_minmax(0,1fr)] lg:gap-x-7'
const TILE = 'relative flex h-38 justify-center self-start overflow-hidden rounded-md bg-board md:h-40 lg:h-60'

function SkillRow({ skill, tool, locale }: { skill: AgentSkill; tool: Tool; locale: Locale }) {
  const [install] = skill.install
  return (
    <li className={ROW}>
      <div className={TILE}>
        <BoardRail className="top-3.5 h-1.5 lg:top-5 lg:h-2" />
        <ToolArt
          tool={tool}
          mode="hung"
          surface="board"
          silhouette
          className="relative mt-1.5 h-[calc(100%-1rem)] w-auto lg:mt-2"
        />
      </div>
      <div className="min-w-0">
        <h2 className={`text-[1.3125rem] ${DISPLAY} ${INK}`}>
          <Link href={`/skills/${skill.slug}`} className={NAME_LINK}>
            {skill.name}
          </Link>
        </h2>
        <p className={`mt-1.5 line-clamp-4 leading-[1.65] [overflow-wrap:anywhere] ${BODY_TEXT}`}>{skill.summary}</p>
        <div className="mt-2">
          <SkillMeta skill={skill} locale={locale} />
        </div>
        {install ? (
          <div className="mt-4">
            <CopyInstallButton command={install.command} name={skill.name} />
          </div>
        ) : null}
      </div>
    </li>
  )
}

/** A free place on the board, only when the grid would otherwise end in a hole. */
function FreeHook() {
  const t = useTranslations('Site.agentSkills')
  return (
    <li className={ROW}>
      <div className={TILE}>
        <BoardRail className="top-3.5 h-1.5 lg:top-5 lg:h-2" />
        <BareHook className="relative mt-3 h-12 w-auto lg:mt-4 lg:h-16" />
      </div>
      <div className="min-w-0">
        <h2 className={`text-[1.3125rem] ${DISPLAY} ${INK}`}>{t('emptyHookTitle')}</h2>
        <p className={`mt-1.5 leading-[1.65] ${BODY_TEXT}`}>{t('emptyHookText')}</p>
        <Link href="/#lien-he" className={`mt-4 ${OUTLINED_BUTTON}`}>
          {t('suggest')}
        </Link>
      </div>
    </li>
  )
}

export default async function SkillsPage(props: PageProps<'/[locale]/skills'>) {
  const locale = await setPageLocale(props.params)
  const t = await getTranslations({ locale, namespace: 'Site.agentSkills' })
  const descriptions = await getTranslations({ locale, namespace: 'Site.pageDescriptions' })
  const { site, profile, agentSkills } = await getSiteContent(locale)
  const [first, ...others] = agentSkills
  const tools = assignTools(agentSkills.map((skill) => skill.slug))

  return (
    <div className={`flex flex-1 flex-col ${displayFont.variable}`}>
      <Container width="reader" className={SKILL_BAND}>
        <div className="grid items-end gap-x-16 gap-y-10 lg:grid-cols-[repeat(2,minmax(0,1fr))]">
          <div className="min-w-0">
            <h1
              className={`font-display text-[clamp(2.125rem,1.4rem+2.4vw,3.5rem)] leading-[1.2] font-semibold tracking-[-0.02em] text-balance ${INK}`}
            >
              {t('title')}
            </h1>
            <p className={`mt-4 max-w-[36rem] text-lg leading-[1.65] ${BODY_TEXT}`}>
              {pageDescription('/skills', descriptions, { siteName: site.name, galleryLead: profile.galleryLead })}
            </p>
          </div>
          <Steps />
        </div>
      </Container>

      {first ? (
        <FirstSkill skill={first} tool={tools.get(first.slug)!} locale={locale} only={others.length === 0} />
      ) : (
        <div className={SKILL_SPLIT}>
          <div className="relative flex min-h-52 justify-center bg-board lg:min-h-72">
            <BoardRail className="top-8 h-2" />
            <BareHook className="relative mt-6 h-20 w-auto" />
          </div>
          <div className={`flex min-w-0 flex-col items-start justify-center gap-5 px-4 py-10 sm:px-6 lg:px-10 ${PANEL}`}>
            <p className={`text-[1.375rem] ${DISPLAY} ${INK}`}>{t('none')}</p>
            <Link href="/writing" className={SOLID_BUTTON}>
              {t('readPosts')}
            </Link>
          </div>
        </div>
      )}

      {others.length > 0 ? (
        <Container width="reader" className={SKILL_BAND}>
          <ul className="grid gap-x-12 gap-y-12 md:grid-cols-[repeat(2,minmax(0,1fr))]">
            {others.map((skill) => (
              <SkillRow key={skill.slug} skill={skill} tool={tools.get(skill.slug)!} locale={locale} />
            ))}
            {others.length % 2 === 1 ? <FreeHook /> : null}
          </ul>
        </Container>
      ) : null}
    </div>
  )
}
