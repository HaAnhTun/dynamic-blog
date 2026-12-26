/**
 * Prepares a fresh E2E stack for the Playwright suite (docs/DEVELOPMENT.md, "E2E"; the CI `e2e` job runs the same command):
 *
 *   node scripts/e2e-bootstrap.mjs                    enroll the administrator's authenticator
 *   node scripts/e2e-bootstrap.mjs --sample-content   ... and load the packaged sample content
 *   node scripts/e2e-bootstrap.mjs --sample-content --dataset
 *                                                     ... and the neutral E2E dataset (e2e/fixtures/vi/dataset.mjs), which the
 *                                                     specs of the public pages need
 *   node scripts/e2e-bootstrap.mjs --code             print a fresh code of the recorded authenticator and do nothing else
 *
 * A new stack has the seeded password `admin12345`; this script replaces it with the suite's own (`E2E_ADMIN_PASSWORD`, see
 * e2e/support/env.ts), which the password policy accepts, so that the password change spec can put it back.
 *
 * The administrator cannot sign in with a password alone: two-step verification is mandatory. On a new stack the first sign-in is an
 * enrollment, so this script signs in through the API (a 202 with a challenge), enrolls an authenticator through
 * `mfa/enroll/begin` and `mfa/enroll/confirm`, and writes what the suite needs to `e2e/.auth/admin-mfa.json`: the key, the ten recovery
 * codes and the last 30 second period it used. Those are throw-away values of a throw-away stack; the directory is ignored by git and
 * left out of the Docker build context.
 *
 * On a stack that is already enrolled it reuses the file and signs in with a code (and makes new recovery codes when fewer than eight
 * are left, which is what a full run of the suite can spend). If the stack is enrolled but the file is gone there is no way in from here: reset the stack, or run the SQL reset in
 * docs/SECURITY.md, then run this again.
 *
 * It enrolls without an enrollment code, which only a stack that opts in to development defaults allows (APP_ALLOW_DEV_DEFAULTS=true and
 * a loopback SITE_URL, as the E2E stack is started). `E2E_MFA_ENROLLMENT_CODE` supplies one for a stack that asks.
 *
 * Environment: `E2E_API_URL` (default http://localhost:8081), `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`. Prints no key, code or token.
 */
import {
  PASSWORD,
  SEED_PASSWORD,
  STATE_FILE,
  call,
  completeSecondStep,
  freshCode,
  login,
  readState,
  stepAt,
  totpAt,
  writeState,
} from './e2e-stack.mjs'
import { loadDataset } from './e2e-dataset.mjs'

/** The recovery codes a full run of the suite can spend (e2e/support/mfa-state.ts, RECOVERY_CODES_WANTED): fewer than this are renewed. */
const KEEP_RECOVERY_CODES = 8

function fail(message) {
  console.error(message)
  process.exit(1)
}

async function enroll({ challenge, enrollmentCodeRequired }, previous) {
  const begun = await call('POST', '/api/v1/auth/mfa/enroll/begin', null, {
    challenge,
    ...(process.env.E2E_MFA_ENROLLMENT_CODE ? { enrollmentCode: process.env.E2E_MFA_ENROLLMENT_CODE } : {}),
  })
  if (begun.status !== 200 || typeof begun.data?.secretBase32 !== 'string') {
    fail(
      `Enrollment was refused (HTTP ${begun.status} ${begun.code ?? ''}).` +
        (enrollmentCodeRequired || begun.code === 'ENROLLMENT_CODE_INVALID'
          ? ' This stack asks for the enrollment code: it is not started with APP_ALLOW_DEV_DEFAULTS=true and a loopback SITE_URL (docs/DEVELOPMENT.md), or pass E2E_MFA_ENROLLMENT_CODE.'
          : ''),
    )
  }
  const secret = begun.data.secretBase32
  const step = stepAt(Date.now())
  const confirmed = await call('POST', '/api/v1/auth/mfa/enroll/confirm', null, { challenge, code: totpAt(secret, step) })
  if (confirmed.status !== 200 || !Array.isArray(confirmed.data?.recoveryCodes)) {
    fail(`Enrollment could not be confirmed (HTTP ${confirmed.status} ${confirmed.code ?? ''}).`)
  }
  writeState({ secret, recoveryCodes: confirmed.data.recoveryCodes, lastStep: step })
  console.log(
    `Enrolled the administrator's authenticator${previous ? ' (replacing an old record of another stack)' : ''}; recorded in e2e/.auth/admin-mfa.json.`,
  )
  return confirmed.data.accessToken
}

