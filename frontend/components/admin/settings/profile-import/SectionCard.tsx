'use client'

import { useFormatter, useTranslations } from 'next-intl'
import { useId } from 'react'
import type { ImportProblem, PreviewChange, PreviewSection, SectionStatus } from '@/lib/admin-site-import'
import { ToneBadge } from '../../primitives'
import { CHECKBOX, FOCUS_RING, META } from '../../ui'
import { problemText } from './problem'

/** Filled: this section has something to write. */
const LOOK: Record<SectionStatus, { tone: string; hollow: boolean }> = {
  new: { tone: 'text-emerald-700', hollow: false },
  will_change: { tone: 'text-amber-700', hollow: false },
  unchanged: { tone: 'text-neutral-500', hollow: true },
  error: { tone: 'text-red-700', hollow: true },
  missing: { tone: 'text-neutral-500', hollow: true },
}

/** The field, and beside it what happens to it; on a phone below it. */
const CHANGE = 'grid gap-x-4 gap-y-0.5 leading-5 break-words sm:grid-cols-[10rem_minmax(0,1fr)]'

function Change({ change }: { change: PreviewChange }) {
  const t = useTranslations('Admin.settings.profileImport.preview')
  if (change.kind === 'list') {
    return (
      <li className={CHANGE}>
        <code className="font-mono text-[13px]">{change.field}</code>{' '}
        <span className="text-[13px]">
          {t('listCounts', { added: change.added ?? 0, removed: change.removed ?? 0, kept: change.kept ?? 0 })}
        </span>
      </li>
    )
  }
  return (
    <li className={CHANGE}>
      <code className="font-mono text-[13px]">{change.field}</code>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-[13px]">
        <dt className="text-neutral-600">{t('before')}</dt>
        <dd className="break-words text-neutral-700">{change.before ?? t('none')}</dd>
        <dt className="text-neutral-600">{t('after')}</dt>
        <dd className="break-words font-medium text-neutral-900">{change.after ?? t('none')}</dd>
      </dl>
    </li>
  )
}

/**
 * One section of the preview: status, what changes, what is missing and what is wrong, and the choice to write it. The changes are open
 * at first: they are what is confirmed. A long list can be folded away once read.
 */
export default function SectionCard({
  section,
  checked,
  onToggle,
  disabled,
}: {
  section: PreviewSection
  checked: boolean
  onToggle: (id: string) => void
  disabled: boolean
}) {
  const t = useTranslations('Admin.settings.profileImport.preview')
  const format = useFormatter()
  const id = useId()
  const problems: ImportProblem[] = section.errors

  return (
    <li className="grid gap-x-14 gap-y-3 py-3 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <div className="flex items-start justify-between gap-x-4">
        <div className="flex min-w-0 items-start gap-3">
          {section.present && (
            <input
              type="checkbox"
              id={`${id}-check`}
              className={`${CHECKBOX} mt-[3px]`}
              checked={checked}
              disabled={disabled || !section.selectable || section.status === 'unchanged'}
              aria-describedby={`${id}-status`}
              onChange={() => onToggle(section.id)}
            />
          )}
          <div className="min-w-0">
            <label
              id={`${id}-heading`}
              htmlFor={section.present ? `${id}-check` : undefined}
              className="break-words text-sm font-semibold text-neutral-900"
            >
              {section.heading}
            </label>
            {section.line !== null && <p className={META}>{t('line', { line: section.line })}</p>}
          </div>
        </div>
        <span id={`${id}-status`} className="shrink-0">
          <ToneBadge label={t(`status.${section.status}`)} {...LOOK[section.status]} />
        </span>
      </div>

      <div className="min-w-0 space-y-3">
        {problems.length > 0 && (
          <ul className="list-disc space-y-1 pl-5 text-sm text-red-800">
            {problems.map((problem, index) => (
              <li key={index} className="break-words">
                {problemText(problem, section.heading, t)}
              </li>
            ))}
          </ul>
        )}

        {section.changes.length > 0 && (
          <details open>
            <summary
              className={`w-fit cursor-pointer rounded-sm text-[13px] leading-5 font-medium text-neutral-700 hover:text-neutral-900 pointer-coarse:py-3 ${FOCUS_RING}`}
            >
              {t('changes')}
            </summary>
            <ul className="mt-1.5 space-y-2 text-sm text-neutral-800">
              {section.changes.map((change) => (
                <Change key={`${change.kind}:${change.field}`} change={change} />
              ))}
            </ul>
          </details>
        )}

        {section.present && section.missingOptional.length > 0 && (
          <p className={`break-words ${META}`}>{t('missingOptional', { fields: format.list(section.missingOptional) })}</p>
        )}
      </div>
    </li>
  )
}
