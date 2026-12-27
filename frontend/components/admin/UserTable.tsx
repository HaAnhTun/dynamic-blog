'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useId, useRef, useState } from 'react'
import { CheckIcon, ListIcon, LogOutIcon, ShieldIcon, Trash2Icon, UsersIcon } from '@/components/icons'
import { Avatar } from '@/components/site/Avatar'
import { formatDate } from '@/lib/date'
import { asLocale } from '@/lib/format'
import type { AdminUser, Session, UserRole, UserStatus } from '@/lib/types'
import { AnonymisePanel } from './AnonymisePanel'
import { MfaResetPanel } from './MfaResetPanel'
import { ErrorAlert, ToneBadge } from './primitives'
import { RoleChangePanel } from './RoleChangePanel'
import { MENU_ITEM, MENU_ITEM_DANGER, MenuDivider, RowMenu } from './RowMenu'
import type { EndSessionOutcome } from './SessionList'
import { SessionsPanel } from './SessionsPanel'
import { StaleListNotice } from './StaleListNotice'
import { roleLabel, userStatusLook } from './statuses'
import { button, CONFIRM_PANEL, FOCUS_RING, META, STATUS_TEXT, TABLE_HEAD, TABLE_HEAD_CELL, TABLE_ROW, WAITING } from './ui'
import { focusStayedIn, useRowAction } from './useRowAction'

type Outcome = AdminUser | { error: string }

/** The reset of an author's two-step verification: done, or the sentence why not. */
type ResetOutcome = { done: true } | { error: string }

export type UserTableProps = {
  /** One page of the list, as the backend returns it (newest first). */
  users: AdminUser[]
  /** Table caption (sr-only): the filter, the search box and the current page. */
  caption: string
  /**
   * Id of the logged-in person (the token's `sub` claim): that row has no buttons, and carries the "you" label.
   * For drawing only — the backend itself refuses an admin suspending themselves, or demoting the last active
   * admin. null when it cannot be read.
   */
  selfId: string | null
  /**
   * Status the list is filtered by; null means any status. The actions here can change status
   * and role, so these two filters let a row leave the list (see StaleListNotice); the search box does not.
   */
  statusFilter: UserStatus | null
  /** Role the list is filtered by; null means any role. */
  roleFilter: UserRole | null
  onSuspend: (id: string) => Promise<Outcome>
  onUnsuspend: (id: string) => Promise<Outcome>
  /** `code` is the administrator's own code, sent for the changes that need one (lib/role-step-up.ts). */
  onChangeRole: (id: string, role: UserRole, code?: string) => Promise<Outcome>
  /** An administrator resets an AUTHOR's two-step verification with the administrator's own code. */
  onResetMfa: (id: string, code: string) => Promise<ResetOutcome>
  /** The live sessions of an account, and the end of one of them. */
  onListSessions: (id: string) => Promise<Session[] | { error: string }>
  onEndSession: (id: string, sessionId: string) => Promise<EndSessionOutcome>
  /** Removes the personal data of a reader account for good. */
  onAnonymise: (id: string) => Promise<Outcome>
}

/** Column count: the confirmation row and the error row span the full table width. */
const COLUMNS = 6

type Notice = { kind: 'suspended' | 'unsuspended' | 'roleChanged' | 'mfaReset' | 'anonymised'; handle: string; role?: string }

/** How an account is referred to in buttons and questions: "@login" like on GitHub, or the display name when there is none. */
function handleOf(user: AdminUser): string {
  return user.githubLogin !== null ? `@${user.githubLogin}` : user.displayName
}

/**
 * The table of the Users page: who has an account, role, status,
 * join date, last login; suspend / unsuspend readers, change roles, end sessions and anonymise a reader right on the row.
 * All of it is in the menu of the row (RowMenu); what needs a question or shows a list opens in a second table row below it.
 * An anonymised row has no menu: nothing can be done to it.
 *
 * The row of the logged-in person never has buttons. Suspend / unsuspend only on USER-role rows;
 * the change-role button on every other row, through RoleChangePanel (retype the login to confirm). Suspending logs
 * that person out, so it must go through an in-place confirmation step; unsuspending does not. The action result is applied straight
 * to the row (state from props, like CommentModeration): the action does not updateTag, the page does not re-render;
 * a row that leaves the filter makes StaleListNotice offer a reload; changing the filter or page rebuilds this component
 * (`key` is the list URL).
 */
