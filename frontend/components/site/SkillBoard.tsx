'use client'

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { SKILL_DESK_CELL, SKILL_SPLIT } from './reader/reader-layout'
import { PANEL } from './skill-styles'
import { BoardRail } from './ToolArt'

export type SkillTab = { slug: string; name: string; art: ReactNode; desk: ReactNode }

/** Column classes by number of tools, whole literals for Tailwind's scan. */
const COLUMNS: Record<number, string> = {
  2: 'grid-cols-[repeat(2,minmax(0,1fr))]',
  3: 'grid-cols-[repeat(3,minmax(0,1fr))]',
  4: 'grid-cols-[repeat(4,minmax(0,1fr))]',
  5: 'grid-cols-[repeat(5,minmax(0,1fr))]',
}

/**
 * The tool (`data-tool`) lifts a little under the pointer and leaves the board when it is chosen; its silhouette stays. The choice is
 * also said by the bold, underlined name and by the notch, never by the silhouette alone.
 */
const TAB =
  'group relative flex w-full cursor-pointer flex-col items-center px-1 pb-6 text-white focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-white ' +
  '[&_[data-tool]]:transition-[translate] [&_[data-tool]]:duration-200 hover:[&_[data-tool]]:-translate-y-1.5 aria-selected:[&_[data-tool]]:opacity-0 ' +
  'motion-reduce:[&_[data-tool]]:transition-none motion-reduce:hover:[&_[data-tool]]:translate-y-0'

/** A notch in the colour of the desk, under the chosen tool. Only where the desk is below the board. */
const NOTCH =
  'absolute bottom-0 left-1/2 hidden h-2.5 w-5 -translate-x-1/2 bg-neutral-100 [clip-path:polygon(50%_0,100%_100%,0_100%)] group-aria-selected:block lg:group-aria-selected:hidden dark:bg-neutral-900'

/**
 * Two to five tools on the board as tabs, and the desk of the chosen one beside it (below it under `lg`). Everything visible is rendered
 * on the server and comes in as children; the browser only holds which one is chosen. All desks share one grid cell and the others are
 * `invisible`, so choosing never moves the page; without JavaScript the first one is readable.
 */
export function SkillBoard({ head, label, tabs }: { head: ReactNode; label: string; tabs: readonly SkillTab[] }) {
  const id = useId()
  const [selected, setSelected] = useState(0)
  // The landing answers a choice of the reader: nothing moves on page load.
  const [chosen, setChosen] = useState(false)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])

  function choose(index: number) {
    if (index === selected) return
    setSelected(index)
    setChosen(true)
  }

  function onKeyDown(event: KeyboardEvent) {
    const last = tabs.length - 1
    const next = {
      ArrowRight: selected === last ? 0 : selected + 1,
      ArrowLeft: selected === 0 ? last : selected - 1,
      Home: 0,
      End: last,
    }[event.key]
    if (next === undefined || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    choose(next)
    buttons.current[next]?.focus()
  }

  return (
    <div className={SKILL_SPLIT}>
      <div className="min-w-0 bg-board pt-7 lg:pt-8">
        {head}
        <div className="relative mt-6">
          <BoardRail />
          <div
            role="tablist"
            aria-label={label}
            onKeyDown={onKeyDown}
            className={`grid px-1 sm:px-4 lg:px-5 ${COLUMNS[tabs.length] ?? COLUMNS[5]}`}
          >
            {tabs.map((tab, index) => (
              <button
                key={tab.slug}
                ref={(node) => {
                  buttons.current[index] = node
                }}
                type="button"
                role="tab"
                id={`${id}-tab-${index}`}
                aria-controls={`${id}-desk-${index}`}
                aria-selected={index === selected}
                tabIndex={index === selected ? 0 : -1}
                onClick={() => choose(index)}
                className={TAB}
              >
                {tab.art}
                <span className="mt-3 line-clamp-2 text-sm font-medium [overflow-wrap:anywhere] underline-offset-4 group-aria-selected:font-bold group-aria-selected:underline max-sm:sr-only">
                  {tab.name}
                </span>
                <span aria-hidden="true" className={NOTCH} />
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className={`grid min-w-0 ${PANEL}`}>
        {tabs.map((tab, index) => (
          <div
            key={tab.slug}
            role="tabpanel"
            id={`${id}-desk-${index}`}
            aria-labelledby={`${id}-tab-${index}`}
            data-landing={chosen && index === selected ? '' : undefined}
            className={`group/desk ${SKILL_DESK_CELL} ${index === selected ? '' : 'invisible'}`}
          >
            {tab.desk}
          </div>
        ))}
      </div>
    </div>
  )
}
