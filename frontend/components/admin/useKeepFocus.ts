import { useEffect, useRef, type RefObject } from 'react'
import { focusStayedIn } from './useRowAction'

function canFocus(element: Element | null): element is HTMLElement {
  return element instanceof HTMLElement && element.isConnected && !element.matches(':disabled')
}

/**
 * Focus after a button that disabled itself. A control that is `disabled` while its action runs drops focus to <body>, and
 * some stay disabled afterwards (nothing left to send) or leave the page with what they removed.
 *
 * Call `keepFocus(...fallbacks)` in the handler, before the state changes. Once `locked` is false, focus goes back to the
 * control that held it, or else to the first fallback that is on the page and enabled. Nothing moves when no control held the
 * focus (a pointer, in a browser that does not focus a clicked button), or when the person moved elsewhere while waiting.
 */
export function useKeepFocus(locked: boolean) {
  const kept = useRef<{ origin: Element; fallbacks: RefObject<HTMLElement | null>[] } | null>(null)

  // After every render, with no dependency list: a change made on screen only ("Add" on the series parts) never locks.
  useEffect(() => {
    const next = kept.current
    if (next === null || locked) return
    kept.current = null
    if (!focusStayedIn(next.origin)) return
    ;[next.origin, ...next.fallbacks.map((ref) => ref.current)].find(canFocus)?.focus()
  })

  return function keepFocus(...fallbacks: RefObject<HTMLElement | null>[]) {
    const origin = document.activeElement
    kept.current = origin === null || origin === document.body ? null : { origin, fallbacks }
  }
}
