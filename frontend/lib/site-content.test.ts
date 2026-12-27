import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultSiteContent } from '@/content/defaults'
import { getSiteContent } from './site-content'

const getJson = vi.hoisted(() => vi.fn())
// The setup file replaces this module with the packaged defaults; here the real reader is under test.
vi.unmock('@/lib/site-content')
vi.mock('./fetch-json', () => ({ getJson }))

const answer = (sections: Record<string, unknown>) => ({
  data: { locale: 'en', defaultLocale: 'en', locales: ['en'], sections },
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('getSiteContent and agent_skills', () => {
  it('falls back to the packaged default when the backend does not know the key', async () => {
    const site = { name: 'Stored', tagline: '', positioning: '' }
    getJson.mockResolvedValue(answer({ site }))

    const content = await getSiteContent('en')

    expect(content.site).toEqual(site)
    expect(content.agentSkills).toEqual(defaultSiteContent('en').agentSkills)
  })

  it('returns the stored list, an empty one included', async () => {
    getJson.mockResolvedValue(answer({ agent_skills: { items: [] } }))

    expect((await getSiteContent('en')).agentSkills).toEqual([])
  })
})
