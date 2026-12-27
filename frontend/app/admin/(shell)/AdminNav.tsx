'use client'

import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { type ComponentType, useId } from 'react'
import AdminLanguageSwitcher from '@/components/admin/AdminLanguageSwitcher'
import { button } from '@/components/admin/ui'
import {
  ImagesIcon,
  InboxIcon,
  type IconProps,
  LayersIcon,
  MailIcon,
  MessageSquareIcon,
  NewspaperIcon,
  PenLineIcon,
  ShieldIcon,
  SlidersIcon,
  StarIcon,
  TagsIcon,
  TrendingUpIcon,
  UserPlusIcon,
  UsersIcon,
} from '@/components/icons'
import LogoutButton from './LogoutButton'

/** The groups of the sidebar, in their order. Labels in `Admin.shell.groups`. */
const GROUPS = ['content', 'readers', 'site'] as const

export type AdminSection = {
  href: string
  /** Key of the label in `Admin.shell.nav`. */
  labelKey: string
  /** Path segment this item owns, if different from `href`. "Posts" lives at /admin but
   *  the post edit pages live under /admin/posts. */
  prefix?: string
  icon: ComponentType<IconProps>
  group: (typeof GROUPS)[number]
  /** Only ADMIN sees this item; the backend still rejects AUTHOR on every such page. */
  adminOnly?: boolean
}

/**
 * The management items, in three groups: what the blog is made of, who reads it and what they send, and the site itself. Inside a group
 * the daily work comes first. Each item has an icon before the label, like Ghost's sidebar: a deliberate exception
 * to the "no icon on nav labels" rule (noted in components/icons.tsx), for the admin sidebar only.
 * The icon stays aria-hidden, the name is text, and no two items share one. An AUTHOR sees the items without `adminOnly`: their own posts,
 * the analytics of those posts, and Security, the one place a signed-in account manages its own sign-in.
 */
export const adminSections: readonly AdminSection[] = [
  { href: '/admin', labelKey: 'posts', prefix: '/admin/posts', icon: NewspaperIcon, group: 'content' },
  { href: '/admin/topics', labelKey: 'topics', icon: TagsIcon, group: 'content', adminOnly: true },
  { href: '/admin/series', labelKey: 'series', icon: LayersIcon, group: 'content', adminOnly: true },
  { href: '/admin/curated', labelKey: 'curated', icon: StarIcon, group: 'content', adminOnly: true },
  { href: '/admin/gallery', labelKey: 'gallery', icon: ImagesIcon, group: 'content', adminOnly: true },
  { href: '/admin/analytics', labelKey: 'analytics', icon: TrendingUpIcon, group: 'readers' },
  { href: '/admin/comments', labelKey: 'comments', icon: MessageSquareIcon, group: 'readers', adminOnly: true },
  { href: '/admin/contact', labelKey: 'contact', icon: InboxIcon, group: 'readers', adminOnly: true },
  { href: '/admin/newsletter', labelKey: 'newsletter', icon: MailIcon, group: 'readers', adminOnly: true },
  { href: '/admin/users', labelKey: 'users', icon: UsersIcon, group: 'readers', adminOnly: true },
  { href: '/admin/applications', labelKey: 'applications', icon: UserPlusIcon, group: 'readers', adminOnly: true },
  { href: '/admin/settings', labelKey: 'settings', icon: SlidersIcon, group: 'site', adminOnly: true },
  { href: '/admin/security', labelKey: 'security', icon: ShieldIcon, group: 'site' },
]

/** The items a role sees: ADMIN sees all; AUTHOR (or an unknown role) sees only their own posts. */
export function sectionsFor(role: string | null): AdminSection[] {
  if (role === 'ADMIN') return [...adminSections]
  return adminSections
    .filter((item) => !item.adminOnly)
    .map((item) => (item.href === '/admin' ? { ...item, labelKey: 'myPosts' } : item))
}

const NEW_POST = '/admin/posts/new'

/**
 * `/admin` matches exactly, not by prefix: every admin URL starts with /admin, so prefix matching
 * would light up "Posts" on every page. The other prefixes match by segment
 * (`=== p || startsWith(p + '/')`), so /admin/series-cu does not light up "Series".
 *
 * The new-post page lives under /admin/posts but already has its own link, "Write a post"; it gets
 * aria-current, and no other item does, so two links never both say "this is the current page".
 * (The editor page currently has no sidebar, see AdminSidebar; the rule is kept so it is right everywhere.)
 */
