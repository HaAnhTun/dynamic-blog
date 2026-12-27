'use client'

import { type ReactNode, type Ref, useId, useState } from 'react'
import { ChevronRightIcon } from '@/components/icons'
import { FOCUS_RING } from './ui'

/**
 * One group of the settings column of the post editor: a line with its name and, while it is closed, what is inside ("2 images"), then its
 * content. A native `<details>`: it works before hydration, and a find in the page opens it.
 *
 * `defaultOpen` is read once and then left to the browser. Code that sends the focus into a group, or to its heading, opens it first
 * (`openDetailsAround`): the content of a closed group cannot take the focus. The heading itself can, it stays on the page
 * (`headingRef`).
 *
 * `fact` is outside the heading, so the region and the heading are named by `heading` alone.
 */
export default function SettingsGroup({
  heading,
  headingRef,
  fact,
  defaultOpen = false,
  children,
}: {
  heading: string
  headingRef?: Ref<HTMLHeadingElement>
  fact?: string
  defaultOpen?: boolean
  children: ReactNode
}) {
  const id = useId()
  // Frozen: a later value must not close a group somebody is working in.
  const [open] = useState(defaultOpen)
  return (
    <section aria-labelledby={id} className="border-b border-neutral-200">
      {/* suppressHydrationWarning: opened by the person before React took over, it stays open. */}
      <details open={open} suppressHydrationWarning className="group/settings">
        <summary
          className={`-mx-2 flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md px-2 hover:bg-neutral-100 [&::-webkit-details-marker]:hidden ${FOCUS_RING} focus-visible:-outline-offset-2`}
        >
          <ChevronRightIcon
            size={14}
            className="text-neutral-600 transition-transform duration-150 motion-reduce:transition-none group-open/settings:rotate-90"
          />
          <h3
            id={id}
            ref={headingRef}
            tabIndex={headingRef === undefined ? undefined : -1}
            className={`shrink-0 rounded-sm text-sm font-semibold text-neutral-900 ${FOCUS_RING}`}
          >
            {heading}
          </h3>
          {fact !== undefined && (
            <span className="ml-auto min-w-0 truncate text-[13px] text-neutral-600 group-open/settings:hidden">{fact}</span>
          )}
        </summary>
        <div className="pt-1 pb-5">{children}</div>
      </details>
    </section>
  )
}