/**
 * Replaces the seeded password with the suite's. The change wants a sign-in of the last minutes (the caller has just made one) and a
 * code: a recovery code, which waits for no 30 second period. Returns the access token of the new session.
 */
async function setSuitePassword(token) {
  const state = readState()
  const [code, ...left] = state.recoveryCodes
  const changed = await call('POST', '/api/v1/me/password', token, {
    currentPassword: SEED_PASSWORD,
    newPassword: PASSWORD,
    code: code ?? (await freshCode(state)),
  })
  if (changed.status !== 200 || typeof changed.data?.accessToken !== 'string') {
    fail(
      `The suite's password could not be set (HTTP ${changed.status} ${changed.code ?? ''}). ` +
        'E2E_ADMIN_PASSWORD must satisfy the password policy (12 characters or more, not the seeded one).',
    )
  }
  if (code !== undefined) writeState({ ...readState(), recoveryCodes: left })
  console.log("Set the suite's administrator password.")
  return changed.data.accessToken
}

/** New recovery codes when few are left. */
async function renewRecoveryCodes(token) {
  const state = readState()
  if (state.recoveryCodes.length >= KEEP_RECOVERY_CODES) {
    console.log(`${state.recoveryCodes.length} recovery codes on record.`)
    return
  }
  // A recovery code is a valid proof for this call and costs no wait for the next period.
  const [proof] = state.recoveryCodes
  const code = proof ?? (await freshCode(readState()))
  const renewed = await call('POST', '/api/v1/me/mfa/recovery-codes/regenerate', token, { code, currentPassword: PASSWORD })
  if (renewed.status !== 200 || !Array.isArray(renewed.data?.recoveryCodes)) {
    fail(`New recovery codes could not be made (HTTP ${renewed.status} ${renewed.code ?? ''}).`)
  }
  writeState({ ...readState(), recoveryCodes: renewed.data.recoveryCodes })
  console.log(`Made new recovery codes (${state.recoveryCodes.length} were left).`)
}

async function main() {
  const args = process.argv.slice(2)

  if (args.includes('--code')) {
    const state = readState()
    if (state === null) fail('No authenticator on record (e2e/.auth/admin-mfa.json); run the bootstrap first.')
    console.log(await freshCode(state))
    return
  }

  const state = readState()
  let sign = await login()
  const seeded = sign === null && PASSWORD !== SEED_PASSWORD
  if (seeded) sign = await login(SEED_PASSWORD)
  if (sign === null)
    fail("The administrator's password was refused: reset the stack, or set E2E_ADMIN_PASSWORD to the one it has.")
  let token
  if (sign.purpose === 'ENROLL') {
    token = await enroll(sign, state !== null)
  } else if (state === null) {
    fail(
      'The administrator is already enrolled on this stack, but the authenticator is not on record here (' +
        `${STATE_FILE.replace(/\\/g, '/').split('/frontend/').pop()} is missing): reset the stack or run the SQL reset in docs/SECURITY.md.`,
    )
  } else {
    token = await completeSecondStep(sign.challenge)
    console.log('The administrator is already enrolled.')
  }
  if (seeded) token = await setSuitePassword(token)
  await renewRecoveryCodes(token)

  if (args.includes('--sample-content')) {
    const loaded = await call('POST', '/api/v1/admin/sample-content', token)
    if (loaded.status < 200 || loaded.status >= 300)
      fail(`Loading the sample content failed (HTTP ${loaded.status} ${loaded.code ?? ''}).`)
    console.log('Sample content loaded.')
  }
  if (args.includes('--dataset')) await loadDataset(token)
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)))
