'use client'

import { useTranslations } from 'next-intl'
import { useId, useRef, useState } from 'react'
import type { Translator } from '@/i18n/translator'
import { PlusIcon } from '@/components/icons'
import { ActionBar, UNDER_LIST, useUnsavedWarning } from './ActionBar'
import OrderTools from './OrderTools'
import { isRedirectError } from './PostEditor'
import { EmptyState, ErrorAlert, ToneBadge } from './primitives'
import { button, HINT, LABEL, LIST, META, postStatusLabel, postStatusMark, SELECT, WARN_TEXT } from './ui'
import { useFocusAfterRemoval } from './useFocusAfterRemoval'
import { useKeepFocus } from './useKeepFocus'

/**
 * One post on the series parts screen: enough to show, order and send the id, nothing more. This list
 * goes to the browser (props, action results), and a full PostSummary has a description, tags and cover image nobody
 * uses here.
 */
export type SeriesPart = {
  id: string
  title: string
  status: string
  /** Name of ANOTHER series the post belongs to, or null. On save the post is moved to this series. */
  otherSeries: string | null
}

/** Result of the save action: the parts the backend saved, in order, or an error to show in place. */
export type PartsOutcome = SeriesPart[] | { error: string }

export type SeriesPartsManagerProps = {
  /** The current parts, by position. */
  parts: SeriesPart[]
  /** Every post not yet in this series (any status): what the add-post box lists. */
  candidates: SeriesPart[]
  onSave: (postIds: string[]) => Promise<PartsOutcome>
}

/** `SeriesPostsRequest.postIds` in the backend is `@Size(max = 100)`. Blocking here keeps the
 *  101st save from coming back as a "list has changed" sentence for the wrong reason. */
const MAX_PARTS = 100

/** Label of an unpublished part (shared table in ui.ts); null when published, since there is nothing to remind. */
function statusLabel(part: SeriesPart, tStatus: Translator): string | null {
  return part.status === 'PUBLISHED' ? null : postStatusLabel(part.status, tStatus)
}

/** Text of one option in the add-post box: the title, then what to know before adding. */
function optionLabel(part: SeriesPart, t: Translator, tStatus: Translator): string {
  const status = statusLabel(part, tStatus)
  return [
    part.title,
    status === null ? null : `(${status.toLowerCase()})`,
    part.otherSeries === null ? null : t('optionOtherSeries', { name: part.otherSeries }),
  ]
    .filter((piece) => piece !== null)
    .join(' ')
}

function isError(result: PartsOutcome): result is { error: string } {
  return !Array.isArray(result)
}

/**
 * The parts of a series: the add-post box, the list in reading order with ↑↓✕, the save-order
 * button.
 *
 * EVERY change (add, remove, swap) stays on screen until the save-order button is pressed, unlike the featured posts
 * screen: series membership has a single write path, PUT replaces the whole list, so
 * one save sends exactly the list being seen. The save bar names the gap between the two and asks before a link drops it.
 * Saving an unchanged list is still useful: it renumbers 1..n, filling the position holes that a post
 * moved to another series leaves behind.
 */
