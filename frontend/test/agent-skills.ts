import type { AgentSkill } from '@/lib/site-content-types'

/** An invented skill; `over` replaces what a test is about. */
export function agentSkill(slug: string, over: Partial<AgentSkill> = {}): AgentSkill {
  return {
    slug,
    name: `Name of ${slug}`,
    summary: `Summary of ${slug}`,
    agents: ['Agent One', 'Agent Two'],
    useWhen: [`First case of ${slug}`, `Second case of ${slug}`],
    install: [{ label: 'Agent One', command: `git clone https://example.com/${slug}.git \\\n  ~/skills/${slug}` }],
    body: '',
    sourceUrl: null,
    postSlug: null,
    updated: null,
    ...over,
  }
}

/** `count` skills: skill-1, skill-2, ... */
export function agentSkills(count: number): AgentSkill[] {
  return Array.from({ length: count }, (_, index) => agentSkill(`skill-${index + 1}`))
}
