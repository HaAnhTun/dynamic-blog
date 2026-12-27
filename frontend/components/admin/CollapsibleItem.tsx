'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronRightIcon, CircleAlertIcon } from '@/components/icons'

/**
 * One item of a repeatable list: a line with its number and name, and its fields once opened. A native `<details>`: it works before
 * hydration, and a find in the page opens it.
 *
 * `tools` (move, remove) come after the `<details>` and are placed over its line: a button inside a `<summary>` is invalid, and pressing
 * it would also open the item.
 *
 * `open` is given once and then left to the browser; closing an item loses nothing, its fields stay on the page. A required field in a
 * closed item needs `openDetailsAround` on the form (open-details.ts).
 */
export function CollapsibleItem({
  position,
  name,
  detail,
  problem = false,
  defaultOpen = false,
  isNew = false,
  pointer,
  tools,
  children,
}: {
  /** Shown before the name, from 1. */
  position: number
  /** Empty while it has none. */
  name: string
  /** A second fact, such as a slug or a period; hidden on a phone. */
  detail?: string
  /** Something inside blocks the save: the line says so while the item is closed. */
  problem?: boolean
  defaultOpen?: boolean
  /** Just added: opens, and the first field takes the focus. */
  isNew?: boolean
  /** The part of the document it holds, such as `/items/2` (see `openItemsAt`). */
  pointer?: string
  tools: ReactNode
  children: ReactNode
}) {
  const t = useTranslations('Admin.common')
  const [open] = useState(defaultOpen || isNew)
  const body = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (isNew) body.current?.querySelector<HTMLElement>('input, select, textarea')?.focus()
    // Once, when it appears: `isNew` does not change for an item that stays.
  }, [isNew])

  return (
    <div data-pointer={pointer} className="relative rounded-lg border border-neutral-300 bg-white">
      <details open={open} className="group">
        <summary className="flex min-h-13 cursor-pointer list-none items-center gap-2.5 rounded-lg py-2 pr-34 pl-3 text-sm hover:bg-neutral-50 focus-visible:outline-2 focus-visible:-outline-offset-2 outline-brand group-open:rounded-b-none group-open:border-b group-open:border-neutral-200 group-open:bg-neutral-50 sm:pr-30 pointer-coarse:pr-38 [&::-webkit-details-marker]:hidden">
          <ChevronRightIcon className="text-neutral-600 transition-transform duration-150 motion-reduce:transition-none group-open:rotate-90" />
          <span className="min-w-4 text-right tabular-nums text-neutral-600">{position}</span>{' '}
          <span className={`min-w-0 truncate font-semibold ${name === '' ? 'text-neutral-600' : 'text-neutral-900'}`}>
            {name === '' ? t('untitled') : name}
          </span>{' '}
          {detail !== undefined && detail !== '' && (
            <span className="hidden min-w-0 truncate text-[13px] text-neutral-600 sm:inline">{detail}</span>
          )}{' '}
          {problem && (
            <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-red-700 group-open:hidden">
              <CircleAlertIcon size={14} />
              {t('itemProblem')}
            </span>
          )}
        </summary>
        <div ref={body} className="px-4 pt-4 pb-5">
          {children}
        </div>
      </details>
      <div className="absolute top-1.5 right-1.5 flex sm:top-2.5 sm:right-2.5 pointer-coarse:top-1">{tools}</div>
    </div>
  )
}
