import Link from 'next/link'
import type { ReactNode } from 'react'

export type TabLink = {
  key: string
  href: string
  label: ReactNode
  /** The number of things behind the tab, already formatted. */
  count?: string
  /** A state beside the label, such as "Saved". */
  state?: ReactNode
  current: boolean
}

/**
 * A line of links that show parts of one thing: the posts by status, a section by language. Links (`aria-current="page"`), not
 * `role="tab"`: each has its own URL. The label comes before the number, so the accessible name reads "Draft 2".
 *
 * `end`: a number that does not filter, at the right end of the line; on a phone below it, or a long number would be cut at the edge of the
 * screen. The links scroll sideways inside themselves when they do not fit. The baseline is an inset of the frame, not a border: the 2px mark of the current tab lies on it, and a scrolling frame would cut a mark
 * that hangs over its own edge.
 */
export function Tabs({ label, tabs, end, className }: { label: string; tabs: TabLink[]; end?: ReactNode; className?: string }) {
  return (
    <nav
      aria-label={label}
      className={`sm:flex sm:items-end sm:[box-shadow:inset_0_-1px_var(--color-neutral-200)] ${className ?? ''}`}
    >
      <div className="flex min-w-0 items-end gap-x-4 overflow-x-auto max-sm:[box-shadow:inset_0_-1px_var(--color-neutral-200)] sm:gap-x-6">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={tab.current ? 'page' : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-t-sm border-b-2 pt-0.5 text-sm font-medium transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-2 outline-brand sm:min-h-10 pointer-coarse:min-h-11 ${
              tab.current ? 'border-brand text-neutral-900' : 'border-transparent text-neutral-600 hover:text-neutral-900'
            }`}
          >
            {tab.label}
            {/* A space between the elements: the accessible name concatenates their text without one. In flex it takes no room. */}
            {tab.count !== undefined && (
              <>
                {' '}
                <span className={`tabular-nums ${tab.current ? '' : 'text-neutral-500'}`}>{tab.count}</span>
              </>
            )}
            {tab.state !== undefined && <> {tab.state}</>}
          </Link>
        ))}
      </div>
      {end !== undefined && (
        <div className="mt-2 text-[13px] whitespace-nowrap text-neutral-600 sm:mt-0 sm:ml-auto sm:shrink-0 sm:self-center sm:pl-4">
          {end}
        </div>
      )}
    </nav>
  )
}
