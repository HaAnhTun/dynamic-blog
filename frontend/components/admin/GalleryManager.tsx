'use client'

import { useTranslations } from 'next-intl'
import Image from 'next/image'
import { useEffect, useId, useRef, useState } from 'react'
import { Trash2Icon } from '@/components/icons'
import type { Translator } from '@/i18n/translator'
import { mediaPath } from '@/lib/media'
import type { GalleryPhotoAdmin } from '@/lib/types'
import { ActionBar, UNDER_LIST, useUnsavedWarning } from './ActionBar'
import GalleryUploader, {
  PHOTO_FRAME,
  PHOTO_FRAME_SIZES,
  PHOTO_ROW_ASIDE,
  PHOTO_ROW_LAYOUT,
  type PhotoFields,
  type PhotoOutcome,
  PhotoFieldInputs,
  isOutcomeError,
} from './GalleryUploader'
import OrderTools from './OrderTools'
import { isRedirectError } from './PostEditor'
import { EmptyState, ErrorAlert, ToneBadge } from './primitives'
import { button, CONFIRM_PANEL, FOCUS_RING, H2, LIST, META, ROW_DANGER } from './ui'
import { useKeepFocus } from './useKeepFocus'

/** Result of saving the order: every image in the order the backend stored, or an error to show in place. */
export type OrderOutcome = GalleryPhotoAdmin[] | { error: string }
/** Result of a delete: null means deleted (the backend returns 204). */
export type DeleteOutcome = { error: string } | null

export type GalleryManagerProps = {
  /** Every image, hidden ones included, in the current order (`sort_order`, then newest first). */
  photos: GalleryPhotoAdmin[]
  onUpload: (form: FormData) => Promise<PhotoOutcome>
  onSave: (id: string, fields: PhotoFields) => Promise<PhotoOutcome>
  onDelete: (id: string) => Promise<DeleteOutcome>
  /** Must be an exact permutation of EVERY image; a stale list → the "reload the page" sentence. */
  onReorder: (photoIds: string[]) => Promise<OrderOutcome>
}

function fieldsOf(photo: GalleryPhotoAdmin): PhotoFields {
  return {
    altText: photo.image.altText ?? '',
    caption: photo.caption ?? '',
    takenOn: photo.takenOn ?? '',
    published: photo.published,
  }
}

/** Name used to talk about an image (button, message): the saved description, or the original file name when there is none. */
function nameOf(photo: GalleryPhotoAdmin, t: Translator): string {
  return photo.image.altText?.trim() || photo.originalFilename || t('noDescriptionName')
}

/**
 * Calls an action, catching rejected promises too: throwing from an async handler reaches no error boundary,
 * and the author would see nothing (an old bug). undefined when it is a redirect error (expired session):
 * the router is navigating by itself, so it is not an error to show.
 */
async function settle<T>(action: () => Promise<T>, unreachable: string): Promise<T | { error: string } | undefined> {
  try {
    return await action()
  } catch (caught) {
    if (isRedirectError(caught)) return undefined
    console.error('Gallery action failed', caught)
    return { error: unreachable }
  }
}

/**
 * The images screen: the upload area, then the existing images — edit in place (description, caption,
 * capture date, visibility), ↑↓, delete with in-place confirmation, and the save-order button.
 *
 * Edits and deletes take effect immediately; ↑↓ only reorder on screen until the save-order button is pressed, because
 * that command replaces the order of EVERY image at once (a full permutation). So the list here must always be
 * exactly every image: a just-uploaded image is put first right away (where the backend puts it), and the save-order button
 * is locked while a batch is uploading — an image still mid-upload is not in the list yet, and that save would
 * be rejected as if from a stale tab.
 *
 * The save-order button and the status line are in the bar that stays in view: the list can be many screens long. The bar is about the
 * order only; each image keeps its own save button.
 */
