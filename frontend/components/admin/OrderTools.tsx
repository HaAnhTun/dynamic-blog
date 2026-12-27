'use client'

import { ArrowDownIcon, ArrowUpIcon, XIcon } from '@/components/icons'
import { ICON_BUTTON } from './ui'

/** What a tool says to a pointer (`text`) and its accessible name, which carries the row's title (`aria`). */
type ToolLabel = { text: string; aria: string }

/**
 * Up, down and remove of one row of an ordered list (best posts, series parts, gallery): icons at the end of the row, on a phone too.
 *
 * At the first and last position the move button is `aria-disabled`, not `disabled`: the button that just moved a row to the top keeps the
 * focus, which does not fall back to <body> midway through a reorder by keyboard. Remove stands apart from the pair: missing "down" by a
 * few pixels must not remove the row. `data-remove-for` is what useFocusAfterRemoval looks for.
 */
export default function OrderTools({
  id,
  index,
  count,
  pending,
  onMove,
  onRemove,
  labels,
}: {
  id: string
  index: number
  count: number
  pending: boolean
  onMove: (delta: -1 | 1) => void
  /** Absent: the list has another way to take a row out. */
  onRemove?: () => void
  labels: { up: ToolLabel; down: ToolLabel; remove?: ToolLabel }
}) {
  return (
    <div className="flex shrink-0 items-center">
      <button
        type="button"
        disabled={pending}
        aria-disabled={index === 0 ? true : undefined}
        onClick={() => onMove(-1)}
        title={labels.up.text}
        className={ICON_BUTTON}
      >
        <ArrowUpIcon />
        <span className="sr-only">{labels.up.aria}</span>
      </button>
      <button
        type="button"
        disabled={pending}
        aria-disabled={index === count - 1 ? true : undefined}
        onClick={() => onMove(1)}
        title={labels.down.text}
        className={ICON_BUTTON}
      >
        <ArrowDownIcon />
        <span className="sr-only">{labels.down.aria}</span>
      </button>
      {onRemove !== undefined && labels.remove !== undefined && (
        <button
          data-remove-for={id}
          type="button"
          disabled={pending}
          onClick={onRemove}
          title={labels.remove.text}
          className={`${ICON_BUTTON} ml-2`}
        >
          <XIcon />
          <span className="sr-only">{labels.remove.aria}</span>
        </button>
      )}
    </div>
  )
}
