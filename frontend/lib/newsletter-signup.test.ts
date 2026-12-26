import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** The module keeps its answer in memory, so every test loads it afresh. */
async function load() {
  vi.resetModules()
  return (await import('./newsletter-signup')).isNewsletterSignupOpen
}

const answer = (open: unknown) => () => Promise.resolve(new Response(JSON.stringify({ data: { open } })))
const status = (code: number) => () => Promise.resolve(new Response('{}', { status: code }))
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

describe('isNewsletterSignupOpen', () => {
  it('says what the backend says', async () => {
    fetchMock.mockImplementation(answer(false))
    expect(await (await load())()).toBe(false)
    expect(fetchMock.mock.calls[0]?.[0]).toMatch(/\/api\/v1\/newsletter$/)

    fetchMock.mockImplementation(answer(true))
    expect(await (await load())()).toBe(true)
  })

  it('asks once for many pages, and again after a minute', async () => {
    const open = await load()
    fetchMock.mockImplementation(answer(false))
    await open()
    await open()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(60_000)
    fetchMock.mockImplementation(answer(true))
    expect(await open()).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['is down', down],
    ['answers 404', status(404)],
    ['answers 200 without the field', answer(undefined)],
  ])('stays open when the backend %s before any answer, and keeps the last answer afterwards', async (_, broken) => {
    const open = await load()
    fetchMock.mockImplementation(broken)
    expect(await open()).toBe(true)

    fetchMock.mockImplementation(answer(false))
    expect(await open()).toBe(false)
    vi.advanceTimersByTime(60_000)
    fetchMock.mockImplementation(broken)
    expect(await open()).toBe(false)
  })
})