export default function GalleryManager({ photos, onUpload, onSave, onDelete, onReorder }: GalleryManagerProps) {
  const t = useTranslations('Admin.gallery.manager')
  const id = useId()
  // State, not read from props: updateTag in the action makes the page re-render, but the new props
  // must not overwrite an order that is half sorted. Each saved change is applied from the action result.
  const [items, setItems] = useState(photos)
  const [dirty, setDirty] = useState(false)
  const [pending, setPending] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const keepFocus = useKeepFocus(pending)
  useUnsavedWarning(dirty)

  /** Locks every button of the grid until the action finishes: clicking twice does not send twice. */
  async function locked<T>(action: () => Promise<T>) {
    keepFocus()
    setError(null)
    setNotice('')
    setPending(true)
    try {
      return await settle(action, t('unreachable'))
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
    // Screen-reader users cannot see the row jump: announce the new position.
    setNotice(t('movedTo', { name: nameOf(next[target], t), position: target + 1 }))
  }

  async function saveOrder() {
    const result = await locked(() => onReorder(items.map((photo) => photo.id)))
    if (result === undefined) return
    if (isOutcomeError(result)) {
      setError(result.error)
      return
    }
    setItems(result)
    setDirty(false)
    setNotice(t('orderSaved'))
  }

  async function save(photo: GalleryPhotoAdmin, fields: PhotoFields) {
    const result = await locked(() => onSave(photo.id, fields))
    if (result !== undefined && !isOutcomeError(result)) {
      setItems((current) => current.map((item) => (item.id === result.id ? result : item)))
      setNotice(t('photoSaved', { name: nameOf(result, t) }))
    }
    return result
  }

  async function remove(photo: GalleryPhotoAdmin) {
    const result = await locked(() => onDelete(photo.id))
    if (result === null) {
      setItems((current) => current.filter((item) => item.id !== photo.id))
      setNotice(t('photoDeleted', { name: nameOf(photo, t) }))
      // The permanent-delete button holding focus leaves the page with its row; without this line focus
      // would fall back to <body>. The list heading is the nearest place left, even when no images remain.
      heading.current?.focus()
    }
    return result
  }

  const headingId = `${id}-heading`
  // Counted over the list currently shown, not props: an image just uploaded, deleted or hidden counts immediately.
  const hiddenCount = items.filter((photo) => !photo.published).length
  const tally =
    hiddenCount > 0 ? t('tallyWithHidden', { count: items.length, hidden: hiddenCount }) : t('tally', { count: items.length })

  return (
    <div className="space-y-10">
      <GalleryUploader
        onUpload={onUpload}
        onUploaded={(photo) => setItems((current) => [photo, ...current.filter((item) => item.id !== photo.id)])}
        onBusyChange={setUploading}
      />

      <section aria-labelledby={headingId}>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 id={headingId} ref={heading} tabIndex={-1} className={`${H2} rounded-sm ${FOCUS_RING}`}>
            {t('heading')}
          </h2>
          {items.length > 0 && <p className={META}>{tally}</p>}
        </div>

        {items.length === 0 ? (
          <EmptyState title={t('emptyTitle')}>
            {t.rich('emptyBody', { nowrap: (chunks) => <span className="whitespace-nowrap">{chunks}</span> })}
          </EmptyState>
        ) : (
          <ol aria-label={t('orderLabel')} className={`mt-3 ${LIST}`}>
            {items.map((photo, index) => (
              <PhotoRow
                key={photo.id}
                photo={photo}
                index={index}
                count={items.length}
                busy={pending}
                onMove={(delta) => move(index, delta)}
                onSave={(fields) => save(photo, fields)}
                onDelete={() => remove(photo)}
              />
            ))}
          </ol>
        )}

        {/* Always present, also with no image: the live region in it says that the last one was deleted. */}
        <div className={items.length > 0 ? UNDER_LIST : notice === '' ? 'sr-only' : 'mt-5'}>
          <ActionBar
            dirty={dirty && items.length > 0}
            pending={pending}
            notice={notice}
            moved={notice}
            unsavedText={t('unsaved')}
            hint={items.length === 0 ? undefined : t('orderHint')}
            error={error === null ? undefined : <ErrorAlert>{error}</ErrorAlert>}
          >
            {items.length > 0 && (
              <button
                type="button"
                disabled={pending || uploading}
                onClick={() => void saveOrder()}
                className={button('primary')}
              >
                {t('saveOrder')}
              </button>
            )}
          </ActionBar>
        </div>
      </section>
    </div>
  )
}

function PhotoRow({
  photo,
  index,
  count,
  busy,
  onMove,
  onSave,
  onDelete,
}: {
  photo: GalleryPhotoAdmin
  /** Position on screen, from 0: changes as soon as ↑↓ is pressed, even before saving. */
  index: number
  count: number
  busy: boolean
  onMove: (delta: -1 | 1) => void
  onSave: (fields: PhotoFields) => Promise<PhotoOutcome | undefined>
  onDelete: () => Promise<DeleteOutcome | undefined>
}) {
  const t = useTranslations('Admin.gallery.manager')
  const id = useId()
  // The boxes being edited, belonging to this image only; kept when the row moves (key is the image id).
  const [fields, setFields] = useState(() => fieldsOf(photo))
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  // Only restore focus after the confirmation step has been opened at least once, not when the page has just loaded.
  const opened = useRef(false)

  // Like DeleteSeries: opening the confirmation step puts focus on cancel (a second Enter on the same spot must be
  // cancel, not delete), and cancelling returns it to the delete button.
  useEffect(() => {
    if (confirming) {
      opened.current = true
      cancel.current?.focus()
    } else if (opened.current) {
      trigger.current?.focus()
    }
  }, [confirming])

  async function save() {
    setError(null)
    const result = await onSave(fields)
    if (result === undefined) return
    if (isOutcomeError(result)) {
      setError(result.error)
      return
    }
    // The values the backend saved (trimmed, a blank box becomes empty), not the string just typed.
    setFields(fieldsOf(result))
  }

  async function confirmDelete() {
    setError(null)
    const result = await onDelete()
    // On success this row leaves the list; only an error is left to show.
    if (result !== undefined && result !== null) setError(result.error)
  }

  function dismiss() {
    setError(null)
    setConfirming(false)
  }

  const name = nameOf(photo, t)
  const promptId = `${id}-prompt`

  return (
    <li className="@container py-4">
      <div className={PHOTO_ROW_LAYOUT}>
        <div className={PHOTO_ROW_ASIDE}>
          <span className={PHOTO_FRAME}>
            <Image
              src={mediaPath(photo.image)}
              alt={photo.image.altText ?? t('noDescriptionAlt')}
              fill
              sizes={PHOTO_FRAME_SIZES}
              className="object-cover"
            />
            {/* The ordinal number is for sighted users; <ol> already announces the position to screen readers. */}
            <span
              aria-hidden="true"
              className="absolute top-2 left-2 min-w-6 rounded bg-neutral-900/80 px-1.5 text-center text-xs leading-5 font-semibold tabular-nums text-white"
            >
              {index + 1}
            </span>
            {/* Real text, not aria-hidden: the status must be read out together with the image. A near-white background
                keeps it readable on any image; the hollow mark of every status, never color alone. */}
            {!photo.published && (
              <span className="absolute bottom-1 left-1 flex rounded bg-white/95 px-1 py-0.5">
                <ToneBadge label={t('hiddenBadge')} tone="text-amber-700" hollow />
              </span>
            )}
          </span>
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <PhotoFieldInputs idPrefix={id} fields={fields} disabled={busy} onChange={setFields} />

          {error !== null && <ErrorAlert>{error}</ErrorAlert>}

          {/* Save on the left; at the right edge the order, then delete. The confirmation step replaces the delete button and spans the
              whole row (w-full wraps to its own line), so the save button stays put while asking. */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || fields.altText.trim() === ''}
              onClick={() => void save()}
              className={button('secondary', 'sm', 'mr-auto')}
            >
              {/* Whitespace goes OUTSIDE the span: the accessible name trims leading/trailing whitespace of each child
                  element, so a leading space inside the span would glue the words together in the button name. */}
              {t('save')} <span className="sr-only">{t('photoSubject', { name })}</span>
            </button>
            <OrderTools
              id={photo.id}
              index={index}
              count={count}
              pending={busy}
              onMove={onMove}
              labels={{
                up: { text: t('moveUp'), aria: t('moveUpLabel', { name }) },
                down: { text: t('moveDown'), aria: t('moveDownLabel', { name }) },
              }}
            />
            {confirming ? (
              <div
                role="group"
                aria-labelledby={promptId}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && !busy) dismiss()
                }}
                className={`w-full ${CONFIRM_PANEL}`}
              >
                <p id={promptId} className="text-sm font-medium text-red-900">
                  {t('deleteQuestion')}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void confirmDelete()}
                    className={button('dangerSolid', 'sm')}
                  >
                    <Trash2Icon />
                    {t('deleteConfirm')}
                  </button>
                  <button ref={cancel} type="button" disabled={busy} onClick={dismiss} className={button('secondary', 'sm')}>
                    {t('cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <button ref={trigger} type="button" disabled={busy} onClick={() => setConfirming(true)} className={ROW_DANGER}>
                <Trash2Icon />
                {t('delete')} <span className="sr-only">{t('photoSubject', { name })}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </li>
  )
}
