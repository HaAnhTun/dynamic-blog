/**
 * What a browser does when the focused control is disabled or leaves the page: the focus goes to <body>. jsdom leaves it on a
 * disabled control, and blur() does nothing there, so it is moved to a stray button first.
 */
export function dropFocus(): void {
  const stray = document.body.appendChild(document.createElement('button'))
  stray.focus()
  stray.blur()
  stray.remove()
}
