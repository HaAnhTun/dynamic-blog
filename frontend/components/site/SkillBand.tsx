import { getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/config'
import { Link } from '@/i18n/navigation'
import type { AgentSkill } from '@/lib/site-content-types'
import { assignTools } from '@/lib/tool-art'
import { Container } from './Container'
import { SKILL_SPLIT } from './reader/reader-layout'
import { TOUCH_ROW } from './SectionHeading'
import { DISPLAY, PANEL } from './skill-styles'
import { SkillBoard } from './SkillBoard'
import { SkillDesk } from './SkillDesk'
import { ToolArt } from './ToolArt'

/** The board of the home page shows the first five skills; the rest is one link away. */
const ON_BOARD = 5

/**
 * The shared skills on the home page: a shadow board and a desk, flush with the frame. Nothing at all when nothing is shared. It
 * brings its own Container and no space above or below: the bands around it have theirs.
 *
 * Pass the FULL list: the tool of a skill depends on it (lib/tool-art.ts), and /skills draws the same ones.
 */
export async function SkillBand({ skills, locale }: { skills: readonly AgentSkill[]; locale: Locale }) {
  const [first] = skills
  if (!first) return null
  const t = await getTranslations({ locale, namespace: 'Site.agentSkills' })
  const tools = assignTools(skills.map((skill) => skill.slug))
  const head = (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 text-white sm:px-6">
      <h2 id="skill" className={`text-[1.375rem] ${DISPLAY}`}>
        {t('boardTitle')}
      </h2>
      <Link
        href="/skills"
        className={`rounded-sm text-[0.9375rem] font-medium underline decoration-1 underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-white ${TOUCH_ROW}`}
      >
        {t('seeAll', { count: skills.length })}
      </Link>
    </div>
  )

  return (
    <Container as="section" width="bare" labelledBy="skill">
      {skills.length === 1 ? (
        <div className={SKILL_SPLIT}>
          <div className="flex min-h-52 min-w-0 flex-col bg-board pt-7 lg:pt-8">
            {head}
            <div className="flex flex-1 items-center justify-center px-6 py-8">
              <ToolArt
                tool={tools.get(first.slug)!}
                mode="lying"
                surface="board"
                silhouette
                className="h-auto w-full max-w-[26rem]"
              />
            </div>
          </div>
          <div className={`min-w-0 ${PANEL}`}>
            <SkillDesk skill={first} tool={tools.get(first.slug)!} locale={locale} showTool={false} />
          </div>
        </div>
      ) : (
        <SkillBoard
          head={head}
          label={t('boardLabel')}
          tabs={skills.slice(0, ON_BOARD).map((skill) => ({
            slug: skill.slug,
            name: skill.name,
            art: (
              <ToolArt
                tool={tools.get(skill.slug)!}
                mode="hung"
                surface="board"
                silhouette
                className="block h-auto max-h-68 w-full max-w-32"
              />
            ),
            desk: <SkillDesk skill={skill} tool={tools.get(skill.slug)!} locale={locale} showTool />,
          }))}
        />
      )}
    </Container>
  )
}
