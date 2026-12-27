'use client'

import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { hasHiddenCharacters } from '@/lib/hidden-characters'
import { AGENT_SKILL_LIMITS as LIMITS, type AgentSkill, type AgentSkills } from '@/lib/site-content-types'
import {
  MoveButtons,
  RepeatableSection,
  RowFrame,
  SaveBar,
  TextField,
  clean,
  joinParagraphs,
  lineList,
  listProblem,
  newRow,
  orNull,
  toRows,
  useMovableRows,
  useSave,
  type ListProblem,
  type Row,
  type SaveSection,
} from './fields'

type InstallRow = { label: string; command: string }
type SkillRow = {
  slug: string
  name: string
  summary: string
  agents: string
  useWhen: string
  install: Row<InstallRow>[]
  body: string
  sourceUrl: string
  postSlug: string
  updated: string
}

const toSkillRow = (skill: AgentSkill): SkillRow => ({
  slug: skill.slug,
  name: skill.name,
  summary: skill.summary,
  agents: joinParagraphs(skill.agents),
  useWhen: joinParagraphs(skill.useWhen),
  install: toRows(skill.install.map((entry) => ({ ...entry }))),
  body: skill.body,
  sourceUrl: skill.sourceUrl ?? '',
  postSlug: skill.postSlug ?? '',
  updated: skill.updated ?? '',
})

const emptyRow = (): SkillRow => ({
  slug: '',
  name: '',
  summary: '',
  agents: '',
  useWhen: '',
  install: [],
  body: '',
  sourceUrl: '',
  postSlug: '',
  updated: '',
})

/**
 * A command as readers copy it: LF line breaks, no blank lines around it. The indentation stays, the first line's included: a
 * block of YAML or Python loses its structure when only its first line moves.
 */
const commandText = (value: string): string =>
  value
    .replace(/\r\n?/g, '\n')
    .replace(/^(?:[^\S\n]*\n)+/, '')
    .trimEnd()

/** The skill as the backend stores it: every field of the payload is there, an unset one as an empty list, `''` or `null`. */
function toSkill(row: SkillRow): AgentSkill {
  return {
    slug: clean(row.slug),
    name: clean(row.name),
    summary: clean(row.summary),
    agents: lineList(row.agents),
    useWhen: lineList(row.useWhen),
    // Not `clean()`: the line breaks of a command are part of it.
    install: row.install.map(({ value }) => ({
      label: clean(value.label),
      command: commandText(value.command),
    })),
    // Markdown, kept as written like the About body.
    body: row.body.trim() === '' ? '' : row.body.replace(/\s+$/, '').normalize('NFC'),
    sourceUrl: orNull(row.sourceUrl),
    postSlug: orNull(row.postSlug),
    updated: orNull(row.updated),
  }
}

const skillProblems = (row: SkillRow) => ({
  agents: listProblem(row.agents, LIMITS.agents, LIMITS.agent),
  useWhen: listProblem(row.useWhen, LIMITS.useWhen, LIMITS.useWhenItem),
})

/** Checked on what would be sent: `commandText` drops some of these characters from the ends. */
const hidesText = (command: string): boolean => hasHiddenCharacters(commandText(command))

/**
 * The skills for AI agents that the owner shares (not the professional skills of `SkillsForm`): a repeatable list that can be
 * added to, moved and removed from, each with its install commands and an optional Markdown description. A line list or a command
 * the backend would refuse is named next to its box and blocks the save.
 */
