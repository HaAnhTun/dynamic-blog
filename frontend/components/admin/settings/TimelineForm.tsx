'use client'

import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { useState, type ReactNode } from 'react'
import { TIMELINE_LIMITS, type Timeline, type TimelineEntry, type TimelineKind } from '@/lib/site-content-types'
import { CollapsibleItem } from '../CollapsibleItem'
import { openDetailsAround } from '../open-details'
import { FOCUS_RING, FORM_GRID, META, STATUS_TEXT, button } from '../ui'
import {
  MoveButtons,
  RemoveButton,
  RepeatableSection,
  SaveBar,
  SelectField,
  TextField,
  clean,
  joinParagraphs,
  lineList,
  listProblem,
  newRow,
  orNull,
  toRows,
  useInitialRows,
  useMovableRows,
  useOpenProblems,
  useSave,
  type ListProblem,
  type SaveSection,
} from './fields'

type EntryRow = {
  kind: TimelineKind
  title: string
  org: string
  period: string
  summary: string
  url: string
  location: string
  department: string
  highlights: string
  tech: string
  /** Kept from the stored entry and sent again; only an import sets one, the form can remove it. */
  logo: string | null
}

const MAX_ENTRIES = 30
const KINDS: TimelineKind[] = ['experience', 'education']

const toEntryRow = (entry: TimelineEntry): EntryRow => ({
  kind: entry.kind,
  title: entry.title,
  org: entry.org ?? '',
  period: entry.period ?? '',
  summary: entry.summary,
  url: entry.url ?? '',
  location: entry.location ?? '',
  department: entry.department ?? '',
  highlights: joinParagraphs(entry.highlights ?? []),
  tech: joinParagraphs(entry.tech ?? []),
  logo: entry.logo ?? null,
})

const EMPTY_ROW: EntryRow = {
  kind: 'experience',
  title: '',
  org: '',
  period: '',
  summary: '',
  url: '',
  location: '',
  department: '',
  highlights: '',
  tech: '',
  logo: null,
}

/** The entry as the backend stores it: an empty optional field is left out, never sent as an empty string or an empty list. */
function toEntry(row: EntryRow): TimelineEntry {
  const url = orNull(row.url)
  const location = orNull(row.location)
  const department = orNull(row.department)
  const highlights = lineList(row.highlights)
  const tech = lineList(row.tech)
  return {
    kind: row.kind,
    title: clean(row.title),
    org: orNull(row.org),
    period: orNull(row.period),
    summary: clean(row.summary),
    ...(url === null ? {} : { url }),
    ...(location === null ? {} : { location }),
    ...(department === null ? {} : { department }),
    ...(highlights.length === 0 ? {} : { highlights }),
    ...(tech.length === 0 ? {} : { tech }),
    ...(row.logo === null ? {} : { logo: row.logo }),
  }
}

const entryProblems = (row: EntryRow) => ({
  highlights: listProblem(row.highlights, TIMELINE_LIMITS.highlights, TIMELINE_LIMITS.highlight),
  tech: listProblem(row.tech, TIMELINE_LIMITS.tech, TIMELINE_LIMITS.techItem),
})

/**
 * The journey: a summary and a repeatable list of entries (experience or education), each with every field of the card on the
 * public pages. Lists (highlights, technologies) are edited as lines. Entries can be added, removed and moved; the logo is only
 * ever brought by a ZIP import, so the form keeps the stored one (a save never drops it) and can remove it. A line list the backend
 * would refuse is named next to its box and blocks the save; anything else the backend refuses comes back in the problem list.
 */
