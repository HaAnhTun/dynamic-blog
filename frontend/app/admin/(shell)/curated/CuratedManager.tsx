'use client'

import { useTranslations } from 'next-intl'
import { useId, useRef, useState } from 'react'
import { ActionBar, UNDER_LIST, useUnsavedWarning } from '@/components/admin/ActionBar'
import OrderTools from '@/components/admin/OrderTools'
import { isRedirectError } from '@/components/admin/PostEditor'
import { EmptyState, ErrorAlert, ToneBadge } from '@/components/admin/primitives'
import { button, HINT, LABEL, LIST, META, postStatusLabel, postStatusMark, SELECT } from '@/components/admin/ui'
import { useFocusAfterRemoval } from '@/components/admin/useFocusAfterRemoval'
import { useKeepFocus } from '@/components/admin/useKeepFocus'
import { PlusIcon } from '@/components/icons'
import { type CuratedPost, newestFirst } from './curated'

type Outcome<T> = T | { error: string }

export type CuratedManagerProps = {
  /** The picked posts, in the current public order (any status). */
  featured: CuratedPost[]
  /** Published posts not yet picked, newest first: what "Add post" lists. */
  candidates: CuratedPost[]
  onSave: (postIds: string[]) => Promise<Outcome<CuratedPost[]>>
  onFeature: (postId: string) => Promise<Outcome<CuratedPost>>
  onUnfeature: (postId: string) => Promise<Outcome<CuratedPost>>
}

/** Number of posts the home page takes from the top of the list: POSTS_ON_HOME in app/(site)/page.tsx. */
const HOME_SLOTS = 3

function isError<T>(result: Outcome<T>): result is { error: string } {
  return typeof result === 'object' && result !== null && !Array.isArray(result) && 'error' in result
}

/**
 * The posts the home page shows: the first three PUBLISHED posts, not the first three rows. The home page asks the
 * public API, where drafts are absent, so a draft in second place takes no slot. Computed over
 * the on-screen order: while a reorder is half done, the label shows the home page AFTER saving, and the save bar
 * says plainly it is not saved yet.
 */
function homeIds(items: CuratedPost[]): Set<string> {
  return new Set(
    items
      .filter((post) => post.status === 'PUBLISHED')
      .slice(0, HOME_SLOTS)
      .map((post) => post.id),
  )
}

/**
 * The "Best posts" screen: the picked list by rank with ↑↓,
 * "Remove from Best posts", "Add post", "Save order".
 *
 * Two kinds of action, on purpose: add and remove take effect AT ONCE (feature/unfeature per post, since
 * the ordering command never unpicks a post), while ↑↓ only reorders on screen until
 * "Save order" is pressed (one command that replaces the whole rank list). The line "Unsaved order." names the
 * gap between the two.
 *
 * The add box, the list, then the save bar, which stays in view: it names the unsaved order, says what the last action did, and
 * asks before a link drops the order.
 */
