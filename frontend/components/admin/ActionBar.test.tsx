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

  it('a list: names its unsaved change, says a move aloud meanwhile, and gives way to the result of the save', () => {
    const { rerender } = render(<ActionBar hint="Moving needs saving.">{null}</ActionBar>)
    expect(screen.getByText('Moving needs saving.')).toBeInTheDocument()

    rerender(
      <ActionBar dirty moved="A is at 2." notice="Saved." unsavedText="Unsaved order." hint="Moving needs saving.">
        {null}
      </ActionBar>,
    )
    expect(screen.getByText('Unsaved order.')).toBeInTheDocument()
    expect(unsaved()).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent(/^A is at 2\.$/)
    expect(screen.queryByText('Moving needs saving.')).toBeNull()

    rerender(
      <ActionBar moved="A is at 2." notice="Saved." hint="Moving needs saving.">
        {null}
      </ActionBar>,
    )
    expect(screen.getByRole('status')).toHaveTextContent(/^Saved\.$/)
    expect(screen.queryByText('Moving needs saving.')).toBeNull()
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

describe('leaving through a link', () => {
  const page = (dirty: boolean) => (
    <>
      <a href="/admin/settings/about">Other section</a>
      <a href="/admin/export" download>
        Download
      </a>
      <a href="/" target="_blank" rel="noopener">
        New tab
      </a>
      <button type="button">Not a link</button>
      <ActionBar dirty={dirty}>
        <button type="submit">Save</button>
      </ActionBar>
    </>
  )
  const question = () => screen.queryByRole('group', { name: msg('Admin.common.leaveQuestion') })
  /** Whether the browser may follow the link (jsdom does not, whatever the answer). */
  const follow = (name: string) => fireEvent.click(screen.getByRole('link', { name }))

  it('with something unsaved it asks in the bar, with the focus on Stay, and Leave goes where the link went', () => {
    render(page(true))
    expect(follow('Other section')).toBe(false)

    expect(question()).toBeInTheDocument()
    expect(screen.getByRole('button', { name: msg('Admin.editor.stay') })).toHaveFocus()
    const leave = screen.getByRole('link', { name: msg('Admin.editor.leave') })
    expect(leave).toHaveAttribute('href', '/admin/settings/about')
    expect(leave).toHaveAttribute('data-leave-confirmed')
  })

  it.each(['Stay', 'Escape'])('%s closes the question and gives the focus back to the link', (way) => {
    render(page(true))
    follow('Other section')
    const stay = screen.getByRole('button', { name: msg('Admin.editor.stay') })
    if (way === 'Stay') fireEvent.click(stay)
    else fireEvent.keyDown(stay, { key: 'Escape' })

    expect(question()).toBeNull()
    expect(screen.getByRole('link', { name: 'Other section' })).toHaveFocus()
  })

  it('does not ask when nothing is unsaved, nor for a download or a new tab, and a save withdraws the question', () => {
    const { rerender } = render(page(false))
    expect(follow('Other section')).toBe(true)
    expect(question()).toBeNull()

    rerender(page(true))
    expect(follow('Download')).toBe(true)
    expect(follow('New tab')).toBe(true)
    expect(question()).toBeNull()

    follow('Other section')
    rerender(page(false))
    expect(question()).toBeNull()
    rerender(page(true))
    expect(question()).toBeNull()
  })

  it('when the link is gone (the phone menu closed), Stay gives the focus to the button that saves', () => {
    render(page(true))
    // Not a React element, so that the test may take it away.
    const link = document.body.appendChild(document.createElement('a'))
    link.href = '/admin/topics'
    fireEvent.click(link)
    link.remove()
    fireEvent.click(screen.getByRole('button', { name: msg('Admin.editor.stay') }))
    expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus()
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