export default function SeriesPartsManager({ parts, candidates: initialCandidates, onSave }: SeriesPartsManagerProps) {
  const t = useTranslations('Admin.series.parts')
  const tStatus = useTranslations('Admin.statuses')
  const id = useId()
  // State, not read from props: updateTag in the action makes the page re-render, but the new props
  // must not overwrite a list that is half sorted. A successful save applies its own result.
  const [items, setItems] = useState(parts)
  const [candidates, setCandidates] = useState(initialCandidates)
  const [selected, setSelected] = useState('')
  const [dirty, setDirty] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const { containerRef, removing } = useFocusAfterRemoval(items)
  const keepFocus = useKeepFocus(pending)
  const addBox = useRef<HTMLSelectElement>(null)
  const saveButton = useRef<HTMLButtonElement>(null)
  useUnsavedWarning(dirty)

  /** A change in place: no server call yet, only tells screen readers what just happened. */
  function change(nextItems: SeriesPart[], nextCandidates: SeriesPart[], message: string) {
    setItems(nextItems)
    setCandidates(nextCandidates)
    setDirty(true)
    setError(null)
    setNotice(message)
  }

  function move(index: number, delta: -1 | 1) {
    const target = index + delta
    if (target < 0 || target >= items.length) return
    const next = [...items]
    ;[next[index], next[target]] = [next[target], next[index]]
    // Screen-reader users cannot see the row jump: announce the new position.
    change(next, candidates, t('movedTo', { title: next[target].title, position: target + 1 }))
  }

  function remove(part: SeriesPart) {
    // Back to the top of the add-post box with its full label: a mistaken removal can be added back at once, and a post
    // just taken from another series is still in that series until the next save.
    removing(items, part.id)
    change(
      items.filter((item) => item.id !== part.id),
      [part, ...candidates.filter((item) => item.id !== part.id)],
      t('removed', { title: part.title }),
    )
  }

  function add() {
    const part = candidates.find((item) => item.id === selected)
    if (part === undefined || items.length >= MAX_PARTS) return
    // "Add" locks itself with nothing selected: the add box, or "Save order" once that box is gone.
    keepFocus(addBox, saveButton)
    setSelected('')
    change(
      [...items.filter((item) => item.id !== part.id), part],
      candidates.filter((item) => item.id !== part.id),
      t('added', { title: part.title }),
    )
  }

  /**
   * Locks every button until the action finishes, then shows the result in place. Catches rejected promises too: throwing
   * from an async handler reaches no error boundary, and the author would see nothing. A redirect error
   * is an expired session, the router is navigating by itself: not an error to show.
   */
  async function save() {
    keepFocus()
    setError(null)
    setNotice('')
    setPending(true)
    try {
      const result = await onSave(items.map((item) => item.id))
      if (isError(result)) {
        setError(result.error)
        return
      }
      // The list the backend saved, not the list just sent: posts just moved here now
      // belong to this series, so their old series label disappears.
      setItems(result)
      const saved = new Set(result.map((item) => item.id))
      setCandidates((current) => current.filter((item) => !saved.has(item.id)))
      setDirty(false)
      setNotice(t('orderSaved'))
    } catch (caught) {
      if (isRedirectError(caught)) return
      console.error('Series parts action failed', caught)
      setError(t('unreachable'))
    } finally {
      setPending(false)
    }
  }

  const selectId = `${id}-add`
  const hintId = `${id}-add-hint`
  const full = items.length >= MAX_PARTS

  // Same mold as the featured posts screen (CuratedManager): add box, list, save bar. The two admin ordered lists look and behave
  // as one.
  return (
    <div ref={containerRef}>
      {/* The select box does not need to span the column: a long title is cut off in the closed box, shown in full when opened. */}
      <div className="mb-5 max-w-xl">
        {candidates.length === 0 ? (
          <p className={META}>{t('noCandidates')}</p>
        ) : (
          <>
            <label htmlFor={selectId} className={LABEL}>
              {t('addLabel')}
            </label>
            {/* min-w-0: the natural width of a <select> is its longest option, and a long title would push the row sideways. */}
            <div className="flex items-center gap-2">
              <select
                ref={addBox}
                id={selectId}
                value={selected}
                disabled={pending}
                aria-describedby={hintId}
                onChange={(event) => setSelected(event.target.value)}
                className={`${SELECT} min-w-0`}
              >
                <option value="">{t('pickPlaceholder')}</option>
                {candidates.map((part) => (
                  <option key={part.id} value={part.id}>
                    {optionLabel(part, t, tStatus)}
                  </option>
                ))}
              </select>
              <button type="button" disabled={pending || selected === '' || full} onClick={add} className={button('secondary')}>
                <PlusIcon />
                {t('add')}
              </button>
            </div>
            <p id={hintId} className={HINT}>
              {full ? t('fullHint', { max: MAX_PARTS }) : t('addHint')}
            </p>
          </>
        )}
      </div>

      {items.length === 0 ? (
        // Focus target when the last part was just removed (focusTarget: data-empty-list, tabIndex -1).
        <EmptyState focusTarget title={t('emptyTitle')}>
          {/* No candidates means the blog has no posts at all: "add from the box above" when that box only says
              "no posts left" would be a dead end. */}
          {candidates.length > 0 ? t('emptyBodyAdd') : t('emptyBodyWriteFirst')}
        </EmptyState>
      ) : (
        <ol aria-label={t('orderLabel')} className={LIST}>
          {items.map((part, index) => {
            const status = statusLabel(part, tStatus)
            return (
              <li key={part.id} className="flex min-h-12 items-center gap-3 py-1.5">
                {/* The ordinal number is for sighted users; <ol> already announces the position to screen readers. It must be the FIRST
                    aria-hidden element of the row: the status mark and the button icons are also aria-hidden, and come after it. A
                    fixed column, right-aligned numbers: 9 and 10 line up. */}
                <span aria-hidden="true" className="w-5 shrink-0 text-right text-sm tabular-nums text-neutral-500">
                  {index + 1}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-x-3.5 sm:flex-row sm:flex-wrap sm:items-center">
                  <span data-title className="text-sm leading-5 font-semibold text-neutral-900 [overflow-wrap:anywhere]">
                    {part.title}
                  </span>
                  {status !== null && <ToneBadge label={t('notShown', { status })} {...postStatusMark(part.status)} />}
                  {part.otherSeries !== null && (
                    <span className={WARN_TEXT}>{t('otherSeriesNote', { name: part.otherSeries })}</span>
                  )}
                </div>
                <OrderTools
                  id={part.id}
                  index={index}
                  count={items.length}
                  pending={pending}
                  onMove={(delta) => move(index, delta)}
                  onRemove={() => remove(part)}
                  labels={{
                    up: { text: t('moveUp'), aria: t('moveUpLabel', { title: part.title }) },
                    down: { text: t('moveDown'), aria: t('moveDownLabel', { title: part.title }) },
                    remove: { text: t('remove'), aria: t('removeLabel', { title: part.title }) },
                  }}
                />
              </li>
            )
          })}
        </ol>
      )}

      {/* While nothing changed the bar reminds of the screen's easiest mistake: adding a post is not yet putting it into the series. */}
      <div className={items.length > 0 ? UNDER_LIST : 'mt-5'}>
        <ActionBar
          dirty={dirty}
          pending={pending}
          notice={notice}
          moved={notice}
          unsavedText={t('unsaved')}
          hint={t('saveReminder')}
          error={error === null ? undefined : <ErrorAlert>{error}</ErrorAlert>}
        >
          <button ref={saveButton} type="button" disabled={pending} onClick={() => void save()} className={button('primary')}>
            {t('save')}
          </button>
        </ActionBar>
      </div>
    </div>
  )
}
