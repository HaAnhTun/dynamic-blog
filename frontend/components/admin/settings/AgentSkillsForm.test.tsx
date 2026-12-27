import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AGENT_SKILL_LIMITS, type AgentSkill, type AgentSkills } from '@/lib/site-content-types'
import { msg } from '@/test/render-intl'
import AgentSkillsForm from './AgentSkillsForm'
import type { SaveSection } from './fields'

const SAVED = { saved: true as const, payload: {}, updatedAt: '2026-10-11T00:00:00Z' }
const onSave = vi.fn<SaveSection>()
const m = (key: string, values?: Record<string, string | number>) => msg(`Admin.settings.agentSkills.${key}`, values)

const type = (label: string, value: string, index = 0) =>
  fireEvent.change(screen.getAllByLabelText(label)[index]!, { target: { value } })
const press = async (name: string, index = 0) => {
  await act(async () => {
    fireEvent.click(screen.getAllByRole('button', { name })[index]!)
  })
}
const save = () => press(msg('Admin.settings.save'))
const sent = () => onSave.mock.calls[0]![0] as AgentSkills

const FULL: AgentSkill = {
  slug: 'first-skill',
  name: 'First skill',
  summary: 'What the first skill does.',
  agents: ['Claude Code', 'Another agent'],
  useWhen: ['You want the first thing.'],
  install: [{ label: 'Claude Code', command: 'mkdir example\n  cd example' }],
  body: '## Heading\n\n\tindented code',
  sourceUrl: 'https://example.com/first',
  postSlug: 'about-the-first-skill',
  updated: '2026-12-01',
}
const BARE: AgentSkill = {
  slug: 'second-skill',
  name: 'Second skill',
  summary: 'What the second skill does.',
  agents: [],
  useWhen: ['You want the second thing.'],
  install: [],
  body: '',
  sourceUrl: null,
  postSlug: null,
  updated: null,
}

afterEach(() => {
  vi.clearAllMocks()
})

