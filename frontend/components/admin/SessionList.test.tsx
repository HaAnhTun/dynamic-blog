import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatDateTime } from '@/lib/date'
import type { Session } from '@/lib/types'
import { currentTestLocale } from '@/test/intl'
import { msg, renderWithIntl } from '@/test/render-intl'
import { SessionList } from './SessionList'

const onEnd = vi.fn()

afterEach(() => vi.clearAllMocks())

const session = (over: Partial<Session> = {}): Session => ({
  id: '11111111-1111-3111-8111-111111111111',
  current: false,
  startedAt: '2026-10-02T19:00:00Z',
  lastUsedAt: '2026-10-05T08:30:00Z',
  expiresAt: '2026-11-02T19:00:00Z',
  secondStepVerified: false,
  ...over,
})

const OTHER = session({ id: '22222222-2222-3222-8222-222222222222', startedAt: '2026-10-03T07:15:00Z' })

const when = (iso: string) => formatDateTime(iso, currentTestLocale())!
const started = (iso: string) => msg('Admin.sessions.started', { date: when(iso) })
const endName = (iso: string) => `${msg('Admin.sessions.end')} ${started(iso)}`

async function click(element: HTMLElement) {
  await act(async () => {
    fireEvent.click(element)
  })
}

describe('SessionList', () => {
  it('shows when each session started and was last used, and offers to end every one but this browser', () => {
    renderWithIntl(<SessionList sessions={[session({ current: true, secondStepVerified: true }), OTHER]} onEnd={onEnd} />)

    expect(screen.getByText(started('2026-10-02T19:00:00Z'))).toBeInTheDocument()
    expect(screen.getAllByText(msg('Admin.sessions.lastUsed', { date: when('2026-10-05T08:30:00Z') }))).toHaveLength(2)
    expect(screen.getByText(msg('Admin.sessions.current'))).toBeInTheDocument()
    expect(screen.getByText(msg('Admin.sessions.secondStep'))).toBeInTheDocument()
    expect(screen.getAllByRole('button')).toHaveLength(1)
    expect(screen.getByRole('button', { name: endName(OTHER.startedAt) })).toBeInTheDocument()
  })

  it('removes a row once the backend ended the session, says so, and keeps the focus in the list', async () => {
    onEnd.mockResolvedValue({ done: true })
    const third = session({ id: '33333333-3333-3333-8333-333333333333', startedAt: '2026-10-04T07:15:00Z' })
    renderWithIntl(<SessionList sessions={[OTHER, third]} onEnd={onEnd} />)

    await click(screen.getByRole('button', { name: endName(OTHER.startedAt) }))

    expect(onEnd).toHaveBeenCalledExactlyOnceWith(OTHER.id)
    expect(screen.queryByText(started(OTHER.startedAt))).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent(msg('Admin.sessions.ended'))
    expect(screen.getByRole('button', { name: endName(third.startedAt) })).toHaveFocus()

    await click(screen.getByRole('button', { name: endName(third.startedAt) }))

    expect(screen.getByText(msg('Admin.sessions.none'))).toHaveFocus()
  })

  it('keeps the row and shows the sentence when the backend refuses', async () => {
    onEnd.mockResolvedValue({ error: msg('Errors.admin.codes.SESSION_NOT_FOUND') })
    renderWithIntl(<SessionList sessions={[OTHER]} onEnd={onEnd} />)

    await click(screen.getByRole('button', { name: endName(OTHER.startedAt) }))

    expect(screen.getByRole('alert')).toHaveTextContent(msg('Errors.admin.codes.SESSION_NOT_FOUND'))
    expect(screen.getByRole('button', { name: endName(OTHER.startedAt) })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('')
  })
})
