'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import {
  ArchiveIcon,
  ArrowDownIcon,
  ArrowUpRightIcon,
  CheckIcon,
  EyeIcon,
  StarIcon,
  Trash2Icon,
  UploadIcon,
} from '@/components/icons'
import { ErrorAlert } from './primitives'
import { usePostList, type BulkOutcome, type ListPost } from './PostListActions'
import { MENU_ITEM, MENU_ITEM_DANGER, MenuDivider, RowMenu } from './RowMenu'
import { button, CONFIRM_PANEL, ICON_BUTTON, TABLE_ROW, WAITING } from './ui'
import { focusStayedIn, useRowAction } from './useRowAction'

/** Same path as the bulk bar: one id, the right translated sentence and the right cache. */
function outcomeFor(id: string, result: Exclude<BulkOutcome, { error: string }>): 'done' | 'skipped' | string {
  if (result.done.includes(id)) return 'done'
  if (result.skipped.includes(id)) return 'skipped'
  return result.failed.find((failure) => failure.id === id)?.error ?? 'skipped'
}

/** Column count of the table: the confirmation row and the error row span its full width. */
const COLUMNS = 6

/**
 * One post of the post list: the cells the server drew (`children`), the cell with its actions, and a second table row for what an
 * action asks or answers. On screen are the title (the edit link, among the cells), one icon that opens the post as readers see it, and
 * the menu button; the rest is in the menu: preview, view on the blog, ZIP download, publish or unpublish, featured, delete, so there is
 * no need to open the editor just to do one thing. Every accessible name carries the post title in ONE sr-only span (Chrome inserts
 * whitespace around each sr-only span, so splitting the name into several spans breaks the name): twenty delete buttons with the same
 * name are twenty buttons that cannot be told apart.
 *
 * Publish/unpublish and delete go through exactly the bulk actions (with one id), featured goes through the action of the
 * featured posts screen. The result goes to the list's shared notification line (PostListActions); errors sit right under the row.
 *
 * Focus: an action closes the menu, which gives the focus back to the menu button. A row that moves (sorting by recently edited) makes
 * the browser drop focus: it is put back on that very button. Delete asks in the row below, with the focus on Cancel; cancelling goes back
 * to the menu button. A row that vanishes (deleted, or leaving the filter being viewed): PostListActions moves focus to the
 * notification line.
 */
