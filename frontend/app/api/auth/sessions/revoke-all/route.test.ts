// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from './route'

/*
 * The route is called directly and the fetch to the backend is fake. Each test uses its own refresh token: the memo in
 * lib/session-refresh.ts survives across tests.
 */

const ORIGIN = 'http://localhost:3000'
const REVOKE_ALL = /\/api\/v1\/auth\/sessions\/revoke-all$/

function jwt(secondsFromNow: number, tag: string): string {
  const b64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const exp = Math.floor(Date.now() / 1000) + secondsFromNow
  return `${b64url({ alg: 'HS256' })}.${b64url({ sub: 'u1', role: 'USER', exp, tag })}.sig`
}

const FRESH = jwt(600, 'fresh')
const STALE = jwt(-60, 'stale')
const ROTATED = jwt(900, 'rotated')

let counter = 0
function refreshToken(): string {
  counter += 1
  return `r-everywhere-${counter}-${Math.random().toString(36).slice(2)}`
}

/** A same-origin POST as callBff sends it. */
function call({ cookies, headers = {} }: { cookies?: Record<string, string>; headers?: Record<string, string> } = {}) {
  const request = new NextRequest(`${ORIGIN}/api/auth/sessions/revoke-all`, {
    method: 'POST',
    headers: {
      host: 'localhost:3000',
      origin: ORIGIN,
      'sec-fetch-site': 'same-origin',
      'content-type': 'application/json',
      ...headers,
    },
  })
  for (const [name, value] of Object.entries(cookies ?? { access_token: FRESH, refresh_token: refreshToken() })) {
    request.cookies.set(name, value)
  }
  return POST(request)
}

type Route = (url: string, init: RequestInit) => Response | Promise<Response>

function backend(route: Route) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => route(String(input), init ?? {}))
}

function authOf(init: RequestInit | undefined): string | null {
  return new Headers(init?.headers).get('authorization')
}

/** Name to value of the cookies the response sets; a cleared cookie is an empty value with Max-Age=0. */
function setCookies(res: Response): Record<string, string> {
  return Object.fromEntries(
    res.headers.getSetCookie().map((cookie) => {
      const [name, value] = cookie.split(';')[0]!.split('=')
      return [name!, value === '' && cookie.includes('Max-Age=0') ? 'cleared' : value!]
    }),
  )
}

const CLEARED = { access_token: 'cleared', refresh_token: 'cleared', mfa_challenge: 'cleared' }

afterEach(() => vi.restoreAllMocks())

describe('POST /api/auth/sessions/revoke-all', () => {
  it('ends every session with the caller token, then clears the cookies of this browser', async () => {
    const fetchSpy = backend(() => new Response(null, { status: 204 }))

    const res = await call()

    expect(res.status).toBe(204)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    expect(fetchSpy).toHaveBeenCalledOnce()
    const [url, init] = fetchSpy.mock.calls[0]!
    expect(String(url)).toMatch(REVOKE_ALL)
    expect(init).toMatchObject({ method: 'POST' })
    expect(authOf(init)).toBe(`Bearer ${FRESH}`)
    expect(setCookies(res)).toEqual(CLEARED)
  })

  it('an expired access token is refreshed first; the new pair is not left in the browser', async () => {
    const fetchSpy = backend((url) =>
      url.endsWith('/api/v1/auth/refresh')
        ? Response.json({ data: { accessToken: ROTATED, refreshToken: 'r-new' } })
        : new Response(null, { status: 204 }),
    )

    const res = await call({ cookies: { access_token: STALE, refresh_token: refreshToken() } })

    expect(res.status).toBe(204)
    expect(authOf(fetchSpy.mock.calls[1]![1])).toBe(`Bearer ${ROTATED}`)
    expect(setCookies(res)).toEqual(CLEARED)
  })

  it('a session the backend rejects is 401, not success: nothing was ended elsewhere', async () => {
    backend(() => Response.json({ error: { code: 'REFRESH_TOKEN_EXPIRED' } }, { status: 401 }))

    const res = await call({ cookies: { refresh_token: refreshToken() } })

    expect(res.status).toBe(401)
    // The dead pair goes; the answer is still not "done".
    expect(setCookies(res)).toMatchObject({ access_token: 'cleared', refresh_token: 'cleared' })
  })

  it.each([
    ['fails', () => Response.json({ error: { code: 'INTERNAL_ERROR' } }, { status: 500 }), 500],
    ['does not answer', () => Promise.reject(new TypeError('fetch failed')), 502],
  ])('keeps the session when the backend %s, so the person can try again', async (_label, answer, status) => {
    backend(answer)

    const res = await call()

    expect(res.status).toBe(status)
    expect(res.headers.getSetCookie()).toHaveLength(0)
  })

  it.each([
    ['from another site', { 'sec-fetch-site': 'cross-site' }, 403],
    ['not JSON (a forged form)', { 'content-type': 'application/x-www-form-urlencoded' }, 415],
  ])('refuses a request %s without calling the backend', async (_label, headers, status) => {
    const fetchSpy = backend(() => new Response(null, { status: 204 }))

    const res = await call({ headers })

    expect(res.status).toBe(status)
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(res.headers.getSetCookie()).toHaveLength(0)
  })
})
