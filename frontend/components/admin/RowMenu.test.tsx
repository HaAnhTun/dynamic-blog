import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { msg } from '@/test/render-intl'
import { MENU_ITEM, RowMenu } from './RowMenu'

const TITLE = 'A post'
const trigger = () => screen.getByRole('button', { name: msg('Admin.common.moreActionsAria', { title: TITLE }) })
const click = (element: HTMLElement) => act(async () => void fireEvent.click(element))

function renderMenu(props: { pending?: boolean; onPress?: () => void; waiting?: boolean } = {}) {
  return render(
    <RowMenu subject={TITLE} pending={props.pending}>
      <a href="#there" className={MENU_ITEM}>
        Go there
      </a>
      <button type="button" className={MENU_ITEM} aria-disabled={props.waiting || undefined} onClick={props.onPress}>
        Do it
      </button>
    </RowMenu>,
  )
}

describe('RowMenu', () => {
  it('closed: only the button is on the page, and its name says which row it belongs to', () => {
    renderMenu()

    expect(trigger()).toHaveAttribute('type', 'button')
    expect(screen.queryByRole('group')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('open: a group named after the row, with plain links and buttons, not a role="menu"', async () => {
    renderMenu()
    await click(trigger())

    const group = screen.getByRole('group', { name: TITLE })
    expect(within(group).getByRole('link', { name: 'Go there' })).toBeInTheDocument()
    expect(within(group).getByRole('button', { name: 'Do it' })).toBeInTheDocument()
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('an item runs its action, then the menu closes and the focus is on the menu button', async () => {
    const onPress = vi.fn()
    renderMenu({ onPress })
    await click(trigger())
    const item = screen.getByRole('button', { name: 'Do it' })
    item.focus()

    await click(item)

    expect(onPress).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('group')).toBeNull()
    expect(trigger()).toHaveFocus()
  })

  it('an item that waits leaves the menu open', async () => {
    renderMenu({ waiting: true })
    await click(trigger())
    await click(screen.getByRole('button', { name: 'Do it' }))

    expect(screen.getByRole('group', { name: TITLE })).toBeInTheDocument()
  })

  it('while an action of the row runs the button stays focusable but does not open the menu', async () => {
    renderMenu({ pending: true })
    trigger().focus()
    await click(trigger())

    expect(trigger()).toHaveAttribute('aria-disabled', 'true')
    expect(trigger()).toHaveFocus()
    expect(screen.queryByRole('group')).toBeNull()
  })
})
