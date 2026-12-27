import { useTranslations } from 'next-intl'
import type { Locale } from '@/i18n/config'
import { Link } from '@/i18n/navigation'
import { listFormat } from '@/lib/format'
import type { AgentSkill } from '@/lib/site-content-types'
import type { Tool } from '@/lib/tool-art'
import { CommandBox } from './CommandBox'
import { SKILL_DESK_TEXT, SKILL_DESK_TOOL, SKILL_DESK_TOP } from './reader/reader-layout'
import { TOUCH_ROW } from './SectionHeading'
import { BODY_TEXT, DISPLAY, INK, MUTED, TEXT_LINK } from './skill-styles'
import { ToolArt } from './ToolArt'

/**
 * A skill of the home page board on the desk: its name, the tool lying down, when to reach for it, what it does, the first install
 * command. `showTool` is off when it is the only skill: its tool already lies on the board.
 */
export function SkillDesk({
  skill,
  tool,
  locale,
  showTool,
}: {
  skill: AgentSkill
  tool: Tool
  locale: Locale
  showTool: boolean
}) {
  const t = useTranslations('Site.agentSkills')
  const [install] = skill.install
  const [when] = skill.useWhen
  return (
    <div className="flex h-full flex-col px-4 py-6 sm:px-6 lg:px-9 lg:py-8">
      <div className={showTool ? SKILL_DESK_TOP : ''}>
        {showTool ? (
          <div
            className={`${SKILL_DESK_TOOL} group-data-landing/desk:animate-[skill-land_0.45s_cubic-bezier(.2,.8,.3,1)] motion-reduce:group-data-landing/desk:animate-none`}
          >
            <ToolArt tool={tool} mode="lying" surface="sheet" className="block h-auto w-full" />
          </div>
        ) : null}
        <div className={showTool ? SKILL_DESK_TEXT : 'min-w-0'}>
          <h3 className={`text-[1.375rem] ${DISPLAY} ${INK}`}>{skill.name}</h3>
          {when ? (
            <p className={`mt-2 line-clamp-2 text-lg leading-snug font-medium [overflow-wrap:anywhere] ${INK}`}>{when}</p>
          ) : null}
          <p className={`mt-2 line-clamp-3 leading-[1.65] [overflow-wrap:anywhere] ${BODY_TEXT}`}>{skill.summary}</p>
        </div>
      </div>
      {install ? (
        <div className="mt-5">
          <CommandBox command={install.command} name={skill.name} label={install.label} limited />
        </div>
      ) : null}
      <p className="mt-4 flex flex-wrap items-baseline gap-x-5 gap-y-1 text-sm">
        {skill.agents.length > 0 ? (
          <span className={`min-w-0 [overflow-wrap:anywhere] ${MUTED}`}>
            {t('worksWith', { agents: listFormat(locale).format(skill.agents) })}
          </span>
        ) : null}
        <Link href={`/skills/${skill.slug}`} className={`font-medium ${TEXT_LINK} ${TOUCH_ROW}`}>
          {t('howToUse')}
        </Link>
      </p>
    </div>
  )
}