export default function AgentSkillsForm({ value, onSave }: { value: AgentSkill[]; onSave: SaveSection }) {
  const t = useTranslations('Admin.settings.agentSkills')
  const { rows, setRows, move, root } = useMovableRows<SkillRow>(() => toRows(value.map(toSkillRow)))
  const save = useSave(onSave)

  const change = (uid: number, edit: (row: SkillRow) => SkillRow) =>
    setRows((current) => current.map((row) => (row.uid === uid ? { ...row, value: edit(row.value) } : row)))
  const patch = (uid: number, fields: Partial<SkillRow>) => change(uid, (row) => ({ ...row, ...fields }))
  const editInstall = (uid: number, edit: (install: Row<InstallRow>[]) => Row<InstallRow>[]) =>
    change(uid, (row) => ({ ...row, install: edit(row.install) }))
  const patchInstall = (uid: number, installUid: number, fields: Partial<InstallRow>) =>
    editInstall(uid, (install) =>
      install.map((entry) => (entry.uid === installUid ? { ...entry, value: { ...entry.value, ...fields } } : entry)),
    )

  const blocked = rows.some(
    ({ value: row }) =>
      Object.values(skillProblems(row)).some((problem) => problem !== null) ||
      row.install.some(({ value }) => hidesText(value.command)),
  )
  const problemText = (problem: ListProblem, length: number, max: number): ReactNode =>
    problem === null ? null : (
      <span className="block font-medium text-red-700">
        {problem === 'tooMany' ? t('tooMany', { max }) : t('tooLong', { length })}
      </span>
    )

  return (
    <form
      ref={root}
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault()
        if (blocked) return
        void save.run({ items: rows.map(({ value: row }) => toSkill(row)) } satisfies AgentSkills)
      }}
    >
      <RepeatableSection
        heading={t('skills')}
        count={rows.length}
        max={LIMITS.items}
        addLabel={t('addSkill')}
        onAdd={() => setRows((current) => [...current, newRow(emptyRow())])}
      >
        {rows.map((row, index) => {
          const skill = row.value
          const problems = skillProblems(skill)
          const name = clean(skill.name) === '' ? t('untitled') : clean(skill.name)
          return (
            <RowFrame
              key={row.uid}
              title={t('skillTitle', { n: index + 1 })}
              onRemove={() => setRows((current) => current.filter((candidate) => candidate.uid !== row.uid))}
            >
              <MoveButtons
                uid={row.uid}
                index={index}
                count={rows.length}
                onMove={move}
                labels={{
                  up: { text: t('moveUp'), aria: t('moveUpAria', { title: name }) },
                  down: { text: t('moveDown'), aria: t('moveDownAria', { title: name }) },
                }}
              />
              <TextField
                label={t('name')}
                value={skill.name}
                onChange={(text) => patch(row.uid, { name: text })}
                required
                maxLength={LIMITS.name}
              />
              <TextField
                label={t('slug')}
                value={skill.slug}
                onChange={(slug) => patch(row.uid, { slug })}
                mono
                required
                maxLength={LIMITS.slug}
                hint={t('slugHint')}
              />
              <TextField
                label={t('summary')}
                value={skill.summary}
                onChange={(summary) => patch(row.uid, { summary })}
                rows={3}
                required
                maxLength={LIMITS.summary}
                hint={t('summaryHint')}
              />
              <TextField
                label={t('agents')}
                value={skill.agents}
                onChange={(agents) => patch(row.uid, { agents })}
                rows={3}
                hint={
                  <>
                    {t('agentsHint', { max: LIMITS.agents, length: LIMITS.agent })}
                    {problemText(problems.agents, LIMITS.agent, LIMITS.agents)}
                  </>
                }
              />
              <TextField
                label={t('useWhen')}
                value={skill.useWhen}
                onChange={(useWhen) => patch(row.uid, { useWhen })}
                rows={4}
                required
                hint={
                  <>
                    {t('useWhenHint', { max: LIMITS.useWhen, length: LIMITS.useWhenItem })}
                    {problemText(problems.useWhen, LIMITS.useWhenItem, LIMITS.useWhen)}
                  </>
                }
              />
              <RepeatableSection
                heading={t('install', { n: index + 1 })}
                count={skill.install.length}
                max={LIMITS.install}
                addLabel={t('addInstall')}
                onAdd={() => editInstall(row.uid, (install) => [...install, newRow({ label: '', command: '' })])}
              >
                {skill.install.map((entry, entryIndex) => (
                  <RowFrame
                    key={entry.uid}
                    title={t('installTitle', { n: entryIndex + 1 })}
                    onRemove={() => editInstall(row.uid, (install) => install.filter((candidate) => candidate.uid !== entry.uid))}
                  >
                    <TextField
                      label={t('installLabel')}
                      value={entry.value.label}
                      onChange={(label) => patchInstall(row.uid, entry.uid, { label })}
                      required
                      maxLength={LIMITS.installLabel}
                      hint={t('installLabelHint')}
                    />
                    <TextField
                      label={t('command')}
                      value={entry.value.command}
                      onChange={(command) => patchInstall(row.uid, entry.uid, { command })}
                      rows={3}
                      mono
                      required
                      maxLength={LIMITS.command}
                      hint={
                        <>
                          {t('commandHint')}
                          {hidesText(entry.value.command) && (
                            <span className="block font-medium text-red-700">{t('commandHidden')}</span>
                          )}
                        </>
                      }
                    />
                  </RowFrame>
                ))}
              </RepeatableSection>
              <div>
                <TextField
                  label={t('body')}
                  value={skill.body}
                  onChange={(body) => patch(row.uid, { body })}
                  rows={12}
                  mono
                  maxLength={LIMITS.body}
                  hint={t('bodyHint')}
                />
                <p className="mt-1 flex flex-wrap items-center justify-between gap-x-4 text-xs text-slate-500">
                  <a href="/admin/posts/import/authoring-prompt" download className="underline">
                    {t('bodyPrompt')}
                  </a>
                  <span aria-live="polite">{t('bodyCount', { count: skill.body.length, max: LIMITS.body })}</span>
                </p>
              </div>
              <TextField
                label={t('sourceUrl')}
                value={skill.sourceUrl}
                onChange={(sourceUrl) => patch(row.uid, { sourceUrl })}
                type="url"
                mono
                maxLength={300}
                hint={t('sourceUrlHint')}
              />
              <TextField
                label={t('postSlug')}
                value={skill.postSlug}
                onChange={(postSlug) => patch(row.uid, { postSlug })}
                mono
                maxLength={LIMITS.postSlug}
                hint={t('postSlugHint')}
              />
              <TextField
                label={t('updated')}
                value={skill.updated}
                onChange={(updated) => patch(row.uid, { updated })}
                type="date"
              />
            </RowFrame>
          )
        })}
      </RepeatableSection>

      <SaveBar state={save} disabled={blocked} />
    </form>
  )
}
