import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultSiteContent } from '@/content/defaults'
import type { Locale } from '@/i18n/config'
import { routing } from '@/i18n/routing'
import type { AgentSkill } from '@/lib/site-content-types'
import type { PostSummary } from '@/lib/types'
import { agentSkill, agentSkills } from '@/test/agent-skills'
import { setTestLocale } from '@/test/intl'
import { pageProps } from '@/test/page-props'
import { msg, renderWithIntl } from '@/test/render-intl'
import SkillsPage, { generateMetadata as listMetadata } from './page'
import SkillPage, { generateMetadata, generateStaticParams } from './[slug]/page'

const T = 'Site.agentSkills'
const shared = vi.hoisted(() => ({ list: [] as unknown[] }))
vi.mock('@/lib/site-content', async () => {
  const { defaultSiteContent } = await import('@/content/defaults')
  return {
    SITE_CONTENT_TAG: 'site-content',
    getSiteContent: async (locale: Locale) => ({ ...defaultSiteContent(locale), agentSkills: shared.list as AgentSkill[] }),
  }
})

vi.mock('@/lib/published-posts', () => ({ fetchAllPublishedPosts: vi.fn() }))
const { fetchAllPublishedPosts } = await import('@/lib/published-posts')

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

const post = (slug: string, language = 'vi') =>
  ({ slug, title: `Title of ${slug}`, language, category: null, series: null, cover: null }) as unknown as PostSummary

async function showList(skills: AgentSkill[], locale: Locale = 'vi') {
  shared.list = skills
  setTestLocale(locale)
  return renderWithIntl(await SkillsPage(pageProps(locale)), { locale })
}

const slugProps = (slug: string, locale: Locale = 'vi') => ({ params: Promise.resolve({ locale, slug }) }) as never

async function showSkill(skills: AgentSkill[], slug = skills[0]!.slug, locale: Locale = 'vi') {
  shared.list = skills
  setTestLocale(locale)
  // The facts are an async server component: resolved by hand, as React's client renderer cannot.
  return renderWithIntl(await resolveAsync(await SkillPage(slugProps(slug, locale))), { locale })
}

/** Awaits every async component of a tree, so that Testing Library can render it. */
async function resolveAsync(node: unknown): Promise<never> {
  if (Array.isArray(node)) return (await Promise.all(node.map(resolveAsync))) as never
  if (node === null || typeof node !== 'object' || !('props' in node)) return node as never
  const element = node as { type: unknown; props: { children?: unknown } }
  if (typeof element.type === 'function' && element.type.constructor.name === 'AsyncFunction') {
    return resolveAsync(await (element.type as (props: unknown) => Promise<unknown>)(element.props))
  }
  if (element.props.children === undefined) return node as never
  return { ...element, props: { ...element.props, children: await resolveAsync(element.props.children) } } as never
}

beforeEach(() => {
  vi.mocked(fetchAllPublishedPosts).mockResolvedValue([])
})
afterEach(() => vi.clearAllMocks())

describe.each(['vi', 'en'] as const)('/skills (%s)', (locale) => {
  const prefix = locale === 'en' ? '/en' : ''

  it('has one h1, the three steps in order, and every skill linked to its page', async () => {
    await showList(agentSkills(4), locale)
    expect(screen.getByRole('heading', { level: 1, name: msg(`${T}.title`) })).toBeInTheDocument()
    const steps = screen.getAllByRole('list').find((list) => list.tagName === 'OL')!
    expect(within(steps).getAllByRole('listitem')).toHaveLength(3)
    expect(steps.textContent).toContain(msg(`${T}.steps.copyText`))
    for (const { slug } of agentSkills(4)) {
      expect(screen.getByRole('link', { name: `Name of ${slug}` })).toHaveAttribute('href', `${prefix}/skills/${slug}`)
    }
  })

  it('says that nothing is shared yet and leads to the posts', async () => {
    const { container } = await showList([], locale)
    expect(screen.getByText(msg(`${T}.none`))).toBeInTheDocument()
    expect(screen.getByRole('link', { name: msg(`${T}.readPosts`) })).toHaveAttribute('href', `${prefix}/writing`)
    expect(container.querySelector('ul')).toBeNull()
  })

  it('has the metadata of its own language and canonical', async () => {
    const meta = await listMetadata(pageProps(locale))
    expect(meta.title).toBe(msg(`${T}.title`, {}, locale))
    expect(meta.alternates?.canonical).toBe(`${prefix}/skills`)
    expect(Object.keys(meta.alternates?.languages ?? {})).toEqual(expect.arrayContaining(['vi', 'en']))
  })
})

