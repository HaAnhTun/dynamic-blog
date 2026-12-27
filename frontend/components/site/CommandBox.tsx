'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { COPY_FEEDBACK_MS } from './CopyCodeButton'
import { FOCUS_INSET, TRANSITION } from './SectionHeading'
import { OUTLINED_BUTTON } from './skill-styles'

type CopyState = 'idle' | 'copied' | 'failed'

/**
 * Copies the stored command, not the text on screen. `navigator.clipboard` is absent on an insecure origin and `writeText` may be
 * refused; then the command is selected, so that a reader can copy it with one key, and a sentence says so and stays.
 */
function useCopyCommand(command: string, text: RefObject<HTMLElement | null>) {
  const [state, setState] = useState<CopyState>('idle')
  // A number and not the state: a second refusal has to select the command again.
  const [failures, setFailures] = useState(0)

  useEffect(() => {
    if (state !== 'copied') return
    const timer = setTimeout(() => setState('idle'), COPY_FEEDBACK_MS)
    return () => clearTimeout(timer)
  }, [state])

  useEffect(() => {
    if (failures > 0 && text.current) window.getSelection()?.selectAllChildren(text.current)
  }, [failures, text])

  async function copy(): Promise<void> {
    // The status region is only read again when its text changes.
    setState('idle')
    try {
      await navigator.clipboard.writeText(command)
      setState('copied')
    } catch {
      setState('failed')
      setFailures((count) => count + 1)
    }
  }

  return { state, copy }
}

/** What happened: a sentence for screen readers in a region that is always there, and the visible one when copying failed. */
function CopyResult({ state }: { state: CopyState }) {
  const t = useTranslations('Site.agentSkills')
  return (
    <>
      {state === 'failed' ? (
        <p aria-hidden="true" className="mt-2 text-sm text-red-700 dark:text-red-300">
          {t('copyFailed')}
        </p>
      ) : null}
      <span role="status" className="sr-only">
        {state === 'idle' ? '' : t(state === 'copied' ? 'copiedStatus' : 'copyFailed')}
      </span>
    </>
  )
}

const COMMAND =
  'font-mono text-sm leading-[1.55] whitespace-pre-wrap text-neutral-900 [overflow-wrap:anywhere] dark:text-neutral-100'
const FRAME = 'rounded-md border border-neutral-500 bg-white dark:bg-neutral-950'

export type CommandProps = {
  command: string
  /** The skill, for the accessible name of the button. */
  name: string
  /** The agent or tool this command is for (`install[].label`). */
  label: string
}

/**
 * An install command as text with a copy button: never run, never linked, never rendered as HTML. The whole command is visible, wrapped
 * instead of scrolled sideways; `limited` caps the height (a command may have 1000 characters) and scrolls inside, by keyboard as well.
 */
export function CommandBox({ command, name, label, limited = false }: CommandProps & { limited?: boolean }) {
  const t = useTranslations('Site.agentSkills')
  const text = useRef<HTMLPreElement>(null)
  const { state, copy } = useCopyCommand(command, text)
  const scroller = limited
    ? { role: 'region', tabIndex: 0, 'aria-label': t('commandLabel', { name, label }) }
    : { role: undefined, tabIndex: undefined }
  return (
    <div className="min-w-0">
      <div className={`flex overflow-hidden max-sm:flex-col ${FRAME}`}>
        <pre
          ref={text}
          {...scroller}
          className={`min-w-0 flex-1 px-4 py-3 ${COMMAND} ${limited ? `max-h-34 overflow-y-auto ${FOCUS_INSET}` : ''}`}
        >
          {command}
        </pre>
        <button
          type="button"
          // Fixed: a button whose name changes to "copied" is another button to assistive technology.
          aria-label={t('copyName', { name, label })}
          onClick={() => void copy()}
          className={`min-h-11 min-w-[7.4rem] shrink-0 bg-neutral-900 px-4 text-[0.9375rem] font-semibold text-white hover:bg-neutral-700 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300 dark:focus-visible:outline-neutral-900 print:hidden ${TRANSITION}`}
        >
          {t(state === 'copied' ? 'copied' : 'copy')}
        </button>
      </div>
      <CopyResult state={state} />
    </div>
  )
}

/** The copy button of a skill in the list, where the command is not on screen: it appears, selected, only when copying failed. */
export function CopyInstallButton({ command, name }: Omit<CommandProps, 'label'>) {
  const t = useTranslations('Site.agentSkills')
  const text = useRef<HTMLPreElement>(null)
  const { state, copy } = useCopyCommand(command, text)
  return (
    <div className="min-w-0 print:hidden">
      <button type="button" aria-label={t('copyInstallName', { name })} onClick={() => void copy()} className={OUTLINED_BUTTON}>
        {t(state === 'copied' ? 'copied' : 'copyInstall')}
      </button>
      <CopyResult state={state} />
      {state === 'failed' ? (
        <pre ref={text} className={`mt-2 px-4 py-3 ${FRAME} ${COMMAND}`}>
          {command}
        </pre>
      ) : null}
    </div>
  )
}
