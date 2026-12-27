'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { SectionSaved, SettingsError } from '@/app/admin/(shell)/settings/actions'
import { isRedirectError } from '../redirect-error'
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon, XIcon } from '@/components/icons'
import { ActionBar, useUnsavedWarning } from '../ActionBar'
import { openItemsAt } from '../open-details'
import { ErrorAlert } from '../primitives'
import {
  H2,
  HINT,
  ICON_BUTTON,
  INPUT,
  INPUT_MONO,
  LABEL,
  SELECT,
  SPAN,
  STATUS_TEXT,
  WAITING,
  button,
  type FieldSpan,
} from '../ui'
import type { Problem } from './json-text'

/** What a section editor calls to save: the page binds the key and the locale into it. */
export type SaveSection = (payload: unknown) => Promise<SectionSaved | SettingsError>

export type SaveState = {
  pending: boolean
  error: string | null
  problems: Problem[]
  notice: string
  /** The form holds something the last save did not get. */
  dirty: boolean
  run: (payload: unknown) => Promise<boolean>
}

/**
 * The submit cycle shared by every editor: a pending guard, the error or the refused-content problems in place, a saved notice.
 * Catches rejected promises too (an action that throws reaches no error boundary); a redirect error is the router leaving for
 * the login page, not something to show.
 *
 * `payload` is what the form would send now: compared with what it held at first and then with the last successful save, it tells
 * whether something is unsaved, and closing the tab asks first. A form that does not give it never says "unsaved changes". Save is not
 * disabled when nothing changed: for a language with no saved row, saving the untouched defaults is what creates it.
 */
export function useSave(onSave: SaveSection, payload?: unknown): SaveState {
  const t = useTranslations('Admin.settings')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [problems, setProblems] = useState<Problem[]>([])
  const [notice, setNotice] = useState('')
  const current = payload === undefined ? null : JSON.stringify(payload)
  const [stored, setStored] = useState(current)
  const dirty = current !== stored
  useUnsavedWarning(dirty)

  async function run(sent: unknown): Promise<boolean> {
    if (pending) return false
    setPending(true)
    setError(null)
    setProblems([])
    setNotice('')
    try {
      const result = await onSave(sent)
      if ('error' in result) {
        setError(result.error)
        setProblems(result.problems ?? [])
        return false
      }
      if (current !== null) setStored(JSON.stringify(sent))
      setNotice(t('saved'))
      return true
    } catch (caught) {
      if (isRedirectError(caught)) return false
      console.error('Site content save failed', caught)
      setError(t('errors.unreachable'))
      return false
    } finally {
      setPending(false)
    }
  }
  return { pending, error, problems, notice, dirty, run }
}

export function ProblemList({ problems }: { problems: Problem[] }) {
  if (problems.length === 0) return null
  return (
    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-red-800">
      {problems.map((problem, index) => (
        <li key={index}>
          {problem.pointer !== null && <code className="font-mono text-[13px]">{problem.pointer || '/'}</code>}
          {problem.pointer !== null && ' '}
          {problem.reason}
        </li>
      ))}
    </ul>
  )
}

/** The save bar of a section: the error and the problem list, the submit button, what is unsaved and what was saved. */
export function SaveBar({
  state,
  disabled = false,
  details,
}: {
  state: SaveState
  disabled?: boolean
  /** Shown under the error instead of the plain problem list. */
  details?: ReactNode
}) {
  const t = useTranslations('Admin.settings')
  return (
    <ActionBar
      dirty={state.dirty}
      pending={state.pending}
      notice={state.notice}
      error={
        state.error === null ? null : (
          <>
            <ErrorAlert>{state.error}</ErrorAlert>
            {details ?? <ProblemList problems={state.problems} />}
          </>
        )
      }
    >
      {/* While saving it is not `disabled`: that would drop the focus. `run` ignores a second press. */}
      <button
        type="submit"
        disabled={disabled}
        aria-disabled={state.pending || undefined}
        className={button('primary', 'md', WAITING)}
      >
        {t('save')}
      </button>
    </ActionBar>
  )
}

type FieldProps = {
  label: string
  value: string
  onChange: (value: string) => void
  hint?: ReactNode
  maxLength?: number
  required?: boolean
  mono?: boolean
  /** Rows of a multi-line box; a single-line input when absent. */
  rows?: number
  type?: 'text' | 'email' | 'url' | 'date'
  /** Columns taken in a FORM_GRID. */
  span?: FieldSpan
  /** Says beside the label that the field may stay empty. Not part of the label: that stays the name of the field. */
  optional?: boolean
  /** The place in a grid of its own, instead of `span`. */
  className?: string
}