export default function PostRow({ post, slug, children }: { post: ListPost; slug: string; children: ReactNode }) {
  const t = useTranslations('Admin.posts.row')
  const tMeta = useTranslations('Admin.dashboard.meta')
  const { author, onSetPublished, onDelete, onFeature, onUnfeature, announce, expectRemoval } = usePostList()
  const id = useId()
  const action = useRowAction('Post row action')
  const [confirming, setConfirming] = useState(false)
  const [deleted, setDeleted] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  // The button needing focus after the next render: Cancel exists only once the render is done.
  const focusNext = useRef<'menu' | 'cancel' | null>(null)
  // An action ran whose new status the server will redraw; see the status effect below.
  const awaiting = useRef(false)

  const published = post.status === 'PUBLISHED'
  const quoted = `“${post.title}”`

  useEffect(() => {
    const target = focusNext.current
    if (target === null) return
    focusNext.current = null
    ;(target === 'menu' ? menuButton : cancelButton).current?.focus()
  })

  // The new status arrives from the server. Only when focus has fallen back to <body> (the row just moved);
  // someone who Tabbed elsewhere while waiting is left alone.
  useEffect(() => {
    if (!awaiting.current) return
    awaiting.current = false
    if (focusStayedIn(null)) menuButton.current?.focus()
  }, [post.status, post.featured])

  /** Runs an action that may make the row leave the page or move; `false` from `apply` means "nothing changed". */
  async function perform(
    kind: 'publish' | 'feature' | 'delete',
    call: () => Promise<BulkOutcome | { id: string } | { error: string }>,
    apply: (result: BulkOutcome | { id: string }) => boolean,
  ) {
    if (action.busy()) return
    announce('')
    expectRemoval([post.id])
    awaiting.current = kind !== 'delete'
    let changed = false
    await action.run(call, (result) => {
      if (result !== null) changed = apply(result)
    })
    if (!changed) {
      expectRemoval(false)
      awaiting.current = false
    }
  }

  function togglePublished() {
    void perform(
      'publish',
      () => onSetPublished([post.id], !published),
      (result) => {
        if (!('done' in result)) return false
        const outcome = outcomeFor(post.id, result)
        if (outcome === 'done') announce(t(published ? 'announceUnpublished' : 'announcePublished', { title: quoted }))
        else if (outcome === 'skipped') announce(t(published ? 'skippedUnpublished' : 'skippedPublished', { title: quoted }))
        else action.setError(outcome)
        return outcome === 'done'
      },
    )
  }

  function toggleFeatured() {
    if (onFeature === undefined || onUnfeature === undefined) return
    void perform(
      'feature',
      () => (post.featured ? onUnfeature(post.id) : onFeature(post.id)),
      () => {
        announce(t(post.featured ? 'announceUnfeatured' : 'announceFeatured', { title: quoted }))
        return true
      },
    )
  }

  function remove() {
    void perform(
      'delete',
      () => onDelete([post.id]),
      (result) => {
        if (!('done' in result)) return false
        const outcome = outcomeFor(post.id, result)
        if (outcome === 'done' || outcome === 'skipped') {
          announce(t(outcome === 'done' ? 'announceDeleted' : 'announceDeletedElsewhere', { title: quoted }))
          // The row is about to vanish when the server redraws (refresh after it was deleted elsewhere): do not redraw the buttons.
          setDeleted(true)
          return true
        }
        action.setError(outcome)
        // While pending the delete button keeps focus (aria-disabled); on failure focus goes to cancel, Shift+Tab is retry.
        focusNext.current = 'cancel'
        return false
      },
    )
  }

  function closeConfirm() {
    if (action.busy()) return
    action.setError(null)
    focusNext.current = 'menu'
    setConfirming(false)
  }

  if (deleted) return null

  const busy = action.pending || undefined
  const promptId = `${id}-prompt`

  const editBase = `/admin/posts/${encodeURIComponent(post.id)}`
  const viewHref = `/posts/${encodeURIComponent(slug)}`

  return (
    <>
      <tr className={`${TABLE_ROW} ${confirming || action.error !== null ? 'border-b-0' : ''}`}>
        {children}
        <td className="py-1 align-top sm:py-2 sm:align-middle">
          <div className="flex items-center justify-end">
            {/* The post as readers see it: on the blog, or the preview while it is a draft. On a phone the menu has it. */}
            {published ? (
              <a
                href={viewHref}
                target="_blank"
                rel="noopener noreferrer"
                title={t('viewOnBlog')}
                className={`${ICON_BUTTON} max-sm:hidden`}
              >
                <ArrowUpRightIcon />
                <span className="sr-only">
                  {tMeta('view')} {tMeta('viewSr', { title: post.title })}
                </span>
              </a>
            ) : (
              // prefetch off: twenty preview links on a page are twenty prefetches of a loading skeleton.
              <Link href={`${editBase}/preview`} prefetch={false} title={t('preview')} className={`${ICON_BUTTON} max-sm:hidden`}>
                <EyeIcon />
                <span className="sr-only">
                  {t('preview')} {quoted}
                </span>
              </Link>
            )}
            <RowMenu subject={post.title} pending={action.pending} buttonRef={menuButton}>
              <Link href={`${editBase}/preview`} prefetch={false} className={MENU_ITEM}>
                <EyeIcon />
                {/* Whitespace OUTSIDE the span, and the rest of the name in ONE sr-only span. */}
                <span>
                  {t('preview')} <span className="sr-only">{quoted}</span>
                </span>
              </Link>
              {published && (
                <a href={viewHref} target="_blank" rel="noopener noreferrer" className={MENU_ITEM}>
                  <ArrowUpRightIcon />
                  <span>
                    {t('viewOnBlog')} <span className="sr-only">{quoted}</span>
                  </span>
                </a>
              )}
              {/* A plain <a> tag, `download`: the route returns an attachment, not a page to navigate to. */}
              <a href={`${editBase}/export`} download className={MENU_ITEM}>
                <ArrowDownIcon />
                <span>
                  {t('download')} <span className="sr-only">{quoted}</span>
                </span>
              </a>
              <MenuDivider />
              <button type="button" aria-disabled={busy} onClick={togglePublished} className={MENU_ITEM}>
                {published ? <ArchiveIcon /> : <UploadIcon />}
                <span>
                  {published ? t('unpublish') : t('publish')} <span className="sr-only">{quoted}</span>
                </span>
              </button>
              {onFeature !== undefined && onUnfeature !== undefined && (
                <button
                  type="button"
                  aria-pressed={post.featured}
                  aria-disabled={busy}
                  onClick={toggleFeatured}
                  title={post.featured ? t('featuredTitleOn') : t('featuredTitleOff')}
                  className={MENU_ITEM}
                >
                  <StarIcon />
                  <span>
                    {t('featured')} <span className="sr-only">{quoted}</span>
                  </span>
                  {post.featured && <CheckIcon className="ml-auto" />}
                </button>
              )}
              <MenuDivider />
              <button
                type="button"
                aria-disabled={busy}
                onClick={() => {
                  if (action.busy()) return
                  action.setError(null)
                  focusNext.current = 'cancel'
                  setConfirming(true)
                }}
                className={MENU_ITEM_DANGER}
              >
                <Trash2Icon />
                <span>
                  {t('delete')} <span className="sr-only">{t('deleteSr', { title: quoted })}</span>
                </span>
              </button>
            </RowMenu>
          </div>
        </td>
      </tr>

      {confirming && (
        <tr className="border-b border-neutral-200">
          <td colSpan={COLUMNS} className="pt-1 pb-3 sm:pl-9">
            <div
              role="group"
              aria-labelledby={promptId}
              onKeyDown={(event) => {
                if (event.key !== 'Escape') return
                event.preventDefault()
                closeConfirm()
              }}
              className={CONFIRM_PANEL}
            >
              {/* The bold question sits in <strong> (inline): the group's name is the whole paragraph, starting with the question. */}
              <p id={promptId} className="text-[13px] leading-5 text-red-900 [overflow-wrap:anywhere]">
                <strong className="font-semibold">{t('confirmQuestion', { title: quoted })}</strong>{' '}
                {published && <>{t('publishedWarning')} </>}
                {author ? t('author.consequences') : t('consequences')}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button type="button" aria-disabled={busy} onClick={remove} className={button('dangerSolid', 'sm', WAITING)}>
                  <Trash2Icon />
                  {action.pending ? t('deleting') : author ? t('author.confirm') : t('deleteForever')}
                </button>
                <button
                  ref={cancelButton}
                  type="button"
                  aria-disabled={busy}
                  onClick={closeConfirm}
                  className={button('secondary', 'sm', WAITING)}
                >
                  {t('cancel')}
                </button>
              </div>
              {action.error !== null && <ErrorAlert className="mt-3">{action.error}</ErrorAlert>}
            </div>
          </td>
        </tr>
      )}

      {/* Publish/unpublish or featured failed: the reason right under the row, focus stays on the menu button for a retry. */}
      {!confirming && action.error !== null && (
        <tr className="border-b border-neutral-200">
          <td colSpan={COLUMNS} className="pt-1 pb-3 sm:pl-9">
            <ErrorAlert>{action.error}</ErrorAlert>
          </td>
        </tr>
      )}
    </>
  )
}