export default function UserTable({
  users,
  caption,
  selfId,
  statusFilter,
  roleFilter,
  onSuspend,
  onUnsuspend,
  onChangeRole,
  onResetMfa,
  onListSessions,
  onEndSession,
  onAnonymise,
}: UserTableProps) {
  const t = useTranslations('Admin.users.table')
  const [rows, setRows] = useState(users)
  const [notice, setNotice] = useState<Notice | null>(null)
  const table = useRef<HTMLTableElement>(null)
  // After the reload-list button: if focus fell back to <body> together with that button, move it to the table (see CommentModeration).
  const refocusTable = useRef(false)
  // A fresh list from the server with the same `key` (pressing the tab already open): the new data wins. See
  // CommentModeration: the actions do not make the page re-render, so an in-place change is not overwritten by the old copy.
  const [source, setSource] = useState(users)
  if (users !== source) {
    setSource(users)
    setRows(users)
  }

  useEffect(() => {
    if (!refocusTable.current) return
    refocusTable.current = false
    if (focusStayedIn(null)) table.current?.focus()
  }, [source])

  function replace(updated: AdminUser) {
    setRows((current) => current.map((row) => (row.id === updated.id ? updated : row)))
  }

  // Rows currently shown that have left the filter: suspended under the active tab, unsuspended under the suspended tab, role changed
  // while filtering by role.
  const left = rows.filter(
    (row) => (statusFilter !== null && row.status !== statusFilter) || (roleFilter !== null && row.role !== roleFilter),
  ).length

  return (
    <>
      <table ref={table} tabIndex={-1} className={`w-full table-fixed border-collapse text-left text-sm ${FOCUS_RING}`}>
        <caption className="sr-only">{caption}</caption>
        {/* By place, not by cell: a narrow screen leaves cells out (see the post list), and the panel of a row spans them all. */}
        <colgroup>
          <col />
          <col className="w-11 sm:w-29" />
          <col className="w-0 sm:w-37" />
          <col className="w-0 sm:w-11 md:w-31" />
          <col className="w-0 md:w-11 xl:w-58" />
          <col className="w-0 xl:w-11" />
        </colgroup>
        <thead className={TABLE_HEAD}>
          <tr>
            {/* Less important columns hide progressively as the screen narrows; what they say goes on a secondary line under the name. */}
            <th scope="col" className={`${TABLE_HEAD_CELL} pr-4`}>
              {t('user')}
            </th>
            <th scope="col" className={`${TABLE_HEAD_CELL} hidden pr-4 sm:table-cell`}>
              {t('role')}
            </th>
            <th scope="col" className={`${TABLE_HEAD_CELL} hidden pr-4 sm:table-cell`}>
              {t('status')}
            </th>
            <th scope="col" className={`${TABLE_HEAD_CELL} hidden pr-4 md:table-cell`}>
              {t('joined')}
            </th>
            <th scope="col" className={`${TABLE_HEAD_CELL} hidden pr-4 xl:table-cell`}>
              {t('lastLogin')}
            </th>
            <th scope="col" className={TABLE_HEAD_CELL}>
              <span className="sr-only">{t('actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((user) => (
            <UserRow
              key={user.id}
              user={user}
              self={selfId !== null && user.id === selfId}
              onSuspend={onSuspend}
              onUnsuspend={onUnsuspend}
              onChangeRole={onChangeRole}
              onResetMfa={onResetMfa}
              onListSessions={onListSessions}
              onEndSession={onEndSession}
              onAnonymise={onAnonymise}
              onChanged={replace}
              announce={setNotice}
            />
          ))}
        </tbody>
      </table>
      {/* Always present: a live region must exist before its content changes for the change to be announced. */}
      <p role="status" className={`[&:not(:empty)]:mt-3 ${STATUS_TEXT}`}>
        {notice !== null &&
          t.rich(`notice.${notice.kind}`, {
            handle: notice.handle,
            role: notice.role ?? '',
            bdi: (chunks) => <bdi>{chunks}</bdi>,
          })}
      </p>
      {left > 0 && (
        <StaleListNotice
          count={left}
          unit="user"
          onReload={() => {
            refocusTable.current = true
          }}
        />
      )}
    </>
  )
}

/** The panel currently open under a row: suspend, change role, reset two-step verification, anonymise (confirmations), or sessions. */
type Panel = 'suspend' | 'role' | 'mfa' | 'sessions' | 'anonymise'