export default function CuratedManager({
  featured,
  candidates: initialCandidates,
  onSave,
  onFeature,
  onUnfeature,
}: CuratedManagerProps) {
  const t = useTranslations('Admin.curated')
  const tStatus = useTranslations('Admin.statuses')
  const id = useId()
  // State, not read from props: updateTag in the action makes the page re-render, but the new props
  // must not overwrite an order that is half sorted. Each saved change is applied from the action result.
  const [items, setItems] = useState(featured)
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

  /**
   * Locks every button until the action finishes, then shows the result in place. Also catches a rejected promise:
   * a throw from an async handler reaches no error boundary, and the author would see nothing. A
   * redirect error is an expired session, the router is navigating on its own: not an error to show.
   */
  async function run<T>(action: () => Promise<Outcome<T>>, apply: (value: T) => string) {
    // Back to the button pressed. "Add" stays locked with nothing selected: the add box, or "Save order" once that box is gone.
    keepFocus(addBox, saveButton)
    setError(null)
    setNotice('')
    setPending(true)
    try {
      const result = await action()
      if (isError(result)) {
        setError(result.error)
        return
      }
      setNotice(apply(result))
    } catch (caught) {
      if (isRedirectError(caught)) return
      console.error('Curated action failed', caught)
      setError(t('unreachable'))
    } finally {
      setPending(false)
    }
  }

  function move(index: number, delta: -1 | 1) {
    const target = index + delta
    if (target < 0 || target >= items.length) return
    const next = [...items]
    ;[next[index], next[target]] = [next[target], next[index]]
    setItems(next)
    setDirty(true)
    setError(null)
    // Screen reader users do not see the row jump: say the new position.
    setNotice(t('movedTo', { title: next[target].title, position: target + 1 }))
  }

  function save() {
    void run(
      () => onSave(items.map((post) => post.id)),
      (saved) => {
        // The list the backend saved, not the list just sent: it includes posts picked elsewhere
        // while this screen was open. Such a post leaves the "Add post" box.
        setItems(saved)
        const chosen = new Set(saved.map((post) => post.id))
        setCandidates((current) => current.filter((post) => !chosen.has(post.id)))
        setDirty(false)
        return t('orderSaved')
      },
    )
  }

  function add() {
    if (selected === '') return
    void run(
      () => onFeature(selected),
      (added) => {
        setItems((current) => [...current.filter((post) => post.id !== added.id), added])
        setCandidates((current) => current.filter((post) => post.id !== added.id))
        setSelected('')
        return t('added', { title: added.title })
      },
    )
  }

  function remove(post: CuratedPost) {
    void run(
      () => onUnfeature(post.id),
      (removed) => {
        // Only on success: if removing fails the row is still there.
        removing(items, removed.id)
        setItems((current) => current.filter((item) => item.id !== removed.id))
        // Only a published post returns to the "Add post" box, in the right place by publish date.
        if (removed.status === 'PUBLISHED') {
          setCandidates((current) => [...current.filter((item) => item.id !== removed.id), removed].sort(newestFirst))
        }
        return t('removed', { title: removed.title })
      },
    )
  }

  const selectId = `${id}-add`
  const hintId = `${id}-add-hint`
  const onHome = homeIds(items)

  return (
    <div ref={containerRef}>
      {/* The picker does not need the full page width: a long title is cut in the closed box, full when open. */}
      <div className="mb-5 max-w-xl">
        {candidates.length === 0 ? (
          <p className={META}>{t('noCandidates')}</p>
        ) : (
          <>
            <label htmlFor={selectId} className={LABEL}>
              {t('addLabel')}
            </label>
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
                {candidates.map((post) => (
                  <option key={post.id} value={post.id}>
                    {post.title}
                  </option>
                ))}
              </select>
              <button type="button" disabled={pending || selected === ''} onClick={add} className={button('secondary')}>
                <PlusIcon />
                {t('add')}
              </button>
            </div>
            <p id={hintId} className={HINT}>
              {t('addHint')}
            </p>
          </>
        )}
      </div>

      {items.length === 0 ? (
        // Focus target when the last row has just been removed (focusTarget: data-empty-list, tabIndex -1).
        <EmptyState focusTarget title={t('emptyTitle')}>
          {/* No candidate means no published post exists: "add from the box above" while that box
              only says "no posts left" is a dead end. */}
          {candidates.length > 0 ? t('emptyBodyAdd') : t('emptyBodyPublishFirst')}
        </EmptyState>
      ) : (
        <ol aria-label={t('orderLabel')} className={LIST}>
          {items.map((post, index) => (
            <li key={post.id} className="flex min-h-12 items-center gap-3 py-1.5">
              {/* The ordinal is for the eye; the <ol> already announces the position to screen readers. It must be the FIRST aria-hidden
                  element of the row: the status mark and the button icons are also aria-hidden, and come after it. Fixed column,
                  right-aligned number: 9 and 10 line up. */}
              <span aria-hidden="true" className="w-5 shrink-0 text-right text-sm tabular-nums text-neutral-500">
                {index + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-x-3.5 sm:flex-row sm:flex-wrap sm:items-center">
                <span data-title className="text-sm leading-5 font-semibold text-neutral-900 [overflow-wrap:anywhere]">
                  {post.title}
                </span>
                {/* In words, not only colour: how the first three posts differ from the rest. */}
                {onHome.has(post.id) && <span className={META}>{t('onHome')}</span>}
                {post.status !== 'PUBLISHED' && (
                  <ToneBadge
                    label={t('notShown', { status: postStatusLabel(post.status, tStatus) })}
                    {...postStatusMark(post.status)}
                  />
                )}
              </div>
              {/* ↑↓ wait for "Save order", while remove takes effect at once. */}
              <OrderTools
                id={post.id}
                index={index}
                count={items.length}
                pending={pending}
                onMove={(delta) => move(index, delta)}
                onRemove={() => remove(post)}
                labels={{
                  up: { text: t('moveUp'), aria: t('moveUpLabel', { title: post.title }) },
                  down: { text: t('moveDown'), aria: t('moveDownLabel', { title: post.title }) },
                  remove: { text: t('remove'), aria: t('removeLabel', { title: post.title }) },
                }}
              />
            </li>
          ))}
        </ol>
      )}

      <div className={items.length > 0 ? UNDER_LIST : 'mt-5'}>
        <ActionBar
          dirty={dirty}
          pending={pending}
          notice={notice}
          moved={notice}
          unsavedText={t('unsaved')}
          hint={items.length === 0 ? t('nothingToSort') : t('saveReminder')}
          error={error === null ? undefined : <ErrorAlert>{error}</ErrorAlert>}
        >
          <button
            ref={saveButton}
            type="button"
            disabled={pending || items.length === 0}
            onClick={save}
            className={button('primary')}
          >
            {t('save')}
          </button>
        </ActionBar>
      </div>
    </div>
  )
}
