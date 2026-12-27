'use client'

import { useTranslations } from 'next-intl'
import { useId, useRef, type ReactNode, type Ref } from 'react'
import { EllipsisIcon } from '@/components/icons'
import { ICON_BUTTON, WAITING } from './ui'

/** A link or a button of a RowMenu. The height comes from `.row-menu` in globals.css: taller in the sheet than beside the button. */
export const MENU_ITEM = `flex min-h-(--row-menu-item) w-full items-center gap-2.5 rounded-[5px] px-2.5 text-left text-sm text-neutral-900 transition-colors duration-150 motion-reduce:transition-none hover:bg-neutral-100 focus-visible:outline-2 focus-visible:-outline-offset-2 outline-brand [&>svg]:text-neutral-600 ${WAITING}`

export const MENU_ITEM_DANGER = `${MENU_ITEM} text-red-700 hover:bg-red-50 [&>svg]:text-red-700`

/** The line between two groups of items. */
export function MenuDivider() {
  return <hr className="-mx-1.5 my-1.5 border-neutral-200" />
}

/**
 * The actions of a row that do not need to be on screen: a button, and a native popover with plain links and buttons. Not
 * `role="menu"`: that promises arrow keys. The browser opens it with Enter, closes it with Escape or a press outside and gives the focus
 * back to the button, and nothing around it can cut it off, because it is in the top layer.
 *
 * Beside the button where the browser can place it there, a sheet at the bottom of the window on a phone (`.row-menu` in globals.css).
 *
 * Pressing an item closes the menu, after the item's own handler. A button in a closed popover cannot take the focus, so whoever puts the
 * focus back after an action puts it on the menu button (`buttonRef`).
 */
export function RowMenu({
  subject,
  pending = false,
  buttonRef,
  children,
}: {
  /** What the row is about; names the button and the group. */
  subject: string
  /** An action of this row is running: the button keeps the focus and does not open the menu. */
  pending?: boolean
  buttonRef?: Ref<HTMLButtonElement>
  children: ReactNode
}) {
  const t = useTranslations('Admin.common')
  const id = useId()
  const menu = useRef<HTMLDivElement>(null)
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        popoverTarget={id}
        aria-label={t('moreActionsAria', { title: subject })}
        title={t('moreActions')}
        aria-disabled={pending || undefined}
        onClick={(event) => {
          if (pending) event.preventDefault()
        }}
        className={`${ICON_BUTTON} has-[+_:popover-open]:bg-neutral-200/70 has-[+_:popover-open]:text-neutral-900`}
      >
        <EllipsisIcon />
      </button>
      <div ref={menu} id={id} popover="auto" className="row-menu">
        {/* The layout sits on an inner element: a `display` on the popover itself would beat the browser's `display: none`. */}
        <div
          role="group"
          aria-label={subject}
          className="p-1.5"
          onClick={(event) => {
            const item = (event.target as Element).closest('a, button')
            if (item !== null && item.getAttribute('aria-disabled') !== 'true') menu.current?.hidePopover()
          }}
        >
          <p aria-hidden="true" className="truncate px-2.5 pt-1 pb-1.5 text-xs text-neutral-600">
            {subject}
          </p>
          {children}
        </div>
      </div>
    </>
  )
}
