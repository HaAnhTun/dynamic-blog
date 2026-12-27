'use client'

import { useTranslations } from 'next-intl'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { useId, useRef, useState } from 'react'
import { button } from '@/components/admin/ui'
import { ArrowUpRightIcon, MenuIcon, XIcon } from '@/components/icons'
import AdminNav from './AdminNav'

/**
 * Pages without a sidebar, taking the full width:
 * - the post editor (new and edit), like Ghost's editor: it needs room for the writing area and the settings column;
 * - the full-page preview of a post: the post must be at the blog's reading width, not squeezed by
 *   the sidebar's column.
 * Both have their own top bar with a "Posts" link to go back.
 *
 * Matched by path segment, not by prefix: /admin/posts/x/edit/thua is not an editor page.
 */
export function isFullWidthRoute(pathname: string): boolean {
  return pathname === '/admin/posts/new' || /^\/admin\/posts\/[^/]+\/(edit|preview)$/.test(pathname)
}

/**
 * Admin navigation frame: site name, then nav. From `lg` it is a fixed left sidebar of full screen height;
 * below `lg` it is a sticky top bar with a "Menu" button that opens/closes the nav right below it.
 *
 * A disclosure rather than a modal drawer: the nav stays a block in the page, no focus trap, no
 * scroll lock; opening pushes the content down. The bar is sticky, so an open menu taller than the window scrolls inside itself:
 * otherwise its end could only be reached at the end of the page. Fewer states than a dialog for a screen only the
 * site owner uses, and Escape still closes it. Pressing a link closes the menu.
 */
export default function AdminSidebar({ siteName, role }: { siteName: string; role: string | null }) {
  const t = useTranslations('Admin.shell')
  const pathname = usePathname() ?? '/admin'
  const navId = useId()
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)

  if (isFullWidthRoute(pathname)) return null

  return (
    <header
      className={`sticky top-0 z-30 border-b border-neutral-200 bg-neutral-50 lg:h-dvh lg:w-58 lg:shrink-0 lg:self-start lg:overflow-y-auto lg:border-r lg:border-b-0 ${
        open ? 'max-lg:max-h-dvh max-lg:overflow-y-auto max-lg:overscroll-contain' : ''
      }`}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpen(false)
          toggle.current?.focus()
        }
      }}
    >
      <div className="flex min-h-full flex-col px-4 lg:px-3">
        <div className="sticky top-0 z-10 flex min-h-13 items-center gap-3 bg-neutral-50 lg:static lg:min-h-0 lg:px-2 lg:pt-4">
          {/* Not a link: "Posts" in the nav already is the way back to the admin home. */}
          {/* In the narrow sidebar the link beside it leaves about fourteen letters a line, so a longer name takes a second one. */}
          <p className="min-w-0 text-sm leading-5 font-semibold text-neutral-900 max-lg:truncate lg:line-clamp-2 lg:[overflow-wrap:anywhere]">
            {siteName}
          </p>
          <Link
            href="/"
            onClick={() => setOpen(false)}
            className="ml-auto inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-sm text-[13px] font-medium text-neutral-600 transition-colors duration-150 motion-reduce:transition-none hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 outline-brand lg:min-h-0 pointer-coarse:min-h-11"
          >
            {t('viewBlog')}
            <ArrowUpRightIcon size={14} />
          </Link>
          <button
            ref={toggle}
            type="button"
            aria-expanded={open}
            aria-controls={navId}
            onClick={() => setOpen((current) => !current)}
            className={button('ghost', 'md', '-mr-2 px-2! lg:hidden')}
          >
            {open ? <XIcon /> : <MenuIcon />}
            {t('menu')}
          </button>
        </div>
        <AdminNav id={navId} role={role} open={open} onNavigate={() => setOpen(false)} />
      </div>
    </header>
  )
}