export default function TimelineForm({ value, onSave }: { value: Timeline; onSave: SaveSection }) {
  const t = useTranslations('Admin.settings.timeline')
  const [summary, setSummary] = useState(value.experienceSummary)
  const { rows, setRows, move, root } = useMovableRows<EntryRow>(() => toRows(value.entries.map(toEntryRow)))
  const initial = useInitialRows(rows)
  const payload = {
    experienceSummary: clean(summary),
    entries: rows.map(({ value: row }) => toEntry(row)),
  } satisfies Timeline
  const save = useSave(onSave, payload)
  useOpenProblems(root, save.problems)

  const patch = (uid: number, change: Partial<EntryRow>) =>
    setRows((current) => current.map((row) => (row.uid === uid ? { ...row, value: { ...row.value, ...change } } : row)))
  const blocked = rows.some(({ value: row }) => Object.values(entryProblems(row)).some((problem) => problem !== null))
  const kindOptions = KINDS.map((kind) => ({ value: kind, label: t(`kinds.${kind}`) }))
  const problemText = (problem: ListProblem, lengthLimit: number, maxLines: number): ReactNode =>
    problem === null ? null : (
      <span className="block font-medium text-red-700">
        {problem === 'tooMany' ? t('tooMany', { max: maxLines }) : t('tooLong', { length: lengthLimit })}
      </span>
    )

  return (
    <form
      ref={root}
      className="space-y-8"
      onInvalidCapture={(event) => openDetailsAround(event.target)}
      onSubmit={(event) => {
        event.preventDefault()
        if (blocked) return
        void save.run(payload)
      }}
    >
      <TextField
        label={t('summary')}
        value={summary}
        onChange={setSummary}
        rows={3}
        maxLength={TIMELINE_LIMITS.summary}
        hint={t('summaryHint')}
      />

      <RepeatableSection
        variant="section"
        heading={t('entries')}
        count={rows.length}
        max={MAX_ENTRIES}
        addLabel={t('addEntry')}
        onAdd={() => setRows((current) => [...current, newRow({ ...EMPTY_ROW })])}
      >
        {rows.map((row, index) => {
          const entry = row.value
          const problems = entryProblems(entry)
          const name = clean(entry.title) === '' ? t('untitled') : clean(entry.title)
          return (
            <CollapsibleItem
              key={row.uid}
              position={index + 1}
              name={clean(entry.title)}
              detail={[clean(entry.org), clean(entry.period)].filter((part) => part !== '').join(', ')}
              problem={Object.values(problems).some((problem) => problem !== null)}
              defaultOpen={initial.size === 1}
              isNew={!initial.has(row.uid)}
              pointer={`/entries/${index}`}
              tools={
                <>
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
                  <RemoveButton
                    title={t('entryTitle', { n: index + 1 })}
                    onRemove={() => setRows((current) => current.filter((candidate) => candidate.uid !== row.uid))}
                  />
                </>
              }
            >
              <div className={FORM_GRID}>
                <TextField
                  label={t('title')}
                  span={3}
                  value={entry.title}
                  onChange={(title) => patch(row.uid, { title })}
                  required
                  maxLength={120}
                />
                <TextField
                  label={t('org')}
                  span={3}
                  value={entry.org}
                  onChange={(org) => patch(row.uid, { org })}
                  maxLength={120}
                />
                <SelectField
                  label={t('kind')}
                  span={2}
                  value={entry.kind}
                  onChange={(kind) => patch(row.uid, { kind: kind as TimelineKind })}
                  options={kindOptions}
                />
                <TextField
                  label={t('period')}
                  span={2}
                  value={entry.period}
                  onChange={(period) => patch(row.uid, { period })}
                  maxLength={60}
                  hint={t('periodHint')}
                />
                <TextField
                  label={t('location')}
                  span={2}
                  value={entry.location}
                  onChange={(location) => patch(row.uid, { location })}
                  maxLength={TIMELINE_LIMITS.location}
                />
                <TextField
                  label={t('department')}
                  span={2}
                  value={entry.department}
                  onChange={(department) => patch(row.uid, { department })}
                  maxLength={TIMELINE_LIMITS.department}
                />
                <TextField
                  label={t('url')}
                  span={4}
                  value={entry.url}
                  onChange={(url) => patch(row.uid, { url })}
                  type="url"
                  mono
                  maxLength={300}
                  hint={t('urlHint')}
                />
                <TextField
                  label={t('entrySummary')}
                  value={entry.summary}
                  onChange={(text) => patch(row.uid, { summary: text })}
                  rows={3}
                  maxLength={TIMELINE_LIMITS.summary}
                />
                <TextField
                  label={t('highlights')}
                  span={4}
                  value={entry.highlights}
                  onChange={(highlights) => patch(row.uid, { highlights })}
                  rows={5}
                  hint={
                    <>
                      {t('highlightsHint', { max: TIMELINE_LIMITS.highlights, length: TIMELINE_LIMITS.highlight })}
                      {problemText(problems.highlights, TIMELINE_LIMITS.highlight, TIMELINE_LIMITS.highlights)}
                    </>
                  }
                />
                <TextField
                  label={t('tech')}
                  span={2}
                  value={entry.tech}
                  onChange={(tech) => patch(row.uid, { tech })}
                  rows={5}
                  hint={
                    <>
                      {t('techHint', { max: TIMELINE_LIMITS.tech, length: TIMELINE_LIMITS.techItem })}
                      {problemText(problems.tech, TIMELINE_LIMITS.techItem, TIMELINE_LIMITS.tech)}
                    </>
                  }
                />
                <section
                  aria-label={t('logoHeading')}
                  tabIndex={-1}
                  className={`space-y-2 rounded-sm sm:col-span-6 ${FOCUS_RING}`}
                >
                  {entry.logo !== null ? (
                    <div className="flex items-center gap-4">
                      <Image
                        src={entry.logo}
                        alt=""
                        width={96}
                        height={96}
                        unoptimized
                        className="h-16 w-16 rounded-md border border-neutral-200 bg-white object-contain p-1"
                      />
                      <button
                        type="button"
                        onClick={(event) => {
                          // The button goes away with the logo: its section takes the focus.
                          event.currentTarget.closest('section')?.focus()
                          patch(row.uid, { logo: null })
                        }}
                        className={button('danger', 'sm')}
                      >
                        {t('logoRemove')}
                      </button>
                    </div>
                  ) : (
                    <p className={STATUS_TEXT}>{t('logoNone')}</p>
                  )}
                  <p className={META}>{t('logoHint')}</p>
                </section>
              </div>
            </CollapsibleItem>
          )
        })}
      </RepeatableSection>

      <SaveBar state={save} disabled={blocked} />
    </form>
  )
}