describe('AgentSkillsForm', () => {
  it('sends stored skills back exactly as they were, with the unset fields still there', async () => {
    onSave.mockResolvedValue(SAVED)
    render(<AgentSkillsForm value={[FULL, BARE]} onSave={onSave} />)

    await save()

    expect(sent()).toEqual({ items: [FULL, BARE] })
    expect(screen.getByRole('status')).toHaveTextContent(msg('Admin.settings.saved'))
  })

  it('edits every field: single lines trimmed, a command keeping its line breaks, an emptied field as null', async () => {
    onSave.mockResolvedValue(SAVED)
    render(<AgentSkillsForm value={[FULL]} onSave={onSave} />)

    expect(screen.getByLabelText(m('command'))).toHaveValue('mkdir example\n  cd example')
    expect(screen.getByLabelText(m('command')).tagName).toBe('TEXTAREA')
    expect(screen.getByLabelText(m('command'))).toHaveClass('font-mono')

    type(m('name'), '  New name ')
    type(m('slug'), ' new-slug ')
    type(m('summary'), 'One\nline')
    type(m('agents'), ' One \n\n Two ')
    type(m('useWhen'), 'First case\nSecond case\n')
    type(m('installLabel'), ' Shell ')
    type(m('command'), '  echo one\necho two\n\n')
    type(m('body'), 'New body\n\n')
    for (const label of ['sourceUrl', 'postSlug', 'updated']) type(m(label), '')
    await save()

    expect(sent().items).toEqual([
      {
        slug: 'new-slug',
        name: 'New name',
        summary: 'One line',
        agents: ['One', 'Two'],
        useWhen: ['First case', 'Second case'],
        install: [{ label: 'Shell', command: '  echo one\necho two' }],
        body: 'New body',
        sourceUrl: null,
        postSlug: null,
        updated: null,
      },
    ])
  })

  it('keeps the indentation of an indented command and drops only the blank lines around it', async () => {
    onSave.mockResolvedValue(SAVED)
    const block = '  server:\n    command: example'
    render(<AgentSkillsForm value={[{ ...FULL, install: [{ label: 'Config', command: block }] }]} onSave={onSave} />)

    await save()
    expect(sent().items[0]!.install[0]!.command).toBe(block)

    onSave.mockClear()
    type(m('command'), `\n  \n${block}\n\n`)
    await save()
    expect(sent().items[0]!.install[0]!.command).toBe(block)
  })

  it('adds a skill with an install command', async () => {
    onSave.mockResolvedValue(SAVED)
    render(<AgentSkillsForm value={[]} onSave={onSave} />)

    await press(m('addSkill'))
    type(m('name'), BARE.name)
    type(m('slug'), BARE.slug)
    type(m('summary'), BARE.summary)
    type(m('useWhen'), BARE.useWhen[0]!)
    await press(m('addInstall'))
    type(m('installLabel'), 'Shell')
    type(m('command'), 'echo example')
    await save()

    expect(sent()).toEqual({ items: [{ ...BARE, install: [{ label: 'Shell', command: 'echo example' }] }] })
  })

  it('moves a skill, keeps the focus on it, and disables the moves past the ends', async () => {
    onSave.mockResolvedValue(SAVED)
    render(<AgentSkillsForm value={[FULL, BARE]} onSave={onSave} />)
    const up = m('moveUpAria', { title: BARE.name })

    expect(screen.getByRole('button', { name: m('moveUpAria', { title: FULL.name }) })).toBeDisabled()
    expect(screen.getByRole('button', { name: m('moveDownAria', { title: BARE.name }) })).toBeDisabled()
    await press(up)

    expect(screen.getByRole('button', { name: m('moveDownAria', { title: BARE.name }) })).toHaveFocus()
    await save()
    expect(sent().items).toEqual([BARE, FULL])
  })

  it('removes an install command and a skill; an empty list can be saved', async () => {
    onSave.mockResolvedValue(SAVED)
    render(<AgentSkillsForm value={[FULL]} onSave={onSave} />)
    const remove = (title: string) => msg('Admin.settings.removeAria', { title })

    await press(remove(m('installTitle', { n: 1 })))
    expect(screen.queryByLabelText(m('command'))).not.toBeInTheDocument()
    await save()
    expect(sent().items[0]!.install).toEqual([])

    onSave.mockClear()
    await press(remove(m('skillTitle', { n: 1 })))
    await save()
    expect(sent()).toEqual({ items: [] })
  })

  it('names a line list the backend would refuse and does not send it', async () => {
    render(<AgentSkillsForm value={[FULL]} onSave={onSave} />)

    type(m('agents'), 'a\n'.repeat(AGENT_SKILL_LIMITS.agents + 1))
    type(m('useWhen'), 'x'.repeat(AGENT_SKILL_LIMITS.useWhenItem + 1))

    expect(screen.getByText(m('tooMany', { max: AGENT_SKILL_LIMITS.agents }))).toBeInTheDocument()
    expect(screen.getByText(m('tooLong', { length: AGENT_SKILL_LIMITS.useWhenItem }))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: msg('Admin.settings.save') })).toBeDisabled()
    await save()
    expect(onSave).not.toHaveBeenCalled()
  })

  it.each([0x00ad, 0x061c, 0x200b, 0x200f, 0x2028, 0x202e, 0x2060, 0x2069, 0xfeff])(
    'names a command with the hidden character %i and does not send it',
    async (codePoint) => {
      render(<AgentSkillsForm value={[FULL]} onSave={onSave} />)

      type(m('command'), `echo ${String.fromCodePoint(codePoint)}example`)

      expect(screen.getByText(m('commandHidden'))).toBeInTheDocument()
      expect(screen.getByRole('button', { name: msg('Admin.settings.save') })).toBeDisabled()
      await save()
      expect(onSave).not.toHaveBeenCalled()
    },
  )

  it('stops adding at the limit of skills', () => {
    const many = Array.from({ length: AGENT_SKILL_LIMITS.items }, (_, i) => ({ ...BARE, slug: `skill-${i}` }))
    render(<AgentSkillsForm value={many} onSave={onSave} />)

    expect(screen.getByRole('button', { name: m('addSkill') })).toBeDisabled()
  })
})