describe('/skills states', () => {
  it('one skill: every case of it, no grid and no free hook', async () => {
    const { container } = await showList(agentSkills(1))
    expect(screen.getByText('First case of skill-1')).toBeInTheDocument()
    expect(screen.getByText('Second case of skill-1')).toBeInTheDocument()
    expect(container.querySelector('ul')).toBeNull()
  })

  it('a case written twice is shown twice, without a React key warning', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const twice = agentSkill('one', { useWhen: ['The same case', 'The same case'] })
    const { unmount } = await showList([twice])
    expect(screen.getAllByText('The same case')).toHaveLength(2)
    unmount()
    await showSkill([twice])
    expect(screen.getAllByText('The same case')).toHaveLength(2)
    expect(error).not.toHaveBeenCalled()
    error.mockRestore()
  })

  it('several skills: only the first case of the first one', async () => {
    await showList(agentSkills(2))
    expect(screen.getByText('First case of skill-1')).toBeInTheDocument()
    expect(screen.queryByText('Second case of skill-1')).toBeNull()
  })

  it.each([
    [2, true],
    [3, false],
    [6, true],
    [7, false],
  ])('%i skills: a free hook in the grid: %s', async (count, hook) => {
    const { container } = await showList(agentSkills(count))
    expect(container.querySelectorAll('ul > li')).toHaveLength(count - 1 + (hook ? 1 : 0))
    const link = screen.queryByRole('link', { name: msg(`${T}.suggest`) })
    if (hook) expect(link).toHaveAttribute('href', '/#lien-he')
    else expect(link).toBeNull()
  })

  it('a skill without a command has no copy button', async () => {
    await showList([agentSkill('one'), agentSkill('two', { install: [] }), agentSkill('three')])
    expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual([
      msg(`${T}.copyName`, { name: 'Name of one', label: 'Agent One' }),
      msg(`${T}.copyInstallName`, { name: 'Name of three' }),
    ])
  })
})

