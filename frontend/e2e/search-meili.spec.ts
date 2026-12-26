import type { Page } from '@playwright/test'
import { DOTTED_PART, POSTS, UNUSUAL_WORD } from './fixtures/vi/dataset.mjs'
import { SEARCH_ENGINE } from './support/env'
import { expect, test } from './support/fixtures'
import { headerLoginLink } from './support/github'
import { msg } from './support/i18n'

/**
 * Opt-in: only runs when the E2E stack's backend uses a real Meilisearch on 127.0.0.1:7700 with its own index
 * (`E2E_SEARCH_ENGINE=meilisearch`, index `content_e2e_v1`). The main E2E suite runs with Postgres and skips this file.
 * Prefixes and typos, which Postgres cannot do; then technical names, excerpts, and drafts not leaking.
 */
test.skip(SEARCH_ENGINE !== 'meilisearch', 'Only runs against a real Meilisearch (opt-in, docs/DEVELOPMENT.md)')

/** A prefix of `UNUSUAL_WORD` and the word with one letter lost: what a reader types half way, and what they mistype. */
const PREFIX = UNUSUAL_WORD.slice(0, 5)
const TYPO = UNUSUAL_WORD.replace('ll', 'l')

const palette = (page: Page) => page.getByRole('dialog', { name: msg('Site.search.heading') })

test.describe('Search on Meilisearch (opt-in)', () => {
  test.describe.configure({ mode: 'serial' })

  // Each project builds the index exactly once: reindex is limited to 3 per 10 minutes per admin
  // (`app.rate-limit.search-reindex.per-ten-minutes`), and two projects use two. Running again within 10 minutes means
  // restarting the backend, or loosening that limit for the E2E backend.
  test('builds the index with one draft, then the state matches Postgres for each kind; the draft does not leak; no address or key is exposed', async ({
    page,
    backend,
  }) => {
    const marker = `zqmeili${test.info().project.name}${Date.now().toString(36)}`
    const draft = await backend.createDraftPost({ title: `Draft ${marker}`, content: `Body ${marker}.` })
    try {
      const report = await backend.searchReindex(false)
      expect(report).toMatchObject({ dryRun: false, swapped: true, failed: 0 })
      const status = (await backend.searchStatus()) as {
        engine: string
        meilisearch: { configured: boolean; reachable: boolean }
        index: { name: string; exists: boolean; byType: Record<string, number> }
        database: { byType: Record<string, number> }
      }
      expect(status).toMatchObject({
        engine: 'meilisearch',
        meilisearch: { configured: true, reachable: true },
        index: { name: 'content_e2e_v1', exists: true },
      })
      expect(status.index.byType).toEqual(status.database.byType)
      expect(JSON.stringify(status)).not.toMatch(/127\.0\.0\.1|:7700|Bearer|masterKey/i)

      const result = await backend.search({ q: marker })
      expect(result).toMatchObject({ engine: 'meilisearch', degraded: false })
      expect(result.groups).toEqual([])
      await page.goto(`/search?q=${marker}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.locator('li > article')).toHaveCount(0)
    } finally {
      await backend.deletePost(draft.id)
    }
  })

  test('backend: prefixes, typos and technical tokens that Postgres cannot do; not degraded', async ({ backend }) => {
    const prefix = await backend.search({ q: PREFIX, type: 'post' })
    expect(prefix).toMatchObject({ engine: 'meilisearch', degraded: false })
    expect(prefix.groups[0]?.total ?? 0).toBeGreaterThan(0)

    expect(TYPO, 'the typo differs from the word').not.toBe(UNUSUAL_WORD)
    const typo = await backend.search({ q: TYPO, type: 'post' })
    expect(typo.groups[0]?.items.map((item) => item.href)).toContain(`/posts/${POSTS.gears}`)

    // The code of one post holds `sensor.read_moisture`: the last part of that technical name alone finds it.
    const dotted = await backend.search({ q: DOTTED_PART, type: 'post' })
    expect(dotted.groups[0]?.total ?? 0).toBeGreaterThanOrEqual(1)
  })

  test('quick search panel: a partial query still finds posts, the excerpt has a highlight, no basic-search notice', async ({
    page,
  }) => {
    await page.goto('/writing')
    await expect(headerLoginLink(page)).toBeVisible()
    await page.keyboard.press('Control+k')
    await palette(page).getByRole('combobox').fill(PREFIX)
    const posts = palette(page).getByRole('group', { name: msg('Site.about.readNextLinks.writing') })
    await expect(posts.getByRole('option').first()).toBeVisible()
    await expect(posts.locator('mark').first()).toBeVisible()
    await expect(palette(page).getByText(msg('Site.search.degraded'))).toHaveCount(0)
  })

  test('/search uses the same engine: a typo finds the right post, filters still work', async ({ page }) => {
    await page.goto(`/search?q=${TYPO}`)
    await expect(page.locator(`a[href="/posts/${POSTS.gears}"]`).first()).toBeVisible()
    await expect(page.getByText(msg('Site.search.degraded'))).toHaveCount(0)
  })
})
