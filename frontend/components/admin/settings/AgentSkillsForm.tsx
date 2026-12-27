'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useState, type ReactNode } from 'react'
import { hasHiddenCharacters } from '@/lib/hidden-characters'
import { AGENT_SKILL_LIMITS as LIMITS, type AgentSkill, type AgentSkills } from '@/lib/site-content-types'
import { CollapsibleItem } from '../CollapsibleItem'
import { openDetailsAround, openItemsAt } from '../open-details'
import { FORM_GRID, META, TEXT_LINK } from '../ui'
import {
  MoveButtons,
  RemoveButton,
  RepeatableSection,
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
 * added to, moved and removed from, each with its install commands and an optional Markdown description. A line list or a
 * command the backend would refuse is named next to its box and blocks the save.
 *
 * A skill is about 900px of fields, so each one is a line that opens. What stops a save never hides in a closed one: a required field left
 * empty and a problem the backend points at open their item, and a refused line list is marked on the line itself.
 */
export default function AgentSkillsForm({ value, onSave }: { value: AgentSkill[]; onSave: SaveSection }) {
  const t = useTranslations('Admin.settings.agentSkills')
  const { rows, setRows, move, root } = useMovableRows<SkillRow>(() => toRows(value.map(toSkillRow)))
  // What was there at first; anything else was added here and opens by itself.
  const [initial] = useState(() => new Set(rows.map((row) => row.uid)))
  const payload = { items: rows.map(({ value: row }) => toSkill(row)) } satisfies AgentSkills
  const save = useSave(onSave, payload)

  useEffect(() => {
    openItemsAt(
      root.current,
      save.problems.map((problem) => problem.pointer),
    )
  }, [save.problems, root])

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
      onInvalidCapture={(event) => openDetailsAround(event.target)}
      onSubmit={(event) => {
        event.preventDefault()
        if (blocked) return
        void save.run(payload)
      }}
    >
      <RepeatableSection
        variant="section"
        heading={t('skills')}
        count={rows.length}
        max={LIMITS.items}
        addLabel={t('addSkill')}
        onAdd={() => setRows((current) => [...current, newRow(emptyRow())])}
      >
        {rows.map((row, index) => {
          const skill = row.value
          const problems = skillProblems(skill)
          const name = clean(skill.name)
          const subject = name === '' ? t('untitled') : name
          return (
            <CollapsibleItem
              key={row.uid}
              position={index + 1}
              name={name}
              detail={clean(skill.slug)}
              problem={
                Object.values(problems).some((problem) => problem !== null) ||
                skill.install.some((entry) => hidesText(entry.value.command))
              }
              defaultOpen={initial.size === 1}
              isNew={!initial.has(row.uid)}
              pointer={`/items/${index}`}
              tools={
                <>
                  <MoveButtons
                    uid={row.uid}
                    index={index}
                    count={rows.length}
                    onMove={move}
                    labels={{
                      up: { text: t('moveUp'), aria: t('moveUpAria', { title: subject }) },
                      down: { text: t('moveDown'), aria: t('moveDownAria', { title: subject }) },
                    }}
                  />
                  <RemoveButton
                    title={t('skillTitle', { n: index + 1 })}
                    onRemove={() => setRows((current) => current.filter((candidate) => candidate.uid !== row.uid))}
                  />
                </>
              }
            >
              <div className={FORM_GRID}>
                <TextField
                  label={t('name')}
                  span={3}
                  value={skill.name}
                  onChange={(text) => patch(row.uid, { name: text })}
                  required
                  maxLength={LIMITS.name}
                />
                <TextField
                  label={t('slug')}
                  span={3}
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
                  rows={2}
                  required
                  maxLength={LIMITS.summary}
                  hint={t('summaryHint')}
                />
                <TextField
                  label={t('agents')}
                  span={2}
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
                  span={4}
                  value={skill.useWhen}
                  onChange={(useWhen) => patch(row.uid, { useWhen })}
                  rows={3}
                  required
                  hint={
                    <>
                      {t('useWhenHint', { max: LIMITS.useWhen, length: LIMITS.useWhenItem })}
                      {problemText(problems.useWhen, LIMITS.useWhenItem, LIMITS.useWhen)}
                    </>
                  }
                />
                <RepeatableSection
                  variant="nested"
                  heading={t('install', { n: index + 1 })}
                  count={skill.install.length}
                  max={LIMITS.install}
                  addLabel={t('addInstall')}
                  onAdd={() => editInstall(row.uid, (install) => [...install, newRow({ label: '', command: '' })])}
                >
                  {skill.install.map((entry, entryIndex) => (
                    <div
                      key={entry.uid}
                      role="group"
                      aria-label={t('installTitle', { n: entryIndex + 1 })}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-3 sm:grid-cols-[10rem_minmax(0,1fr)_auto]"
                    >
                      <TextField
                        label={t('installLabel')}
                        className="col-start-1 row-start-1 sm:row-auto"
                        value={entry.value.label}
                        onChange={(label) => patchInstall(row.uid, entry.uid, { label })}
                        required
                        maxLength={LIMITS.installLabel}
                        hint={t('installLabelHint')}
                      />
                      <TextField
                        label={t('command')}
                        className="col-span-2 sm:col-span-1"
                        value={entry.value.command}
                        onChange={(command) => patchInstall(row.uid, entry.uid, { command })}
                        rows={2}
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
                      <div className="col-start-2 row-start-1 mt-[1.625rem] sm:col-start-3">
                        <RemoveButton
                          nested
                          title={t('installTitle', { n: entryIndex + 1 })}
                          onRemove={() =>
                            editInstall(row.uid, (install) => install.filter((candidate) => candidate.uid !== entry.uid))
                          }
                        />
                      </div>
                    </div>
                  ))}
                </RepeatableSection>
                <div className="sm:col-span-6">
                  <TextField
                    label={t('body')}
                    optional
                    value={skill.body}
                    onChange={(body) => patch(row.uid, { body })}
                    rows={6}
                    mono
                    maxLength={LIMITS.body}
                    hint={
                      <>
                        {t('bodyHint')}{' '}
                        <a href="/admin/posts/import/authoring-prompt" download className={TEXT_LINK}>
                          {t('bodyPrompt')}
                        </a>
                      </>
                    }
                  />
                  <p aria-live="polite" className={`mt-1 text-right ${META}`}>
                    {t('bodyCount', { count: skill.body.length, max: LIMITS.body })}
                  </p>
                </div>
                <TextField
                  label={t('sourceUrl')}
                  span={4}
                  optional
                  value={skill.sourceUrl}
                  onChange={(sourceUrl) => patch(row.uid, { sourceUrl })}
                  type="url"
                  mono
                  maxLength={300}
                  hint={t('sourceUrlHint')}
                />
                <TextField
                  label={t('postSlug')}
                  span={4}
                  optional
                  value={skill.postSlug}
                  onChange={(postSlug) => patch(row.uid, { postSlug })}
                  mono
                  maxLength={LIMITS.postSlug}
                  hint={t('postSlugHint')}
                />
                <TextField
                  label={t('updated')}
                  span={2}
                  optional
                  value={skill.updated}
                  onChange={(updated) => patch(row.uid, { updated })}
                  type="date"
                />
              </div>
            </CollapsibleItem>
          )
        })}
      </RepeatableSection>

      <SaveBar state={save} disabled={blocked} />
    </form>
  )
}
