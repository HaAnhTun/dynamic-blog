import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { msg } from '@/test/render-intl'
import { CollapsibleItem } from './CollapsibleItem'
import { openDetailsAround, openItemsAt } from './open-details'

type Props = Partial<Parameters<typeof CollapsibleItem>[0]>
const item = (props: Props = {}) => (
  <CollapsibleItem position={1} name="First" tools={<button type="button">Remove</button>} {...props}>
    <input aria-label="Name" required />
  </CollapsibleItem>
)
const details = (label = 'Name') => screen.getByLabelText(label).closest('details')!

describe('CollapsibleItem', () => {
  it('is closed at first, open when asked, and keeps what the browser made of it when it is drawn again', () => {
    const { rerender } = render(item())
    expect(details().open).toBe(false)

    details().open = true
    rerender(item({ name: 'Renamed' }))

    expect(details().open).toBe(true)
  })

  it('its tools are outside the <details>: pressing one never opens the item', () => {
    render(item())
    const tool = screen.getByRole('button', { name: 'Remove' })

    expect(tool.closest('details')).toBeNull()
    fireEvent.click(tool)
    expect(details().open).toBe(false)
  })

  it('a new item opens and its first field has the focus', () => {
    render(item({ isNew: true, name: '' }))

    expect(details().open).toBe(true)
    expect(screen.getByLabelText('Name')).toHaveFocus()
    expect(screen.getByText(msg('Admin.common.untitled'))).toBeInTheDocument()
  })

  it('a problem inside is named on the line', () => {
    const { rerender } = render(item({ problem: true }))
    expect(details().querySelector('summary')).toHaveTextContent(msg('Admin.common.itemProblem'))
    rerender(item())
    expect(details().querySelector('summary')).not.toHaveTextContent(msg('Admin.common.itemProblem'))
  })
})

describe('open-details', () => {
  it('opens every <details> around a field, and none beside it', () => {
    render(
      <>
        <details data-testid="outer">
          <details data-testid="inner">
            <input aria-label="Deep" />
          </details>
        </details>
        <details data-testid="beside" />
      </>,
    )

    openDetailsAround(screen.getByLabelText('Deep'))

    expect(screen.getByTestId<HTMLDetailsElement>('outer').open).toBe(true)
    expect(screen.getByTestId<HTMLDetailsElement>('inner').open).toBe(true)
    expect(screen.getByTestId<HTMLDetailsElement>('beside').open).toBe(false)
    expect(() => openDetailsAround(null)).not.toThrow()
  })

  it('opens the item a pointer is about: /items/1/slug is item 1, not item 11', () => {
    const { container } = render(
      <>
        {item({ pointer: '/items/1' })}
        {item({ pointer: '/items/11' })}
      </>,
    )
    const [first, eleventh] = container.querySelectorAll('details')

    openItemsAt(container, ['/items/11/slug', null])
    expect([first!.open, eleventh!.open]).toEqual([false, true])
    openItemsAt(container, ['/items/1/slug'])
    expect(first!.open).toBe(true)
  })
})
