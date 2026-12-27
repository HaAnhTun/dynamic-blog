import { act, fireEvent, screen, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Locale } from '@/i18n/config'
import type { AgentSkill } from '@/lib/site-content-types'
import { agentSkill, agentSkills } from '@/test/agent-skills'
import { IntlWrapper, setTestLocale } from '@/test/intl'
import { msg, renderWithIntl } from '@/test/render-intl'
import { SkillBand } from './SkillBand'

const T = 'Site.agentSkills'

async function show(skills: AgentSkill[], locale: Locale = 'vi') {
  setTestLocale(locale)
  return renderWithIntl(<SkillBand skills={skills} locale={locale} />, { locale })
}

const tabs = () => screen.getAllByRole('tab')
const chosen = () => tabs().filter((tab) => tab.getAttribute('aria-selected') === 'true')
/** The panels that are not `invisible` (jsdom has no Tailwind, so the class is the only witness). */
const shown = () =>
  [...document.querySelectorAll<HTMLElement>('[role="tabpanel"]')].filter((panel) => !panel.classList.contains('invisible'))

describe('SkillBand', () => {
  it('renders nothing for an empty list', async () => {
    expect(renderWithIntl(<SkillBand skills={[]} locale="vi" />).container).toBeEmptyDOMElement()
  })

  it.each(['vi', 'en'] as const)('is a region named by the board heading, with the link to all skills (%s)', async (locale) => {
    await show(agentSkills(7), locale)
    const region = screen.getByRole('region', { name: msg(`${T}.boardTitle`) })
    expect(within(region).getByRole('heading', { level: 2 })).toHaveAttribute('id', 'skill')
    expect(within(region).getByRole('link', { name: msg(`${T}.seeAll`, { count: 7 }) })).toHaveAttribute(
      'href',
      locale === 'en' ? '/en/skills' : '/skills',
    )
  })

  it.each([
    [2, 2],
    [4, 4],
    [5, 5],
    [7, 5],
  ])('%i skills: %i tools on the board, the first one on the desk', async (count, expected) => {
    await show(agentSkills(count))
    expect(tabs()).toHaveLength(expected)
    expect(chosen()).toEqual([tabs()[0]])
    expect(shown()).toHaveLength(1)
    expect(shown()[0]).toHaveAccessibleName('Name of skill-1')
  })

  it('one skill: no tabs, its tool on the board only, the desk readable', async () => {
    const { container } = await show(agentSkills(1))
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(container.querySelectorAll('svg')).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 3, name: 'Name of skill-1' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: msg(`${T}.howToUse`) })).toHaveAttribute('href', '/skills/skill-1')
  })

  it('a click puts another skill on the desk; the tool lands only then, never on page load', async () => {
    await show(agentSkills(3))
    expect(document.querySelector('[data-landing]')).toBeNull()

    act(() => tabs()[2]!.click())
    expect(chosen()).toEqual([tabs()[2]])
    expect(shown().map((panel) => panel.id)).toEqual([tabs()[2]!.getAttribute('aria-controls')])
    expect(document.querySelectorAll('[data-landing]')).toHaveLength(1)
    expect(shown()[0]).toHaveAttribute('data-landing')
  })

  it('arrow keys, Home and End move the choice and the focus, round the ends; one tab stop', async () => {
    await show(agentSkills(4))
    const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key })
    act(() => tabs()[0]!.focus())

    for (const [key, index] of [
      ['ArrowRight', 1],
      ['End', 3],
      ['ArrowRight', 0],
      ['ArrowLeft', 3],
      ['Home', 0],
    ] as const) {
      press(key)
      expect(chosen(), key).toEqual([tabs()[index]])
      expect(tabs()[index], key).toHaveFocus()
      expect(
        tabs().filter((tab) => tab.tabIndex === 0),
        key,
      ).toEqual([tabs()[index]])
    }
  })

  it('without JavaScript the first skill is readable', async () => {
    const html = renderToStaticMarkup(
      <IntlWrapper>
        <SkillBand skills={agentSkills(3)} locale="vi" />
      </IntlWrapper>,
    )
    const page = new DOMParser().parseFromString(html, 'text/html')
    const visible = [...page.querySelectorAll('[role="tabpanel"]')].filter((panel) => !panel.classList.contains('invisible'))
    expect(visible).toHaveLength(1)
    expect(visible[0]!.textContent).toContain('Summary of skill-1')
  })

  it('reduced motion switches off the landing and the lift', async () => {
    const { container } = await show(agentSkills(2))
    expect(container.innerHTML).toContain('motion-reduce:group-data-landing/desk:animate-none')
    expect(tabs()[0]!.className).toContain('motion-reduce:hover:[&amp;_[data-tool]]:translate-y-0'.replace('&amp;', '&'))
  })

  it('a skill without command, agents or cases leaves no empty box or label', async () => {
    const { container } = await show([agentSkill('bare', { install: [], agents: [], useWhen: [] })])
    expect(container.querySelector('pre')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    expect(container.textContent).not.toContain(msg(`${T}.worksWith`, { agents: '' }).trim())
  })
})
