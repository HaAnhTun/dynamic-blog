'use client'

import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { button } from './ui'

/**
 * Asks again when a page is left through an in-app link with unsaved changes. In place, no `window.confirm` (the browser box blocks the
 * whole page and its text cannot be set). Focus goes to stay when shown: another Enter on the same spot must be the safe action. Leave
 * goes exactly where the person meant to go (`href`), and carries `data-leave-confirmed` so the link blocker lets it through.
 */
export function LeavePrompt({
  question,
  href,
  onStay,
  className,
}: {
  question: string
  href: string
  onStay: () => void
  className: string
}) {
  const t = useTranslations('Admin.editor')
  const promptId = useId()
  const stay = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    stay.current?.focus()
  }, [])
  return (
    <div
      role="group"
      aria-labelledby={promptId}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onStay()
      }}
      className={`flex flex-wrap items-center gap-x-4 gap-y-2 border-amber-200 bg-amber-50 py-2.5 ${className}`}
    >
      <p id={promptId} className="text-sm text-amber-900">
        {question}
      </p>
      <div className="flex gap-2">
        <button ref={stay} type="button" onClick={onStay} className={button('secondary', 'sm')}>
          {t('stay')}
        </button>
        <Link href={href} data-leave-confirmed="" className={button('danger', 'sm')}>
          {t('leave')}
        </Link>
      </div>
    </div>
  )
}

/**
 * The question, or null, for a page whose links are all around the form (the menu, the tabs, the side column): `beforeunload` says nothing
 * about them. The listener is on the window, in the capture phase, so that it runs before next/link, which leaves a prevented event alone.
 * A link that opens elsewhere, downloads, or leads to the page already open loses nothing and is let through.
 */
export function useLeavePrompt(dirty: boolean): ReactNode {
  const t = useTranslations('Admin.common')
  const [href, setHref] = useState<string | null>(null)
  const trigger = useRef<HTMLElement | null>(null)
  // Saved, or put back as it was: nothing to ask any more.
  if (!dirty && href !== null) setHref(null)

  useEffect(() => {
    if (!dirty) return
    function block(event: MouseEvent) {
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!(anchor instanceof HTMLAnchorElement)) return
      if (anchor.target === '_blank' || anchor.hasAttribute('download') || anchor.dataset.leaveConfirmed !== undefined) return
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const url = new URL(anchor.href, window.location.href)
      if (url.origin !== window.location.origin) return
      if (url.pathname === window.location.pathname && url.search === window.location.search) return
      event.preventDefault()
      trigger.current = anchor
      setHref(`${url.pathname}${url.search}${url.hash}`)
    }
    window.addEventListener('click', block, true)
    return () => window.removeEventListener('click', block, true)
  }, [dirty])

  if (!dirty || href === null) return null
  return (
    <LeavePrompt
      // Another link pressed meanwhile asks anew: the focus goes to stay again.
      key={href}
      question={t('leaveQuestion')}
      href={href}
      onStay={() => {
        setHref(null)
        trigger.current?.focus()
        // The phone menu closed after the press, and a hidden link takes no focus: the button that saves is the next best place.
        if (document.activeElement !== trigger.current) {
          document.querySelector<HTMLElement>('[data-action-bar] button[type="submit"]')?.focus()
        }
      }}
      className="mb-3 rounded-md border px-3"
    />
  )
}
