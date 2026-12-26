import { screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { msg, renderWithIntl } from '@/test/render-intl'
import { BookmarkList } from '@/app/[locale]/(site)/bookmarks/BookmarkList'
import { BookmarkButton } from './BookmarkButton'
import { CommentSection } from './comments/CommentSection'
import { LikeButton } from './LikeButton'
import { NotificationsCenter } from './notifications/NotificationsCenter'
import { ProfileCard } from './ProfileCard'
import { SiteChrome } from './SiteChrome'

/**
 * A site without the OAuth App shows a visitor no way to start a GitHub sign-in. Every guest entry point of the public pages
 * is rendered inside the real page shell (the header has one of its own), with the shell told both answers: the configured
 * case proves that the unconfigured one is not empty by accident.
 */

vi.mock('./Footer', () => ({ Footer: () => null }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/posts/a',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}))
vi.mock('@/lib/session-client', () => {
  const session = { status: 'anonymous', loggedOut: false }
  return {
    useSession: () => session,
    getSessionSnapshot: () => session,
    setAnonymous: vi.fn(),
    logout: vi.fn(),
    logoutEverywhere: vi.fn(),
  }
})

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      const data = url.endsWith('/like') ? { liked: false, count: 3 } : { threads: [], nextCursor: null }
      return Promise.resolve(new Response(JSON.stringify({ data }), { headers: { 'content-type': 'application/json' } }))
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function renderGuestPage(githubSignIn: boolean) {
  const view = renderWithIntl(
    <SiteChrome siteName="Blog" galleryLead={null} githubSignIn={githubSignIn} newsletterOpen>
      <LikeButton slug="a" />
      <BookmarkButton slug="a" />
      <CommentSection slug="a" />
      <ProfileCard />
      <BookmarkList headingId="saved" />
      <NotificationsCenter headingId="inbox" />
    </SiteChrome>,
  )
  // The like count and the first page of comments have arrived.
  await screen.findByText(msg(githubSignIn ? 'Site.comments.empty' : 'Site.comments.emptyReadOnly'))
  await waitFor(() => expect(view.container.querySelector('[data-like-placeholder]')).toBeNull())
  return view.container
}

const signInLinks = (container: HTMLElement) => container.querySelectorAll('a[href*="/api/auth/github/start"]')

describe('GitHub sign-in entry points', () => {
  it('are all there when GitHub sign-in is configured', async () => {
    const container = await renderGuestPage(true)

    // Header, like, save, comments, profile, saved posts, notifications.
    expect(signInLinks(container)).toHaveLength(7)
  })

  it('are all gone when it is not, and the pages say why instead of asking', async () => {
    const container = await renderGuestPage(false)

    expect(signInLinks(container)).toHaveLength(0)
    expect(container.querySelector('[data-account-placeholder]')).toBeNull()
    // The like count is still there to read.
    expect(screen.getByText(msg('Site.like.count', { n: 3, count: '3' }))).toBeInTheDocument()
    // No invitation to write the first comment either.
    expect(screen.queryByText(msg('Site.comments.empty'))).toBeNull()
    // Profile, saved posts and notifications.
    expect(screen.getAllByText(msg('Site.login.errors.disabled'))).toHaveLength(3)
    expect(screen.queryByText(msg('Site.profileCard.anonymous'))).toBeNull()
  })
})
