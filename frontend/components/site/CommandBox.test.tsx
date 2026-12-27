import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { msg } from '@/test/render-intl'
import { CommandBox, CopyInstallButton } from './CommandBox'
import { COPY_FEEDBACK_MS } from './CopyCodeButton'

const COMMAND = 'git clone https://example.com/a.git \\\n  ~/skills/a && echo "<b>done</b>"'
const T = 'Site.agentSkills'

/** jsdom has no Clipboard API, which is the state of an insecure origin. */
function installClipboard(writeText: (text: string) => Promise<void>) {
  const spy = vi.fn(writeText)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: spy }, configurable: true })
  return spy
}

const press = () => act(async () => screen.getByRole('button').click())
const selected = () => window.getSelection()?.toString()

afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard')
  window.getSelection()?.removeAllRanges()
  vi.useRealTimers()
})

describe('CommandBox', () => {
  it('shows the whole command as text and copies the stored string, byte for byte', async () => {
    const writeText = installClipboard(async () => {})
    const { container } = render(<CommandBox command={COMMAND} name="Skill A" label="Agent One" />)

    expect(container.querySelector('pre')!.textContent).toBe(COMMAND)
    expect(container.querySelector('b, a')).toBeNull()
    await press()
    expect(writeText).toHaveBeenCalledExactlyOnceWith(COMMAND)
  })

  it('names the button after the skill and the agent, starting with its visible label, and keeps that name', async () => {
    installClipboard(async () => {})
    render(<CommandBox command={COMMAND} name="Skill A" label="Agent One" />)
    const button = screen.getByRole('button', { name: msg(`${T}.copyName`, { name: 'Skill A', label: 'Agent One' }) })

    expect(button).toHaveTextContent(msg(`${T}.copy`))
    for (const locale of ['vi', 'en'] as const) {
      expect(msg(`${T}.copyName`, { name: 'N', label: 'L' }, locale).startsWith(msg(`${T}.copy`, {}, locale))).toBe(true)
      expect(msg(`${T}.copyInstallName`, { name: 'N' }, locale).startsWith(msg(`${T}.copyInstall`, {}, locale))).toBe(true)
    }
    await press()
    expect(button).toHaveAccessibleName(msg(`${T}.copyName`, { name: 'Skill A', label: 'Agent One' }))
  })

  it('says "copied" on the button and to screen readers, then goes back', async () => {
    vi.useFakeTimers()
    installClipboard(async () => {})
    render(<CommandBox command={COMMAND} name="Skill A" label="Agent One" />)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()

    await press()
    expect(screen.getByRole('button')).toHaveTextContent(msg(`${T}.copied`))
    expect(screen.getByRole('status')).toHaveTextContent(msg(`${T}.copiedStatus`))

    act(() => vi.advanceTimersByTime(COPY_FEEDBACK_MS))
    expect(screen.getByRole('button')).toHaveTextContent(msg(`${T}.copy`))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it.each([
    ['there is no clipboard', () => {}],
    ['the browser refuses', () => void installClipboard(async () => Promise.reject(new Error('denied')))],
  ])('selects the command and says so when %s; the sentence stays', async (_case, arrange) => {
    vi.useFakeTimers()
    arrange()
    render(<CommandBox command={COMMAND} name="Skill A" label="Agent One" />)

    await press()
    expect(selected()).toBe(COMMAND)
    expect(screen.getAllByText(msg(`${T}.copyFailed`))).toHaveLength(2)
    act(() => vi.advanceTimersByTime(COPY_FEEDBACK_MS * 5))
    expect(screen.getByRole('status')).toHaveTextContent(msg(`${T}.copyFailed`))

    window.getSelection()?.removeAllRanges()
    await press()
    expect(selected(), 'a second refusal selects it again').toBe(COMMAND)
  })

  it('a limited box is a named region that the keyboard can scroll; a full one is plain text', () => {
    const { unmount } = render(<CommandBox command={COMMAND} name="Skill A" label="Agent One" limited />)
    const region = screen.getByRole('region', { name: msg(`${T}.commandLabel`, { name: 'Skill A', label: 'Agent One' }) })
    expect(region).toHaveAttribute('tabindex', '0')
    unmount()

    render(<CommandBox command={COMMAND} name="Skill A" label="Agent One" />)
    expect(screen.queryByRole('region')).toBeNull()
  })
})

describe('CopyInstallButton', () => {
  it('copies the command without showing it', async () => {
    const writeText = installClipboard(async () => {})
    const { container } = render(<CopyInstallButton command={COMMAND} name="Skill A" />)
    await press()
    expect(writeText).toHaveBeenCalledExactlyOnceWith(COMMAND)
    expect(container.querySelector('pre')).toBeNull()
  })

  it('shows the command and selects it when copying fails', async () => {
    const { container } = render(<CopyInstallButton command={COMMAND} name="Skill A" />)
    await press()
    expect(container.querySelector('pre')!.textContent).toBe(COMMAND)
    expect(selected()).toBe(COMMAND)
  })
})
