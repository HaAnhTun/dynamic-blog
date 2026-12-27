/**
 * Opens every closed `<details>` around an element.
 *
 * A required field in a closed `<details>` stops the submit without a word: the browser cannot focus a field it does not draw. A form
 * with collapsible items therefore says `onInvalidCapture={(event) => openDetailsAround(event.target)}`: the `invalid` event comes
 * before the browser looks for the field to focus, so by then the field is on the page.
 */
export function openDetailsAround(target: EventTarget | null): void {
  let element = target instanceof Element ? target.closest('details') : null
  while (element !== null) {
    element.open = true
    element = element.parentElement?.closest('details') ?? null
  }
}

/**
 * Opens the items the server's problems are about. An item says which part of the document it holds with `data-pointer="/items/2"`; a
 * problem at `/items/2/slug` opens it.
 */
export function openItemsAt(root: Element | null, pointers: readonly (string | null)[]): void {
  for (const item of root?.querySelectorAll<HTMLElement>('[data-pointer]') ?? []) {
    const own = item.dataset.pointer
    const hit = pointers.some((pointer) => pointer !== null && (pointer === own || pointer.startsWith(`${own}/`)))
    if (hit) openDetailsAround(item.querySelector('details'))
  }
}
