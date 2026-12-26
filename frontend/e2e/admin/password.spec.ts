import {
  adminAccessToken,
  ensureRecoveryCodes,
  passwordStepStatus,
  restoreAdminPassword,
  restoreAdminSession,
  sessionCookies,
  signInViaApi,
} from '../support/admin-session'
import { signInAsAdminThroughForm } from '../support/admin'
import { ADMIN_PASSWORD } from '../support/env'
import { expect, test } from '../support/fixtures'
import { newVisitorContext } from '../support/github'
import { msg } from '../support/i18n'
import { freshAdminCode, takeRecoveryCode } from '../support/mfa-state'

/**
 * A password change ends every other session of the account and keeps the one that made it, through the real Security page. The
 * account is the seeded administrator, the only one with a password, whose sessions the whole suite shares: the password, the
 * sessions and the recovery codes are put back in `finally`.
 */

const t = (key: string) => msg(`Admin.security.${key}`)

test('a password change signs out the other sessions and keeps this one', async ({ page, browser, backend }, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop',
    'Nothing here depends on the width; an account may change its password 5 times in 10 minutes',
  )
  test.setTimeout(150_000)
  const temporary = `${ADMIN_PASSWORD}-changed`
  const other = await newVisitorContext(browser, testInfo)
  try {
    // Another device: a session of its own, signed in before the change.
    const elsewhere = await signInViaApi()
    // This spec signs in several times with recovery codes, and earlier specs have spent some.
    await ensureRecoveryCodes(elsewhere.accessToken)
    await other.addCookies(sessionCookies(elsewhere))
    const otherPage = await other.newPage()
    await otherPage.goto('/admin')
    await expect(otherPage).toHaveURL(/\/admin$/)

    // The change asks for a sign-in of the last ten minutes: through the form.
    await signInAsAdminThroughForm(page, { proof: 'recovery', next: '/admin/security' })
    await page.getByLabel(t('password.current'), { exact: true }).fill(ADMIN_PASSWORD)
    await page.getByLabel(t('password.new'), { exact: true }).fill(temporary)
    await page.getByLabel(t('password.repeat'), { exact: true }).fill(temporary)
    await page.getByLabel(t('currentCode'), { exact: true }).fill(takeRecoveryCode() ?? (await freshAdminCode()))
    await page.getByRole('button', { name: t('password.submit'), exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: t('password.done') })).toBeVisible()

    // The other device is signed out: its page asks for a sign-in again and its refresh token is refused.
    await otherPage.reload()
    await expect(otherPage).toHaveURL(/\/admin\/login/)
    expect((await backend.refresh(elsewhere.refreshToken)).status(), "the other session's refresh token").toBe(401)

    // This browser holds the new session, also after the other one has tried its old token.
    await page.reload()
    await expect(page).toHaveURL(/\/admin\/security$/)
    await expect(page.getByRole('heading', { level: 1, name: t('title') })).toBeVisible()

    expect(await passwordStepStatus(ADMIN_PASSWORD), 'the old password').toBe(401)
    expect(await passwordStepStatus(temporary), 'the new password').toBe(202)
  } finally {
    await other.close()
    await restoreAdminPassword(temporary)
    await restoreAdminSession()
    // The specs after this one count on the codes a full run starts with.
    await ensureRecoveryCodes(await adminAccessToken())
  }
})
