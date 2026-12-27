import { expect, test } from '../support/fixtures'
import { msg } from '../support/i18n'
import { seriesNav } from '../support/left-rail'
import { escapeRegExp, msgStart } from '../support/admin'

/**
 * Lifecycle of a series created in the admin, checked in all three places: the admin UI, the backend, the public pages.
 * The two posts added are posts that belong to NO series: adding a post that is in another series moves it
 * over and punches a hole in that series. Deleting the series only makes the two posts leave it.
 */
test('create a series, add two posts, reorder, delete — the public pages follow each step', async ({
  adminPage: page,
  backend,
}, testInfo) => {
  test.setTimeout(120_000)
  const loose = (await backend.publishedPosts()).filter((post) => !post.series)
  expect(loose.length, 'need two posts that belong to no series').toBeGreaterThanOrEqual(2)
  // The two oldest posts: far from the posts other specs read (a lone post in the middle of the list, the curated posts).
  const [first, second] = loose.slice(-2)
  const title = `Series E2E ${testInfo.project.name} ${Date.now()}`

  try {
    await page.goto('/admin/series')
    const create = page.getByRole('region', { name: msg('Admin.series.createHeading') })
    // Closed until wanted; opening it gives the focus to the name.
    await create.getByText(msg('Admin.series.createHeading'), { exact: true }).click()
    await expect(create.getByLabel(msg('Admin.series.form.titleLabel'))).toBeFocused()
    await create.getByLabel(msg('Admin.series.form.titleLabel')).fill(title)
    await create
      .getByLabel(msg('Admin.topics.manager.descriptionLabel'))
      .fill('Temporary series of the E2E suite; deleted right at the end of the test.')
    await create.getByRole('button', { name: msg('Admin.series.create') }).click()
    await expect(page).toHaveURL(/\/admin\/series\/[0-9a-f-]{36}$/)
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    await expect(page.getByLabel(msg('Admin.series.form.titleLabel'))).toHaveValue(title)
    const slug = await page.getByLabel(msg('Admin.editor.slugLabel'), { exact: true }).inputValue()
    expect(slug).toMatch(/^series-e2e-[a-z0-9-]+$/)

    // Add the two posts in order, then save.
    const parts = page.getByRole('list', { name: msg('Admin.series.parts.orderLabel') })
    for (const post of [first, second]) {
      await page.getByLabel(msg('Admin.series.parts.addLabel')).selectOption({ label: post.title })
      await page.getByRole('button', { name: msg('Admin.editor.inlineCreate.add'), exact: true }).click()
    }
    await expect(parts.locator('[data-title]')).toHaveText([first.title, second.title])
    await expect(page.getByText(msg('Admin.series.parts.unsaved'))).toBeVisible()
    await page.getByRole('button', { name: msg('Admin.series.parts.save') }).click()
    await expect(page.getByText(msg('Admin.series.parts.orderSaved'))).toBeVisible()
    await expect(page.getByText(msg('Admin.series.parts.unsaved'))).toHaveCount(0)
    expect((await backend.series(slug))?.posts.map((post) => post.slug)).toEqual([first.slug, second.slug])

    // Public page: the series has two parts in the right order, the first post knows it is "Part 1/2".
    await page.goto(`/series/${slug}`)
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    const rows = page
      .getByRole('main')
      .locator('ol')
      .filter({ has: page.getByRole('heading', { level: 2 }) })
    await expect(rows.getByRole('heading', { level: 2 })).toHaveText([first.title, second.title])
    await page.goto(`/posts/${first.slug}`)
    await expect(await seriesNav(page, title)).toContainText(msg('Site.seriesBlock.partOf', { current: '1', total: '2' }))

    // Reorder: part two moves to the top.
    await page.goto('/admin/series')
    await page.getByRole('link', { name: msg('Admin.series.editAria', { title }) }).click()
    await parts.getByRole('button', { name: msg('Admin.series.parts.moveUpLabel', { title: second.title }) }).click()
    await expect(parts.locator('[data-title]')).toHaveText([second.title, first.title])
    await page.getByRole('button', { name: msg('Admin.series.parts.save') }).click()
    await expect(page.getByText(msg('Admin.series.parts.orderSaved'))).toBeVisible()
    expect((await backend.series(slug))?.posts.map((post) => post.slug)).toEqual([second.slug, first.slug])
    await page.goto(`/series/${slug}`)
    await expect(rows.getByRole('heading', { level: 2 })).toHaveText([second.title, first.title])

    // Delete, through the in-place confirmation step.
    await page.goto('/admin/series')
    await page.getByRole('link', { name: msg('Admin.series.editAria', { title }) }).click()
    await page.getByRole('button', { name: msg('Admin.series.delete.heading') }).click()
    const confirm = page.getByRole('group', {
      name: new RegExp(`^${escapeRegExp(msg('Admin.series.delete.confirmQuestion', { title }))}`),
    })
    await expect(confirm).toContainText(msg('Admin.series.delete.postsKept', { count: '2' }))
    await expect(confirm.getByRole('button', { name: msg('Admin.posts.delete.cancel') })).toBeFocused()
    await confirm.getByRole('button', { name: msg('Admin.posts.delete.forever') }).click()
    await expect(page).toHaveURL(/\/admin\/series$/)
    await expect(page.getByText(title)).toHaveCount(0)

    expect(await backend.series(slug)).toBeNull()
    for (const post of [first, second]) expect((await backend.post(post.slug)).series ?? null).toBeNull()
    expect((await page.goto(`/series/${slug}`))?.status()).toBe(404)
    await page.goto(`/posts/${first.slug}`)
    await expect(page.getByText(msgStart('Site.seriesBlock.partOf', 'current'))).toHaveCount(0)
  } finally {
    // Safety net: the temporary series must not stay on the shared stack.
    for (const series of (await backend.adminSeries()).filter((item) => item.title === title)) {
      await backend.deleteSeries(series.id)
    }
  }
})