describe('/skills/[slug]', () => {
  it('shows every command in full under its label, and the note to read the skill first', async () => {
    const install = [
      { label: 'Agent One', command: 'first --command\nsecond line' },
      { label: 'Agent Two', command: '<img src=x onerror=alert(1)>' },
    ]
    const { container } = await showSkill([agentSkill('one', { install })])
    expect([...container.querySelectorAll('pre')].map((pre) => pre.textContent)).toEqual(install.map((item) => item.command))
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByRole('heading', { level: 3, name: 'Agent Two' })).toBeInTheDocument()
    expect(screen.getByText(msg(`${T}.readFirst`))).toBeInTheDocument()
  })

  it('without a command there is no install section and no note', async () => {
    await showSkill([agentSkill('one', { install: [] })])
    expect(screen.queryByRole('heading', { name: msg(`${T}.installTitle`) })).toBeNull()
    expect(screen.queryByText(msg(`${T}.readFirst`))).toBeNull()
  })

  it('renders the body through the article renderer: a top heading goes down one level, a script does not pass', async () => {
    const body = '# Inside\n\nText **bold**\n\n<script>alert(1)</script>\n\n## _skill\n\n[bad](javascript:alert(1))'
    const { container } = await showSkill([agentSkill('one', { body })])
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { name: /Inside/ }).tagName).toBe('H2')
    expect(container.querySelector('script')).toBeNull()
    expect(container.innerHTML).not.toContain('javascript:')
    // A heading of the owner never takes an id of the page.
    expect(container.querySelectorAll('[id="_skill"]')).toHaveLength(1)
    expect(container.querySelector('[id="_skill"]')!.tagName).toBe('H1')
  })

  it('every id of the page itself starts with "_", which no heading of the body can take', async () => {
    const { container } = await showSkill([agentSkill('one', { body: '## Text' }), agentSkill('two')])
    const own = [...container.querySelectorAll('[id]')].filter((el) => !el.closest('[data-post-body]')).map((el) => el.id)
    expect(own).toEqual(['_skill', '_install', '_when', '_others'])
  })

  it('no body: no empty text column', async () => {
    const { container } = await showSkill([agentSkill('one', { body: '  ' })])
    expect(container.querySelector('[data-post-body]')).toBeNull()
    expect(screen.getByRole('heading', { name: msg(`${T}.whenTitle`) })).toBeInTheDocument()
  })

  it('facts: agents as a sentence, the date, the source by host and path; an empty one has no row', async () => {
    const { unmount } = await showSkill([
      agentSkill('one', { updated: '2026-12-01', sourceUrl: 'https://example.com/skills/one/' }),
    ])
    expect(screen.getAllByRole('term').map((term) => term.textContent)).toEqual([
      msg(`${T}.agentsLabel`),
      msg(`${T}.updatedLabel`),
      msg(`${T}.sourceLabel`),
    ])
    const source = screen.getByRole('link', { name: 'example.com/skills/one' })
    expect(source).toHaveAttribute('href', 'https://example.com/skills/one/')
    expect(source).toHaveAttribute('rel', 'noreferrer')
    unmount()

    await showSkill([agentSkill('one', { agents: [], sourceUrl: 'javascript:alert(1)' })])
    expect(screen.queryAllByRole('term')).toEqual([])
  })

  it('a related post: its real title, under the prefix of its own language', async () => {
    vi.mocked(fetchAllPublishedPosts).mockResolvedValue([post('other'), post('related', 'en')])
    await showSkill([agentSkill('one', { postSlug: 'related' })])
    expect(screen.getByRole('link', { name: 'Title of related' })).toHaveAttribute('href', '/en/posts/related')
  })

  it.each([
    ['is not published', () => vi.mocked(fetchAllPublishedPosts).mockResolvedValue([post('other')])],
    ['cannot be asked for', () => vi.mocked(fetchAllPublishedPosts).mockRejectedValue(new Error('down'))],
  ])('a related post that %s renders nothing', async (_case, arrange) => {
    arrange()
    const { container } = await showSkill([agentSkill('one', { postSlug: 'secret-draft' })])
    expect(container.innerHTML).not.toContain('secret-draft')
    expect(screen.queryByText(msg(`${T}.relatedLabel`))).toBeNull()
  })

  it('does not ask for the posts when no post is related', async () => {
    await showSkill([agentSkill('one')])
    expect(fetchAllPublishedPosts).not.toHaveBeenCalled()
  })

  it('other skills: the next three of the list, going round; none for the only one', async () => {
    const { unmount } = await showSkill(agentSkills(5), 'skill-4')
    const others = screen.getByRole('region', { name: msg(`${T}.othersTitle`) })
    expect(
      within(others)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/skills/skill-5', '/skills/skill-1', '/skills/skill-2'])
    unmount()

    await showSkill(agentSkills(1))
    expect(screen.queryByRole('heading', { name: msg(`${T}.othersTitle`) })).toBeNull()
  })

  it('an unknown slug is a 404, with a title for the crawler', async () => {
    shared.list = agentSkills(1)
    await expect(SkillPage(slugProps('nope'))).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(generateMetadata(slugProps('nope'))).resolves.toEqual({ title: msg(`${T}.notFoundTitle`) })
  })

  it('metadata and static params come from the list', async () => {
    shared.list = agentSkills(2)
    const meta = await generateMetadata(slugProps('skill-2', 'en'))
    expect(meta.title).toBe('Name of skill-2')
    expect(meta.description).toBe('Summary of skill-2')
    expect(meta.alternates?.canonical).toBe('/en/skills/skill-2')
    expect(await generateStaticParams()).toEqual(
      routing.locales.flatMap((locale) => [
        { locale, slug: 'skill-1' },
        { locale, slug: 'skill-2' },
      ]),
    )
  })
})

describe('the packaged default', () => {
  it.each(routing.locales)('%s: says that nothing is shared yet, and no skill has a page', async (locale) => {
    const packaged = defaultSiteContent(locale).agentSkills
    await showList(packaged, locale)
    expect(screen.getByText(msg(`${T}.none`, {}, locale))).toBeInTheDocument()
    await expect(SkillPage(slugProps('example-skill', locale))).rejects.toThrow('NEXT_NOT_FOUND')
    expect(await generateStaticParams()).toEqual([])
  })
})

describe('the tool of a skill', () => {
  /** The handle and head paths of the first drawing in `root`. */
  const drawing = (root: Element) =>
    [...root.querySelector('[data-tool]')!.querySelectorAll('path')].map((path) => path.getAttribute('d'))

  it('is the same on the list and on its own page', async () => {
    const list = await showList(agentSkills(6))
    const row = screen.getByRole('link', { name: 'Name of skill-4' }).closest('li')!
    const onList = drawing(row)
    list.unmount()

    const page = await showSkill(agentSkills(6), 'skill-4')
    expect(drawing(page.container)).toEqual(onList)
  })
})