export function isCurrentAdminSection(pathname: string, item: AdminSection): boolean {
  if (pathname === item.href) return true
  if (pathname === NEW_POST) return false
  const prefix = item.prefix ?? item.href
  if (prefix === '/admin') return false
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

/** One sidebar item. 44px high in the phone menu and under a finger at any width. */
const ITEM =
  'flex min-h-11 items-center gap-2.5 rounded-md px-2 py-1 text-[15px] leading-5 font-medium transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-2 outline-brand lg:min-h-8 lg:text-sm pointer-coarse:min-h-11'
const ITEM_IDLE = 'text-neutral-700 hover:bg-neutral-200/60 hover:text-neutral-900'
const ITEM_CURRENT = 'bg-neutral-200/70 text-neutral-900'
/** Two columns in the phone menu, so that it fits on the screen. */
const ITEMS = 'grid grid-cols-2 gap-x-2 lg:grid-cols-1'

export default function AdminNav({
  role,
  id,
  open = true,
  onNavigate,
}: {
  role: string | null
  id?: string
  /**
   * Only meaningful below `lg`: whether the phone dropdown menu is open or closed (AdminSidebar holds
   * the state). From `lg` the sidebar is always visible. Open by default, so the nav stands on its own.
   */
  open?: boolean
  /** Called when a link is pressed: the phone menu closes once a choice is made. */
  onNavigate?: () => void
}) {
  const t = useTranslations('Admin.shell')
  // '' on the first render in some environments; same as the public Header.
  const pathname = usePathname() ?? '/admin'

  const labelId = useId()
  const sections = sectionsFor(role)
  // Three items need no headings.
  const grouped = sections.length > 5

  const items = (list: AdminSection[]) =>
    list.map((item) => {
      const current = isCurrentAdminSection(pathname, item)
      const Icon = item.icon
      return (
        <li key={item.href}>
          <Link
            href={item.href}
            // undefined removes the attribute entirely; aria-current="false" is a present string.
            aria-current={current ? 'page' : undefined}
            onClick={onNavigate}
            className={`${ITEM} ${current ? ITEM_CURRENT : ITEM_IDLE}`}
          >
            <Icon className={current ? 'text-brand' : 'text-neutral-500'} />
            {t(`nav.${item.labelKey}`)}
          </Link>
        </li>
      )
    })

  return (
    // One <nav> for both layouts: sidebar from lg, dropdown menu below lg. There is no second copy
    // for phones, so there is exactly one "Admin" region in the accessibility tree at every width.
    <nav id={id} aria-label={t('navLabel')} className={`${open ? 'flex' : 'hidden'} flex-1 flex-col pt-2 pb-3 lg:flex lg:pt-3.5`}>
      {/* The main job of the whole admin. Bordered, not solid: the one black button on screen is the page's own. */}
      <Link
        href={NEW_POST}
        aria-current={pathname === NEW_POST ? 'page' : undefined}
        onClick={onNavigate}
        className={button('secondary', 'md', 'w-full justify-start px-[7px]!')}
      >
        <PenLineIcon />
        {t('newPost')}
      </Link>

      <ul aria-label={t('sectionsLabel')} className={grouped ? '' : `mt-4 ${ITEMS}`}>
        {grouped
          ? GROUPS.map((group) => (
              <li key={group} className="mt-4 lg:mt-4.5">
                {/* A paragraph, not a heading: it would come before the h1 of the page. */}
                <p id={`${labelId}-${group}`} className="px-2 pb-1 text-[13px] leading-4 font-medium text-neutral-500 lg:text-xs">
                  {t(`groups.${group}`)}
                </p>
                <ul aria-labelledby={`${labelId}-${group}`} className={ITEMS}>
                  {items(sections.filter((item) => item.group === group))}
                </ul>
              </li>
            ))
          : items(sections)}
      </ul>

      <div className="mt-auto pt-5">
        <AdminLanguageSwitcher className="border-t border-neutral-200 pt-2.5" />
        <div className="flex flex-wrap items-center justify-between gap-x-2 pt-1 pl-2">
          {role !== null ? (
            <p className="text-[13px] whitespace-nowrap text-neutral-600">
              {t.rich('role', { role, strong: (chunks) => <span className="font-medium text-neutral-800">{chunks}</span> })}
            </p>
          ) : (
            <span />
          )}
          <LogoutButton />
        </div>
      </div>
    </nav>
  )
}
