import sharp from 'sharp'
import { POSTS } from '../fixtures/vi/dataset.mjs'
import { openSettingsGroup } from '../support/admin'
import { expect, test } from '../support/fixtures'
import { naturalSize, readSeo } from '../support/page'
import { markerAtTopLeft, phonePhoto, usesGeneratedPhoto } from '../support/photos'
import { msg } from '../support/i18n'
import { seriesNav } from '../support/left-rail'

/**
 * Cover image from a real phone photo: a portrait JPEG > 4 MB, pixels stored landscape
 * with EXIF Orientation 6 and GPS. The browser downsizes, the server rotates and strips metadata; on the post page
 * image must stand upright. Uses a middle part of the dataset's series that has no cover image, so this is also the
 * "post belongs to a series with a cover image" case; afterwards it is removed and the post returns to how it was.
 */
const SLUG = POSTS.seriesNoCover

test('portrait phone photo as cover: upright on the post page, is the og:image, can be removed', async ({
  adminPage: page,
  backend,
}, testInfo) => {
  test.setTimeout(120_000)
  const before = await backend.post(SLUG)
  // Uploading a new cover DELETES the old cover: never run this on a post that already has an image.
  test.skip(!!before.cover, `${SLUG} already has a cover image; this test would replace and delete it`)
  const altText = `Cover image E2E ${testInfo.project.name} ${Date.now()}`
  const panel = page.getByRole('region', { name: msg('Admin.editor.cover.heading') })

  try {
    await page.goto(`/admin/posts/${before.id}/edit`)
    await openSettingsGroup(page, msg('Admin.editor.cover.heading'))
    await expect(panel.getByText(msg('Admin.editor.cover.none'), { exact: false })).toBeVisible()
    await panel.getByLabel(msg('Admin.editor.cover.altLabel')).fill(altText)
    await panel.getByLabel(msg('Admin.editor.cover.chooseLabel')).setInputFiles(await phonePhoto())
    await panel.getByRole('button', { name: msg('Admin.editor.cover.upload') }).click()
    await expect(panel.getByRole('status')).toHaveText(msg('Admin.editor.cover.uploaded'), { timeout: 60_000 })
    await expect(panel.getByRole('img', { name: msg('Admin.editor.cover.currentAlt') })).toBeVisible()

    // Saved: portrait (orientation applied), long side <= 2400, alt text exactly as typed.
    const cover = (await backend.post(SLUG)).cover!
    expect(cover.height, `${cover.width}×${cover.height}`).toBeGreaterThan(cover.width)
    expect(Math.max(cover.width, cover.height)).toBeLessThanOrEqual(2400)
    expect(cover.altText).toBe(altText)

    // Post page: the cover (optimized next/image variant) is upright, the series block is still the right part.
    await page.goto(`/posts/${SLUG}`)
    const hero = page.getByRole('article').getByRole('img', { name: altText, exact: true })
    const shown = await naturalSize(hero)
    expect(shown.height, `${shown.width}×${shown.height}`).toBeGreaterThan(shown.width)
    await expect(await seriesNav(page, before.series!.title)).toContainText(
      msg('Site.seriesBlock.partOf', { current: before.series!.partNumber!, total: before.series!.partCount! }),
    )
    // og:image is the 1200px variant of the cover via /_next/image; JSON-LD keeps the original file under /media/.
    const seo = await readSeo(page)
    const og = new URL(seo.og['og:image'])
    expect(og.pathname).toBe('/_next/image')
    expect(og.searchParams.get('url')).toBe(`/media/${cover.fileName}`)
    const article = seo.jsonLd.find((block) => block['@type'] === 'BlogPosting')!
    expect(article.image).toBe(new URL(`/media/${cover.fileName}`, og).href)

    // The original file is served at /media: a portrait JPEG, with no EXIF (GPS, orientation) left.
    const media = await page.request.get(`/media/${cover.fileName}`)
    expect(media.status()).toBe(200)
    expect(media.headers()['content-type']).toBe('image/jpeg')
    expect(media.headers()['cache-control']).toContain('immutable')
    const bytes = await media.body()
    const metadata = await sharp(bytes).metadata()
    expect([metadata.width, metadata.height]).toEqual([cover.width, cover.height])
    expect(metadata.exif, 'EXIF/GPS was removed').toBeUndefined()
    expect(metadata.orientation ?? 1).toBe(1)
    if (usesGeneratedPhoto) expect(await markerAtTopLeft(bytes), 'rotated the right way, not just "portrait"').toBe(true)

    // Removal: the post goes back to its cover art, og:image returns to the post's share card, the image file is gone.
    await page.goto(`/admin/posts/${before.id}/edit`)
    await openSettingsGroup(page, msg('Admin.editor.cover.heading'))
    await panel.getByRole('button', { name: msg('Admin.editor.cover.remove') }).click()
    await expect(panel.getByRole('status')).toHaveText(msg('Admin.editor.cover.removed'))
    await expect(panel.getByText(msg('Admin.editor.cover.none'), { exact: false })).toBeVisible()
    expect((await backend.post(SLUG)).cover ?? null).toBeNull()

    await page.goto(`/posts/${SLUG}`)
    await expect(page.getByRole('article').getByRole('img', { name: altText })).toHaveCount(0)
    expect(new URL((await readSeo(page)).og['og:image']).pathname).toBe(`/api/og/posts/${SLUG}`)
    expect((await page.request.get(`/media/${cover.fileName}`)).status()).toBe(404)
  } finally {
    // Safety net if the test breaks midway: the shared stack must not keep a temporary cover image.
    if ((await backend.post(SLUG)).cover) await backend.deleteCover(before.id)
  }
})