export function TextField({
  label,
  value,
  onChange,
  hint,
  maxLength,
  required,
  mono,
  rows,
  type = 'text',
  span = 6,
  optional = false,
  className,
}: FieldProps) {
  const t = useTranslations('Admin.common')
  const id = useId()
  const hintId = `${id}-hint`
  const optionalId = `${id}-optional`
  const described = [optional ? optionalId : null, hint === undefined ? null : hintId].filter((part) => part !== null).join(' ')
  const common = {
    id,
    value,
    maxLength,
    required,
    spellCheck: mono ? false : undefined,
    'aria-describedby': described === '' ? undefined : described,
    className: mono ? INPUT_MONO : INPUT,
  }
  return (
    <div className={`min-w-0 ${className ?? SPAN[span]}`}>
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        <label htmlFor={id} className={LABEL}>
          {label}
        </label>
        {optional && (
          <span id={optionalId} className="text-[13px] text-neutral-600">
            {t('optional')}
          </span>
        )}
      </div>
      {rows === undefined ? (
        <input {...common} type={type} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <textarea {...common} rows={rows} onChange={(event) => onChange(event.target.value)} />
      )}
      {hint !== undefined && (
        <p id={hintId} className={HINT}>
          {hint}
        </p>
      )}
    </div>
  )
}

export function SelectField({
  label,
  value,
  onChange,
  options,
  span = 6,
  className,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
  /** Columns taken in a FORM_GRID. */
  span?: FieldSpan
  /** The place in a grid of its own, instead of `span`. */
  className?: string
}) {
  const id = useId()
  return (
    <div className={`min-w-0 ${className ?? SPAN[span]}`}>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={SELECT}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  )
}

/** A value for the payload: the backend refuses control characters (line breaks included) and surrounding whitespace. */
export const clean = (value: string): string => value.replace(/\s*[\r\n]+\s*/g, ' ').trim()
/** An empty box means "not set" for the nullable fields. */
export const orNull = (value: string): string | null => (clean(value) === '' ? null : clean(value))

/** Rows with a stable key: the rows of a repeatable list can be removed from the middle, an index would mix up their boxes. */
export type Row<T> = { uid: number; value: T }
let nextUid = 1
export const toRows = <T,>(values: T[]): Row<T>[] => values.map((value) => ({ uid: nextUid++, value }))
export const newRow = <T,>(value: T): Row<T> => ({ uid: nextUid++, value })

/** The keys of the rows that were there at first: any other row was added on this page and opens by itself (CollapsibleItem). */
export function useInitialRows<T>(rows: Row<T>[]): ReadonlySet<number> {
  const [initial] = useState(() => new Set(rows.map((row) => row.uid)))
  return initial
}

/** Opens the items the backend refused something in, once the answer is there. */
export function useOpenProblems(root: RefObject<HTMLElement | null>, problems: Problem[]): void {
  useEffect(() => {
    openItemsAt(
      root.current,
      problems.map((problem) => problem.pointer),
    )
  }, [problems, root])
}

/** A paragraph list in one box: one paragraph per line (a paragraph cannot contain a line break). */
export const joinParagraphs = (paragraphs: string[]): string => paragraphs.join('\n')
export const splitParagraphs = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((p) => p.trim())
    .filter((p) => p !== '')

/**
 * A repeatable list: heading, the rows, an add button. When a row is removed, focus moves to the add button: the remove button that
 * held it left the page with its row.
 *
 * `variant`: `section` is the list a form is about, with a section heading and how many there may be; `nested` is a list inside one item,
 * told apart by a line on its left and a quiet button instead of one more box.
 */
export function RepeatableSection({
  heading,
  count,
  max,
  addLabel,
  onAdd,
  variant = 'plain',
  children,
}: {
  heading: string
  count: number
  max: number
  addLabel: string
  onAdd: () => void
  variant?: 'plain' | 'section' | 'nested'
  children: ReactNode
}) {
  const t = useTranslations('Admin.settings')
  const id = useId()
  const addButton = useRef<HTMLButtonElement>(null)
  const previous = useRef(count)
  useEffect(() => {
    if (count < previous.current) addButton.current?.focus()
    previous.current = count
  }, [count])
  const Heading = variant === 'section' ? 'h2' : 'h3'
  return (
    <section aria-labelledby={id} className={variant === 'nested' ? 'sm:col-span-6' : 'space-y-3'}>
      <div className="flex items-baseline justify-between gap-3">
        <Heading id={id} className={variant === 'section' ? H2 : LABEL}>
          {heading}
        </Heading>
        {variant === 'section' && <p className="text-[13px] text-neutral-600">{t('listCount', { count, max })}</p>}
      </div>
      <div className={variant === 'nested' ? 'space-y-4 border-l-2 border-neutral-300 pl-4' : 'space-y-2'}>
        {children}
        <div className={`flex flex-wrap items-center gap-3 ${variant === 'nested' ? '-ml-2' : 'pt-1'}`}>
          <button
            ref={addButton}
            type="button"
            onClick={onAdd}
            disabled={count >= max}
            className={variant === 'nested' ? button('ghost', 'sm', 'px-2!') : button('secondary')}
          >
            <PlusIcon />
            {addLabel}
          </button>
          {count >= max && <p className={STATUS_TEXT}>{t('listFull', { max })}</p>}
        </div>
      </div>
    </section>
  )
}

