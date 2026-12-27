import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { dropFocus } from '@/test/drop-focus'
import { msg } from '@/test/render-intl'
import type { LastPostImport } from '@/lib/post-import'
import UndoImport from './UndoImport'

const p = (key: string, values?: Record<string, string | number>) => msg(`Admin.posts.import.undo.${key}`, values)

const last = (over: Partial<LastPostImport> = {}): LastPostImport => ({
  id: 41,
  createdAt: '2026-10-02T03:04:00Z',
  files: 3,
  created: 2,
  updated: 1,
  undone: false,
  undoable: true,
  ...over,
})

type Props = Parameters<typeof UndoImport>[0]

function setup(over: Partial<Props> = {}) {
  const props: Props = {
    lastImport: last(),
    writtenImportId: null,
    disabled: false,
    onUndo: vi.fn().mockResolvedValue({ importId: 41, deleted: 2, restored: 1 }),
    onStatus: vi.fn().mockResolvedValue({ lastImport: last({ undone: true, undoable: false }) }),
    onUndoing: vi.fn(),
    onUndone: vi.fn(),
    ...over,
  }
  const view = render(<UndoImport {...props} />)
  const update = (next: Partial<Props>) => view.rerender(<UndoImport {...props} {...next} />)
  return { ...props, update }
}

const button = (key: string) => screen.getByRole('button', { name: p(key) })
const offered = () => screen.queryByRole('button', { name: p('button') })
const heading = () => screen.getByRole('heading', { name: p('heading') })
const press = async (key: string) => {
  await act(async () => {
    button(key).focus()
    fireEvent.click(button(key))
  })
}

afterEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

describe('UndoImport availability', () => {
  it.each([
    ['there is no import', null],
    ['the backend says it cannot be undone', last({ undoable: false })],
    ['it is undone already', last({ undone: true, undoable: false })],
  ])('shows nothing when %s', (_, lastImport) => {
    setup({ lastImport })

    expect(screen.queryByRole('heading', { name: p('heading') })).not.toBeInTheDocument()
    expect(offered()).not.toBeInTheDocument()
  })

  it('offers the undo of the last import, with what it created and updated', () => {
    const { onUndo, onStatus } = setup()

    expect(offered()).toBeEnabled()
    expect(screen.getByText(/2/, { selector: 'p' })).toBeInTheDocument()
    expect(onUndo).not.toHaveBeenCalled()
    expect(onStatus).not.toHaveBeenCalled()
  })

  it('is disabled while the page is busy', () => {
    setup({ disabled: true })

    expect(offered()).toBeDisabled()
  })
})

describe('UndoImport confirmation', () => {
  it('asks first, in place, and says what is not restored; cancel calls nothing and returns the focus', async () => {
    const { onUndo } = setup()

    await press('button')

    expect(screen.getByText(p('confirmText'))).toBeInTheDocument()
    for (const key of ['keptTaxonomy', 'keptDescriptions', 'keptImages']) expect(screen.getByText(p(key))).toBeInTheDocument()
    expect(button('cancel')).toHaveFocus()
    expect(onUndo).not.toHaveBeenCalled()

    await press('cancel')

    expect(screen.queryByText(p('confirmText'))).not.toBeInTheDocument()
    expect(button('button')).toHaveFocus()
    expect(onUndo).not.toHaveBeenCalled()
  })

  it('Escape cancels too', async () => {
    const { onUndo } = setup()

    await press('button')
    fireEvent.keyDown(button('cancel'), { key: 'Escape' })

    expect(screen.queryByText(p('confirmText'))).not.toBeInTheDocument()
    expect(button('button')).toHaveFocus()
    expect(onUndo).not.toHaveBeenCalled()
  })
})

