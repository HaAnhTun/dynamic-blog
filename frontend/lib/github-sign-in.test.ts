import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** The module keeps its answer in memory, so every test loads it afresh. */
async function load() {
  vi.resetModules()
  return (await import('./github-sign-in')).isGithubSignInEnabled
}

const answer = (status: number) => () => Promise.resolve(new Response(null, { status }))
const down = () => Promise.reject(new TypeError('fetch failed'))

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('isGithubSignInEnabled', () => {
  it('404 from the authorization path means off, 302 means on', async () => {
    fetchMock.mockImplementation(answer(404))
    expect(await (await load())()).toBe(false)
    expect(fetchMock.mock.calls[0]?.[0]).toMatch(/\/api\/v1\/auth\/oauth2\/authorization\/github$/)
    expect(fetchMock.mock.calls[0]?.[1]?.redirect).toBe('manual')

    fetchMock.mockImplementation(answer(302))
    expect(await (await load())()).toBe(true)
  })

  it('asks once for many pages, and again after a minute', async () => {
    const enabled = await load()
    fetchMock.mockImplementation(answer(404))
    await enabled()
    await enabled()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(60_000)
    fetchMock.mockImplementation(answer(302))
    expect(await enabled()).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['is down', down],
    ['answers 500', answer(500)],
  ])('keeps the links when the backend %s before any answer, and the last answer afterwards', async (_, broken) => {
    const enabled = await load()
    fetchMock.mockImplementation(broken)
    expect(await enabled()).toBe(true)

    fetchMock.mockImplementation(answer(404))
    expect(await enabled()).toBe(false)
    vi.advanceTimersByTime(60_000)
    fetchMock.mockImplementation(broken)
    expect(await enabled()).toBe(false)
  })
})