/** The icon that removes a row of a form. Nothing is lost until the form is saved, so it does not ask and is not red. */
export function RemoveButton({ title, onRemove, nested = false }: { title: string; onRemove: () => void; nested?: boolean }) {
  const t = useTranslations('Admin.settings')
  return (
    <button type="button" onClick={onRemove} aria-label={t('removeAria', { title })} title={t('remove')} className={ICON_BUTTON}>
      {nested ? <XIcon /> : <Trash2Icon />}
    </button>
  )
}

/** A list of single-line values edited in one box: one per line, trimmed, blank lines dropped. */
export const lineList = (text: string): string[] => splitParagraphs(text).map(clean)

export type ListProblem = 'tooMany' | 'tooLong' | null

/** What the backend would refuse in a line list, found before sending. */
export function listProblem(text: string, maxLines: number, maxLength: number): ListProblem {
  const items = lineList(text)
  if (items.length > maxLines) return 'tooMany'
  if (items.some((item) => item.length > maxLength)) return 'tooLong'
  return null
}

export type MoveDirection = 'up' | 'down'

/**
 * Rows that can be moved. After a move the focus goes back to a move button of the row (the one in the same direction, or the
 * other when the row reached the end of the list): the button that held it moved with its row. `root` is the element around them.
 */
export function useMovableRows<T>(initial: () => Row<T>[]) {
  const [rows, setRows] = useState<Row<T>[]>(initial)
  const moved = useRef<{ uid: number; direction: MoveDirection } | null>(null)
  const root = useRef<HTMLFormElement>(null)

  useEffect(() => {
    const target = moved.current
    if (target === null) return
    moved.current = null
    const buttons = Array.from(
      root.current?.querySelectorAll<HTMLButtonElement>(
        `[data-move-index="${rows.findIndex((row) => row.uid === target.uid)}"]`,
      ) ?? [],
    )
    const wanted = buttons.find(
      (candidate) => candidate.dataset.moveDirection === target.direction && candidate.ariaDisabled !== 'true',
    )
    ;(wanted ?? buttons.find((candidate) => candidate.ariaDisabled !== 'true'))?.focus()
  }, [rows])

  const move = (uid: number, direction: MoveDirection) => {
    setRows((current) => {
      const index = current.findIndex((row) => row.uid === uid)
      const target = direction === 'up' ? index - 1 : index + 1
      if (index === -1 || target < 0 || target >= current.length) return current
      const next = [...current]
      ;[next[index], next[target]] = [next[target]!, next[index]!]
      return next
    })
    moved.current = { uid, direction }
  }
  return { rows, setRows, move, root }
}

/**
 * Up and down as icons, side by side. At the ends of the list the button is `aria-disabled`, not `disabled`: a disabled button drops the
 * focus of whoever pressed it to get there. The name says which row moves; `text` is what a mouse is told.
 */
export function MoveButtons({
  uid,
  index,
  count,
  onMove,
  labels,
}: {
  uid: number
  index: number
  count: number
  onMove: (uid: number, direction: MoveDirection) => void
  labels: Record<MoveDirection, { text: string; aria: string }>
}) {
  return (['up', 'down'] as const).map((direction) => {
    const atEnd = direction === 'up' ? index === 0 : index === count - 1
    return (
      <button
        key={direction}
        type="button"
        // The position, not the uid: the uids of the server and of the browser come from two counters, so the HTML would not match.
        data-move-index={index}
        data-move-direction={direction}
        aria-disabled={atEnd || undefined}
        onClick={() => {
          if (!atEnd) onMove(uid, direction)
        }}
        aria-label={labels[direction].aria}
        title={labels[direction].text}
        className={ICON_BUTTON}
      >
        {direction === 'up' ? <ArrowUpIcon /> : <ArrowDownIcon />}
      </button>
    )
  })
}