/** Where focus must go after the next render of the row; null leaves it alone. */
type FocusTarget = 'menu' | 'cancel' | 'name' | null

function UserRow({
  user,
  self,
  onSuspend,
  onUnsuspend,
  onChangeRole,
  onResetMfa,
  onListSessions,
  onEndSession,
  onAnonymise,
  onChanged,
  announce,
}: Pick<
  UserTableProps,
  'onSuspend' | 'onUnsuspend' | 'onChangeRole' | 'onResetMfa' | 'onListSessions' | 'onEndSession' | 'onAnonymise'
> & {
  user: AdminUser
  self: boolean
  onChanged: (user: AdminUser) => void
  announce: (notice: Notice | null) => void
}) {
  const t = useTranslations('Admin.users.table')
  const tStatuses = useTranslations('Admin.statuses')
  const id = useId()
  const [panel, setPanel] = useState<Panel | null>(null)
  // One lock for the whole row: cannot suspend while a role change is in progress, and vice versa.
  const action = useRowAction('User account change')
  const menuButton = useRef<HTMLButtonElement>(null)
  const nameText = useRef<HTMLElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const confirmGroup = useRef<HTMLDivElement>(null)
  const roleGroup = useRef<HTMLDivElement>(null)
  const mfaGroup = useRef<HTMLDivElement>(null)
  const anonymiseGroup = useRef<HTMLDivElement>(null)
  // Remember the KIND of target, not the element: Cancel only exists after the next render. The actions sit in a closed menu, which takes
  // no focus, so whatever opened a panel, its focus goes back to the menu button.
  const focusNext = useRef<FocusTarget>(null)

  useEffect(() => {
    const target = focusNext.current
    if (target === null) return
    focusNext.current = null
    const element = { menu: menuButton, cancel: cancelButton, name: nameText }[target].current
    element?.focus()
  }, [user.status, user.role, user.anonymised, panel])

  const name = user.anonymised ? t('anonymisedName') : user.displayName
  const handle = handleOf(user)
  const look = userStatusLook(user.status, tStatuses)
  const promptId = `${id}-prompt`
  const reader = user.role === 'USER'

  function open(next: Panel) {
    if (action.busy()) return
    action.setError(null)
    // Suspend: focus goes to cancel (see the button). Change role and reset: the panel focuses its own first control.
    focusNext.current = next === 'suspend' ? 'cancel' : null
    setPanel(next)
  }

  /** Cancel: focus returns to the menu the panel was opened from. */
  function close() {
    if (action.busy()) return
    action.setError(null)
    focusNext.current = 'menu'
    setPanel(null)
  }

  function suspend() {
    announce(null)
    void action.run(
      () => onSuspend(user.id),
      (updated) => {
        if (updated === null) return
        // The menu now offers the undo, unsuspend; the row's label becomes the suspended label.
        if (focusStayedIn(confirmGroup.current)) focusNext.current = 'menu'
        setPanel(null)
        onChanged(updated)
        announce({ kind: 'suspended', handle })
      },
    )
  }

  function changeRole(role: UserRole, code?: string) {
    announce(null)
    void action.run(
      () => onChangeRole(user.id, role, code),
      (updated) => {
        if (updated === null) return
        if (focusStayedIn(roleGroup.current)) focusNext.current = 'menu'
        setPanel(null)
        onChanged(updated)
        announce({ kind: 'roleChanged', handle, role: roleLabel(updated.role, tStatuses) })
      },
    )
  }

  function resetMfa(code: string) {
    announce(null)
    void action.run(
      () => onResetMfa(user.id, code),
      (done) => {
        if (done === null) return
        if (focusStayedIn(mfaGroup.current)) focusNext.current = 'menu'
        setPanel(null)
        announce({ kind: 'mfaReset', handle })
      },
    )
  }

  function anonymise() {
    announce(null)
    void action.run(
      () => onAnonymise(user.id),
      (updated) => {
        if (updated === null) return
        // Every button of the row goes with this change: the focus moves to the row's name.
        if (focusStayedIn(anonymiseGroup.current)) focusNext.current = 'name'
        setPanel(null)
        onChanged(updated)
        announce({ kind: 'anonymised', handle })
      },
    )
  }

  function unsuspend() {
    announce(null)
    void action.run(
      () => onUnsuspend(user.id),
      (updated) => {
        if (updated === null) return
        onChanged(updated)
        announce({ kind: 'unsuspended', handle })
      },
    )
  }

  const busy = action.pending || undefined

  return (
    <>
      <tr className={`${TABLE_ROW} ${panel !== null || action.error !== null ? 'border-b-0' : ''}`}>
        <td className="py-2.5 pr-2 sm:py-2 sm:pr-4">
          <div className="flex items-start gap-3 sm:items-center">
            <Avatar name={name} src={user.avatarUrl} size={28} />
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-x-2">
                {/* <bdi>: a right-to-left name does not reorder the text around it. */}
                <bdi ref={nameText} tabIndex={-1} className="font-semibold text-neutral-900 [overflow-wrap:anywhere]">
                  {name}
                </bdi>
                {self && <span className={META}>{t('you')}</span>}
              </p>
              <RowMeta user={user} />
            </div>
          </div>
        </td>
        <td className="hidden py-2 pr-4 text-neutral-700 sm:table-cell">{roleLabel(user.role, tStatuses)}</td>
        <td className="hidden py-2 pr-4 sm:table-cell">
          <ToneBadge label={look.label} tone={look.tone} hollow={look.hollow} />
        </td>
        <td className="hidden py-2 pr-4 whitespace-nowrap text-neutral-700 md:table-cell">
          <UserDate iso={user.createdAt} />
        </td>
        <td className="hidden py-2 pr-4 text-neutral-700 xl:table-cell">
          <LastLogin iso={user.lastLoginAt} />
        </td>
        <td className="py-1 text-right align-top sm:py-2 sm:align-middle">
          {!self && !user.anonymised && (
            <RowMenu subject={handle} pending={action.pending} buttonRef={menuButton}>
              {/* Whitespace OUTSIDE the span, the rest of the name in ONE sr-only span (Chrome inserts whitespace around each sr-only span). */}
              <button type="button" aria-disabled={busy} onClick={() => open('role')} className={MENU_ITEM}>
                <UsersIcon />
                <span>
                  {t('changeRole')} <span className="sr-only">{handle}</span>
                </span>
              </button>
              <button type="button" aria-disabled={busy} onClick={() => open('sessions')} className={MENU_ITEM}>
                <ListIcon />
                <span>
                  {t('sessions')} <span className="sr-only">{handle}</span>
                </span>
              </button>
              {/* Only an author can have lost a device that an administrator may reset: an administrator's own is the server owner's. */}
              {user.role === 'AUTHOR' && (
                <button type="button" aria-disabled={busy} onClick={() => open('mfa')} className={MENU_ITEM}>
                  <ShieldIcon />
                  <span>
                    {t('resetMfa')} <span className="sr-only">{handle}</span>
                  </span>
                </button>
              )}
              {reader && (
                <>
                  <MenuDivider />
                  {user.status === 'ACTIVE' && (
                    <button type="button" aria-disabled={busy} onClick={() => open('suspend')} className={MENU_ITEM_DANGER}>
                      <LogOutIcon />
                      <span>
                        {t('suspend')} <span className="sr-only">{handle}</span>
                      </span>
                    </button>
                  )}
                  {user.status === 'SUSPENDED' && (
                    <button type="button" aria-disabled={busy} onClick={unsuspend} className={MENU_ITEM}>
                      <CheckIcon />
                      <span>
                        {t('unsuspend')} <span className="sr-only">{handle}</span>
                      </span>
                    </button>
                  )}
                  <button type="button" aria-disabled={busy} onClick={() => open('anonymise')} className={MENU_ITEM_DANGER}>
                    <Trash2Icon />
                    <span>
                      {t('anonymise')} <span className="sr-only">{handle}</span>
                    </span>
                  </button>
                </>
              )}
            </RowMenu>
          )}
        </td>
      </tr>

      {panel === 'role' && (
        <tr className="border-b border-neutral-200">
          <td colSpan={COLUMNS} className="pt-1 pb-3 sm:pl-10">
            <RoleChangePanel
              ref={roleGroup}
              user={user}
              handle={handle}
              pending={action.pending}
              error={action.error}
              onConfirm={changeRole}
              onCancel={close}
            />
          </td>
        </tr>
      )}

      {panel === 'mfa' && (
        <tr className="border-b border-neutral-200">
          <td colSpan={COLUMNS} className="pt-1 pb-3 sm:pl-10">
            <MfaResetPanel
              ref={mfaGroup}
              handle={handle}
              pending={action.pending}
              error={action.error}
              onConfirm={resetMfa}
              onCancel={close}
            />
          </td>
        </tr>
      )}

      {panel === 'anonymise' && (
        <tr className="border-b border-neutral-200">
          <td colSpan={COLUMNS} className="pt-1 pb-3 sm:pl-10">
            <AnonymisePanel
              ref={anonymiseGroup}
              user={user}
              handle={handle}
              pending={action.pending}
              error={action.error}
              onConfirm={anonymise}
              onCancel={close}
            />
          </td>
        </tr>
      )}

      {panel === 'sessions' && (
        <tr className="border-b border-neutral-200">
          <td colSpan={COLUMNS} className="pt-1 pb-3 sm:pl-10">
            <SessionsPanel
              handle={handle}
              onLoad={() => onListSessions(user.id)}
              onEnd={(sessionId) => onEndSession(user.id, sessionId)}
              onClose={close}
            />
          </td>
        </tr>
      )}

      {panel === 'suspend' && (
        <tr className="border-b border-neutral-200">
          <td colSpan={COLUMNS} className="pt-1 pb-3 sm:pl-10">
            <div
              ref={confirmGroup}
              role="group"
              aria-labelledby={promptId}
              onKeyDown={(event) => {
                if (event.key !== 'Escape') return
                event.preventDefault()
                close()
              }}
              className={CONFIRM_PANEL}
            >
              <p id={promptId} className="text-[13px] leading-5 text-red-900">
                {t.rich('confirmSuspend', {
                  handle,
                  strong: (chunks) => <strong className="font-semibold">{chunks}</strong>,
                  bdi: (chunks) => <bdi>{chunks}</bdi>,
                })}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {/* Focus the cancel button first: a second Enter on the same spot must cancel, not suspend. */}
                <button type="button" aria-disabled={busy} onClick={suspend} className={button('dangerSolid', 'sm', WAITING)}>
                  {action.pending ? t('suspending') : t('suspend')}
                </button>
                <button
                  ref={cancelButton}
                  type="button"
                  aria-disabled={busy}
                  onClick={close}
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

      {/* Unsuspend failed: error sentence right under the row, focus stays on the menu button for a retry. */}
      {panel === null && action.error !== null && (
        <tr className="border-b border-neutral-200">
          <td colSpan={COLUMNS} className="pt-1 pb-3 sm:pl-10">
            <ErrorAlert>{action.error}</ErrorAlert>
          </td>
        </tr>
      )}
    </>
  )
}

/** The login, and what the columns hidden on narrow screens would show (role, status below sm; joined below md; last sign-in below xl). */
function RowMeta({ user }: { user: AdminUser }) {
  const t = useTranslations('Admin.users.table')
  const tStatuses = useTranslations('Admin.statuses')
  const look = userStatusLook(user.status, tStatuses)
  return (
    <p className={`${META} flex flex-wrap items-center gap-x-3.5`}>
      {/* An account with only a password and no GitHub login: never "@null". */}
      {user.githubLogin !== null && <span className="[overflow-wrap:anywhere]">@{user.githubLogin}</span>}
      <span className="sm:hidden">{roleLabel(user.role, tStatuses)}</span>
      <ToneBadge label={look.label} tone={look.tone} hollow={look.hollow} className="sm:hidden" />
      <span className="md:hidden">{t.rich('joinedOn', { date: () => <UserDate iso={user.createdAt} /> })}</span>
      <span className="xl:hidden">
        {user.lastLoginAt === null ? (
          <LastLogin iso={null} />
        ) : (
          t.rich('lastLoginOn', { date: () => <LastLogin iso={user.lastLoginAt} /> })
        )}
      </span>
    </p>
  )
}

/** Date in UTC (lib/date.ts), like every date of the site; an unreadable value prints nothing. */
function UserDate({ iso }: { iso: string }) {
  const locale = asLocale(useLocale())
  const text = formatDate(iso, 'medium', locale)
  return text === null ? null : <time dateTime={iso}>{text}</time>
}

/** `lastLoginAt` only records GitHub logins: a password-only account is always null. */
function LastLogin({ iso }: { iso: string | null }) {
  const t = useTranslations('Admin.users.table')
  return iso === null ? <span className="text-neutral-600">{t('neverLoggedIn')}</span> : <UserDate iso={iso} />
}
