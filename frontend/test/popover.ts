/**
 * A small stand-in for the popover API, which jsdom 29 lacks. jsdom already hides a closed popover (its style sheet has the browser's
 * `display: none` rule), so without this a menu could never be opened in a test. What it does as the browser does: show, hide and toggle, a
 * press on the button with `popovertarget` (unless its handler prevented it), Escape, and the focus back on that button when it was inside.
 *
 * It does not close on a press outside, and draws nothing: position and the sheet of a phone are for the browser to show.
 */
const invokers = new WeakMap<HTMLElement, HTMLElement>()
const isOpen = (element: HTMLElement) => element.style.display === 'block'

function hide(popover: HTMLElement): void {
  if (!isOpen(popover)) return
  const heldFocus = popover.contains(document.activeElement)
  popover.style.removeProperty('display')
  if (heldFocus) invokers.get(popover)?.focus()
}

export function installPopover(): void {
  if (typeof HTMLElement === 'undefined' || 'showPopover' in HTMLElement.prototype) return
  Object.assign(HTMLElement.prototype, {
    showPopover(this: HTMLElement) {
      this.style.display = 'block'
    },
    hidePopover(this: HTMLElement) {
      hide(this)
    },
    togglePopover(this: HTMLElement) {
      if (isOpen(this)) hide(this)
      else this.style.display = 'block'
      return isOpen(this)
    },
  })
  document.addEventListener('click', (event) => {
    const button = (event.target as Element | null)?.closest<HTMLElement>('button[popovertarget]')
    if (event.defaultPrevented || !button) return
    const popover = document.getElementById(button.getAttribute('popovertarget')!)
    if (popover === null) return
    invokers.set(popover, button)
    popover.togglePopover()
  })
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    for (const popover of document.querySelectorAll<HTMLElement>('[popover]')) hide(popover)
  })
}