describe('UndoImport result', () => {
  it('sends the id it shows, reports the counts, loads the status again and moves the focus to the heading', async () => {
    let finish: (value: unknown) => void = () => {}
    const onUndo = vi.fn(() => new Promise((resolve) => (finish = resolve)))
    const { onStatus, onUndone, onUndoing } = setup({ onUndo: onUndo as never })

    await press('button')
    await press('confirm')

    expect(onUndo).toHaveBeenCalledWith(41)
    expect(button('confirm')).toBeDisabled()
    expect(screen.getByText(p('undoing'))).toBeInTheDocument()
    expect(onUndoing).toHaveBeenLastCalledWith(true)
    // A browser drops the focus of a control that is disabled.
    dropFocus()

    await act(async () => finish({ importId: 41, deleted: 2, restored: 1 }))

    expect(screen.getByText(p('done', { deleted: 2, restored: 1 }))).toBeInTheDocument()
    expect(onStatus).toHaveBeenCalledTimes(1)
    expect(onUndone).toHaveBeenCalledTimes(1)
    expect(onUndoing).toHaveBeenLastCalledWith(false)
    expect(offered()).not.toBeInTheDocument()
    expect(heading()).toHaveFocus()
    expect(heading()).toHaveAccessibleDescription(p('done', { deleted: 2, restored: 1 }))
  })

  it.each([
    ['a conflict', 'codes of the action: the count'],
    ['nothing left to undo', 'There is no import to undo.'],
  ])('after %s it shows the message, loads the status again and offers only what the backend would undo', async (_, message) => {
    const onUndo = vi.fn().mockResolvedValue({ error: message, stale: true })
    const onStatus = vi.fn().mockResolvedValue({ lastImport: last({ undoable: false }) })
    const { onUndone } = setup({ onUndo, onStatus })

    await press('button')
    await press('confirm')

    expect(screen.getByRole('alert')).toHaveTextContent(message)
    expect(onStatus).toHaveBeenCalledTimes(1)
    expect(onUndone).not.toHaveBeenCalled()
    expect(offered()).not.toBeInTheDocument()
    expect(screen.queryByText(p('confirmText'))).not.toBeInTheDocument()
    expect(heading()).toHaveFocus()
  })

  it('a stale refusal because a newer import exists offers that one, with its id', async () => {
    const onUndo = vi
      .fn()
      .mockResolvedValueOnce({ error: 'refused', stale: true })
      .mockResolvedValue({ importId: 42, deleted: 1, restored: 0 })
    const onStatus = vi.fn().mockResolvedValueOnce({ lastImport: last({ id: 42 }) })
    setup({ onUndo, onStatus })

    await press('button')
    await press('confirm')
    await press('button')
    await press('confirm')

    expect(onUndo.mock.calls.map((call) => call[0])).toEqual([41, 42])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('a rate limit keeps the confirmation open for another try and does not load the status', async () => {
    const onUndo = vi.fn().mockResolvedValue({ error: 'Wait a few minutes.' })
    const { onStatus, onUndone } = setup({ onUndo })

    await press('button')
    await press('confirm')

    expect(screen.getByRole('alert')).toHaveTextContent('Wait a few minutes.')
    expect(button('confirm')).toBeEnabled()
    expect(button('confirm')).toHaveFocus()
    expect(onStatus).not.toHaveBeenCalled()
    expect(onUndone).not.toHaveBeenCalled()
  })

  it('a backend that cannot be reached says so and keeps the confirmation', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    setup({ onUndo: vi.fn().mockRejectedValue(new Error('down')) })

    await press('button')
    await press('confirm')

    expect(screen.getByRole('alert')).toHaveTextContent(msg('Admin.posts.import.errors.unreachable'))
    expect(button('confirm')).toBeEnabled()
  })

  it('a status that cannot be loaded offers nothing, and the result stays', async () => {
    setup({ onStatus: vi.fn().mockResolvedValue({ error: 'down' }) })

    await press('button')
    await press('confirm')

    expect(screen.getByText(p('done', { deleted: 2, restored: 1 }))).toBeInTheDocument()
    expect(offered()).not.toBeInTheDocument()
  })
})

describe('UndoImport after an import on the page', () => {
  it('loads the status of the new import and offers it with its id', async () => {
    const onStatus = vi.fn().mockResolvedValue({ lastImport: last({ id: 57 }) })
    const onUndo = vi.fn().mockResolvedValue({ importId: 57, deleted: 1, restored: 0 })
    const { update } = setup({ lastImport: null, onStatus, onUndo })

    await act(async () => update({ writtenImportId: 57 }))

    expect(onStatus).toHaveBeenCalledTimes(1)
    await press('button')
    await press('confirm')
    expect(onUndo).toHaveBeenCalledWith(57)
  })

  it('does not offer the earlier import while the new status is loading, and forgets the earlier result', async () => {
    let answer: (value: unknown) => void = () => {}
    const onStatus = vi.fn(() => new Promise((resolve) => (answer = resolve)))
    const { update } = setup({ onStatus: onStatus as never })

    await act(async () => update({ writtenImportId: 57 }))

    expect(offered()).not.toBeInTheDocument()
    await act(async () => answer({ lastImport: last({ id: 57, undoable: false }) }))
    expect(offered()).not.toBeInTheDocument()
  })
})
