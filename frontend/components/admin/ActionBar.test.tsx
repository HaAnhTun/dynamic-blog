import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { msg } from '@/test/render-intl'
import { ActionBar, useUnsavedWarning } from './ActionBar'

const unsaved = () => screen.queryByText(msg('Admin.common.unsaved'))

describe('ActionBar', () => {
  it('says what is unsaved outside the live region: it would be read out on every keystroke', () => {
    render(
      <ActionBar dirty notice="Saved.">
        <button type="submit">Save</button>
      </ActionBar>,
    )

    expect(unsaved()).toBeInTheDocument()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(screen.getByRole('status')).not.toContainElement(unsaved())
  })

  it('the live region is always there: empty, then saving, then the result', () => {
    const { rerender } = render(<ActionBar>{null}</ActionBar>)
    const status = screen.getByRole('status')
    expect(status).toBeEmptyDOMElement()
    expect(unsaved()).toBeNull()

    rerender(
      <ActionBar dirty pending>
        {null}
      </ActionBar>,
    )
    expect(status).toHaveTextContent(msg('Admin.common.saving'))
    expect(unsaved()).toBeNull()

    rerender(<ActionBar notice="Saved.">{null}</ActionBar>)
    expect(status).toHaveTextContent('Saved.')
    expect(screen.getByRole('status')).toBe(status)
  })

  it('shows the error in the bar, above its button', () => {
    render(
      <ActionBar error={<p role="alert">Refused.</p>}>
        <button type="submit">Save</button>
      </ActionBar>,
    )

    const alert = screen.getByRole('alert')
    expect(alert.compareDocumentPosition(screen.getByRole('button')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('useUnsavedWarning', () => {
  function Page({ dirty }: { dirty: boolean }) {
    useUnsavedWarning(dirty)
    return null
  }
  /** `false` from fireEvent: a handler prevented the default, so the browser asks. */
  const leave = () => fireEvent(window, new Event('beforeunload', { cancelable: true }))

  it('asks before leaving only while something is unsaved', () => {
    const { rerender } = render(<Page dirty={false} />)
    expect(leave()).toBe(true)
    rerender(<Page dirty />)
    expect(leave()).toBe(false)
    rerender(<Page dirty={false} />)
    expect(leave()).toBe(true)
  })
})
