import { useTranslations } from 'next-intl'
import { PAGE } from '@/components/admin/ui'

/**
 * Placeholder for every admin page while the server fetches data from the backend (each admin page
 * is dynamic and calls the API on every open). Without this file, pressing a sidebar item stays on
 * the old page until the new one is done; with it the sidebar switches item at once and the content
 * area shows the outline of the page to come.
 *
 * A generic outline (heading, a line of tabs, eight rows as high as the real ones, at the same left edge) because one file serves every
 * screen. The pulse runs only when the user has not turned motion off.
 */
export default function AdminLoading() {
  const t = useTranslations('Admin.shell')
  return (
    <div className={PAGE} aria-busy="true">
      <p role="status" className="sr-only">
        {t('loading')}
      </p>
      <div aria-hidden="true" className="motion-safe:animate-pulse">
        <div className="h-8 w-44 rounded-md bg-neutral-200" />
        <div className="mt-5 flex h-10 items-center gap-6 border-b border-neutral-200">
          <div className="h-4 w-16 rounded bg-neutral-200" />
          <div className="h-4 w-20 rounded bg-neutral-100" />
          <div className="h-4 w-16 rounded bg-neutral-100" />
        </div>
        <div className="mt-3 divide-y divide-neutral-200">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((row) => (
            <div key={row} className="flex h-[55px] items-center gap-3">
              <div className="hidden h-9 w-13.5 shrink-0 rounded-md bg-neutral-100 sm:block" />
              <div className="min-w-0 flex-1">
                <div className="h-3.5 w-1/2 rounded bg-neutral-200" />
                <div className="mt-2 h-3 w-1/3 rounded bg-neutral-100" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
