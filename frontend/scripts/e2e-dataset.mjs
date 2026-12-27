/**
 * Loads the neutral E2E dataset (e2e/fixtures/vi/dataset.mjs) through the admin API, the way an administrator would write it:
 * categories, tags, series, published posts, a cover picture, English translations, the "Best posts" order and one AI agent skill. It is run by
 * `node scripts/e2e-bootstrap.mjs --dataset`, after the packaged sample content and before the frontend build (the public pages are
 * prerendered from the data). A stack that already holds the dataset is left alone.
 *
 * Plain ESM with no dependency, like the bootstrap.
 */
import { readFileSync } from 'node:fs'
import { CATEGORIES, DATASET, FEATURED, SERIES, SKILL, TAGS } from '../e2e/fixtures/vi/dataset.mjs'
import { API, call } from './e2e-stack.mjs'

const COVER = new URL('../e2e/fixtures/cover.jpg', import.meta.url)

/** One admin call that must succeed; returns `data`. */
async function must(method, path, token, body) {
  const answer = await call(method, path, token, body)
  if (answer.status < 200 || answer.status >= 300) {
    throw new Error(`Dataset: ${method} ${path} answered HTTP ${answer.status} ${answer.code ?? ''}`.trim())
  }
  return answer.data
}

async function uploadCover(token, postId, altText) {
  const form = new FormData()
  form.set('file', new Blob([readFileSync(COVER)], { type: 'image/jpeg' }), 'cover.jpg')
  form.set('altText', altText)
  const response = await fetch(`${API}/api/v1/admin/posts/${postId}/cover`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    body: form,
  })
  if (!response.ok) throw new Error(`Dataset: the cover upload answered HTTP ${response.status}`)
}

/** Creates each item of `table` (categories, tags) and returns its id by key; the backend derives the slug from the name. */
async function createTopics(token, path, table, body) {
  const ids = {}
  for (const [key, item] of Object.entries(table)) {
    const created = await must('POST', path, token, body(item))
    if (created.slug !== item.slug) throw new Error(`Dataset: ${path} made the slug ${created.slug}, not ${item.slug}`)
    ids[key] = created.id
  }
  return ids
}

export async function loadDataset(token) {
  const loaded = await call('GET', `/api/v1/posts/${DATASET[0].slug}`)
  if (loaded.status === 200) {
    console.log('The E2E dataset is already loaded.')
    return
  }

  const categories = await createTopics(token, '/api/v1/admin/categories', CATEGORIES, (item) => ({
    name: item.name,
    description: item.description,
    translations: { en: { name: item.english, description: item.englishDescription } },
  }))
  const tags = await createTopics(token, '/api/v1/admin/tags', TAGS, (item) => ({
    name: item.name,
    translations: { en: { name: item.english } },
  }))
  const series = {}
  for (const [key, item] of Object.entries(SERIES)) {
    const created = await must('POST', '/api/v1/admin/series', token, {
      title: item.title,
      slug: item.slug,
      description: item.description,
      translations: { en: { name: item.english, description: item.englishDescription } },
    })
    series[key] = created.id
  }

  const ids = {}
  const fields = (post, text, slug, language) => ({
    title: text.title,
    excerpt: text.excerpt,
    content: text.content,
    categoryId: categories[post.category],
    tagIds: post.tags.map((tag) => tags[tag]),
    slug,
    language,
  })
  // One at a time: the order of publication is the order of the public lists.
  for (const post of DATASET) {
    const draft = await must('POST', '/api/v1/admin/posts', token, fields(post, post, post.slug, 'vi'))
    ids[post.slug] = draft.id
    if (post.cover) await uploadCover(token, draft.id, post.cover)
    await must('POST', `/api/v1/admin/posts/${draft.id}/publish`, token)
  }
  for (const [key, id] of Object.entries(series)) {
    const postIds = DATASET.filter((post) => post.series === key).map((post) => ids[post.slug])
    await must('PUT', `/api/v1/admin/series/${id}/posts`, token, { postIds })
  }
  // After the series are set: a translation draft joins the series of its source.
  for (const post of DATASET.filter((item) => item.en)) {
    const slug = `${post.slug}-en`
    const draft = await must('POST', `/api/v1/admin/posts/${ids[post.slug]}/translations`, token, { language: 'en', slug })
    await must('PUT', `/api/v1/admin/posts/${draft.id}`, token, fields(post, post.en, slug, 'en'))
    await must('POST', `/api/v1/admin/posts/${draft.id}/publish`, token)
  }
  await must('PUT', '/api/v1/admin/posts/featured-order', token, { postIds: FEATURED.map((slug) => ids[slug]) })
  // Saved for the default language only: the other one falls back to it.
  await must('PUT', '/api/v1/admin/site-content/agent_skills?locale=vi', token, { schemaVersion: 1, payload: { items: [SKILL] } })
  console.log(`E2E dataset loaded: ${DATASET.length} posts in two series.`)
}
