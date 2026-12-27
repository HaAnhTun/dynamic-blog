'use client'

import { useTranslations } from 'next-intl'
import { useRef, useState } from 'react'
import SeriesForm, { type SeriesFormProps } from '@/components/admin/SeriesForm'
import { META, button } from '@/components/admin/ui'
import { PlusIcon } from '@/components/icons'

/**
 * The form for a new series, above the list and closed until wanted. A native `<details>`: it opens before hydration too. Opened by the
 * person it gives the focus to the name; opened from the start (`defaultOpen`, when there is no series yet) it takes nothing.
 */
export default function CreateSeries({ defaultOpen, onSubmit }: { defaultOpen: boolean; onSubmit: SeriesFormProps['onSubmit'] }) {
  const t = useTranslations('Admin.series')
  // Given once and then left to the browser, as in CollapsibleItem.
  const [open] = useState(defaultOpen)
  const pressed = useRef(false)
  const form = useRef<HTMLDivElement>(null)

  return (
    <section aria-labelledby="tao-series" className="mb-6">
      <details
        open={open}
        // Opened by the person before React took over, it stays open.
        suppressHydrationWarning
        onToggle={(event) => {
          // The browser also reports the open state of a page that just loaded.
          if (pressed.current && event.currentTarget.open) form.current?.querySelector('input')?.focus()
          pressed.current = false
        }}
      >
        <summary
          onClick={() => {
            pressed.current = true
          }}
          className={button('secondary', 'md', 'w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden')}
        >
          <PlusIcon />
          <h2 id="tao-series">{t('createHeading')}</h2>
        </summary>
        <div ref={form} className="mt-3 rounded-lg border border-neutral-300 p-4 pt-3.5">
          <SeriesForm series={null} onSubmit={onSubmit} />
          <p className={`mt-3 ${META}`}>{t('createHint')}</p>
        </div>
      </details>
    </section>
  )
}
