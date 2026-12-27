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

  it('moves a skill, keeps the focus on it, and the moves past the ends do nothing but keep the focus', async () => {
    onSave.mockResolvedValue(SAVED)
    render(<AgentSkillsForm value={[FULL, BARE]} onSave={onSave} />)
    const up = m('moveUpAria', { title: BARE.name })

    const firstUp = screen.getByRole('button', { name: m('moveUpAria', { title: FULL.name }) })
    expect(firstUp).toHaveAttribute('aria-disabled', 'true')
    expect(firstUp).toBeEnabled()
    firstUp.focus()
    await press(m('moveUpAria', { title: FULL.name }))
    expect(firstUp).toHaveFocus()
    expect(screen.getByRole('button', { name: m('moveDownAria', { title: BARE.name }) })).toHaveAttribute('aria-disabled', 'true')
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

  const itemOf = (index: number) => screen.getAllByLabelText(m('name'))[index]!.closest('details')!

  it('one skill is open at first; several are closed, each with its name and identifier on its line', () => {
    const { unmount } = render(<AgentSkillsForm value={[FULL]} onSave={onSave} />)
    expect(itemOf(0).open).toBe(true)
    unmount()

    render(<AgentSkillsForm value={[FULL, BARE]} onSave={onSave} />)
    expect([itemOf(0).open, itemOf(1).open]).toEqual([false, false])
    expect(itemOf(1).querySelector('summary')).toHaveTextContent(`${BARE.name} ${BARE.slug}`)
  })

  it('an added skill opens with the focus on its first field, the others stay closed', async () => {
    render(<AgentSkillsForm value={[FULL, BARE]} onSave={onSave} />)

    await press(m('addSkill'))

    expect([itemOf(0).open, itemOf(1).open, itemOf(2).open]).toEqual([false, false, true])
    expect(screen.getAllByLabelText(m('name'))[2]).toHaveFocus()
  })

  it('a required field left empty in a closed skill opens it: the browser cannot focus a field it does not draw', async () => {
    render(<AgentSkillsForm value={[FULL, BARE]} onSave={onSave} />)
    type(m('name'), '', 1)
    expect(itemOf(1).open).toBe(false)

    await save()

    expect(itemOf(1).open).toBe(true)
    expect(itemOf(0).open).toBe(false)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('a problem the backend points at opens the skill it is in', async () => {
    onSave.mockResolvedValue({ error: 'Refused.', problems: [{ pointer: '/items/1/slug', reason: 'already used' }] })
    render(<AgentSkillsForm value={[FULL, BARE]} onSave={onSave} />)

    await save()

    expect([itemOf(0).open, itemOf(1).open]).toEqual([false, true])
    expect(screen.getByRole('alert')).toHaveTextContent('Refused.')
  })

  it('a refused line list is marked on the line of its skill: it blocks the save, and the skill may be closed', () => {
    render(<AgentSkillsForm value={[FULL, BARE]} onSave={onSave} />)

    type(m('agents'), 'a\n'.repeat(AGENT_SKILL_LIMITS.agents + 1), 1)

    const mark = msg('Admin.common.itemProblem')
    expect(itemOf(1).querySelector('summary')).toHaveTextContent(mark)
    expect(itemOf(0).querySelector('summary')).not.toHaveTextContent(mark)
  })

  it('says when something is unsaved: changed, saved, changed again, put back; Save works with no change', async () => {
    onSave.mockResolvedValue(SAVED)
    render(<AgentSkillsForm value={[FULL]} onSave={onSave} />)
    const unsaved = () => screen.queryByText(msg('Admin.common.unsaved'))
    expect(unsaved()).toBeNull()

    type(m('name'), 'New name')
    expect(unsaved()).toBeInTheDocument()
    await save()
    expect(unsaved()).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent(msg('Admin.settings.saved'))

    type(m('name'), 'Another name')
    expect(unsaved()).toBeInTheDocument()
    type(m('name'), 'New name')
    expect(unsaved()).toBeNull()
    // For a language with no saved row, saving the untouched defaults is what creates it.
    await save()
    expect(onSave).toHaveBeenCalledTimes(2)
  })

  it('a refused save stays unsaved, and Save keeps the focus while it runs', async () => {
    let answer!: (result: Awaited<ReturnType<SaveSection>>) => void
    onSave.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    render(<AgentSkillsForm value={[FULL]} onSave={onSave} />)
    type(m('name'), 'New name')
    const button = screen.getByRole('button', { name: msg('Admin.settings.save') })
    button.focus()

    await save()
    expect(button).toHaveFocus()
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('status')).toHaveTextContent(msg('Admin.common.saving'))
    await act(async () => answer({ error: 'Refused.' }))

    expect(screen.getByText(msg('Admin.common.unsaved'))).toBeInTheDocument()
    expect(button).not.toHaveAttribute('aria-disabled')
  })

  it('an optional field says so beside its label, which stays its name', () => {
    render(<AgentSkillsForm value={[FULL]} onSave={onSave} />)

    expect(screen.getByRole('textbox', { name: m('sourceUrl') })).toHaveAccessibleDescription(
      `${msg('Admin.common.optional')} ${m('sourceUrlHint')}`,
    )
  })
})
