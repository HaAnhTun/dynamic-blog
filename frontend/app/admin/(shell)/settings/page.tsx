import { getTranslations } from 'next-intl/server'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import AdminOnly from '@/components/admin/AdminOnly'
import ImportForm from '@/components/admin/settings/ImportForm'
import SampleContentPanel from '@/components/admin/settings/sample-content/SampleContentPanel'
import SectionStatus from '@/components/admin/settings/SectionStatus'
import { PageHeader } from '@/components/admin/primitives'
import { H2, META, PAGE, ROW_ACTION, TABLE_HEAD, TABLE_HEAD_CELL, TABLE_ROW, button } from '@/components/admin/ui'
import { LOCALES, type Locale } from '@/i18n/config'
import { SessionExpiredError } from '@/lib/admin-api'
import { adminRole } from '@/lib/admin-role'
import { getSiteContentOverview, type SiteContentOverview } from '@/lib/admin-site-content'
import { ApiError } from '@/lib/api'
import { SITE_CONTENT_KEYS } from '@/lib/site-content-types'
import { importDocument, loadSampleContent } from './actions'

export default async function SettingsPage() {
  const t = await getTranslations('Admin.settings')
  const tSections = await getTranslations('Admin.settings.sections')
  if ((await adminRole()) !== 'ADMIN') return <AdminOnly title={t('title')} />

  let overviews: SiteContentOverview[]
  try {
    overviews = await Promise.all(LOCALES.map((locale) => getSiteContentOverview(locale)))
  } catch (error) {
    // Only an expired session goes to the login page; a 403 sent there is a loop.
    if (error instanceof SessionExpiredError) redirect('/admin/login')
    if (error instanceof ApiError && error.status === 403) return <AdminOnly title={t('title')} />
    throw error
  }
  const saved = new Map<Locale, SiteContentOverview['sections']>(LOCALES.map((locale, i) => [locale, overviews[i]!.sections]))
  const { defaultLocale, locales } = overviews[0]!

  return (
    <div className={PAGE}>
      <PageHeader title={t('title')} description={t('description')} />

      {/* A real table: the state of a section in one language is where its row and its column meet. */}
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{t('listLabel')}</caption>
        <thead className={TABLE_HEAD}>
          <tr>
            <th scope="col" className={TABLE_HEAD_CELL}>
              {t('tableSection')}
            </th>
            {LOCALES.map((locale) => (
              <th key={locale} scope="col" className={`${TABLE_HEAD_CELL} w-21 sm:w-44`}>
                {t(`locales.${locale}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SITE_CONTENT_KEYS.map((key) => (
            <tr key={key} className={TABLE_ROW}>
              <th scope="row" className="py-2 pr-4 align-top font-normal sm:align-middle">
                <span className="block font-semibold text-neutral-900">{tSections(`${key}.title`)}</span>
                <span className={`block ${META}`}>{tSections(`${key}.description`)}</span>
              </th>
              {LOCALES.map((locale) => (
                <td key={locale} className="py-2 pr-2.5 align-top last:pr-0 sm:align-middle">
                  <span className="flex flex-col items-start max-[23rem]:[&>span]:whitespace-normal sm:flex-row sm:items-center sm:gap-x-2">
                    <SectionStatus saved={saved.get(locale)?.[key] !== undefined} />
                    <Link
                      href={`/admin/settings/${key}?locale=${locale}`}
                      className={`${ROW_ACTION} px-2! pointer-coarse:min-w-11 pointer-coarse:justify-start max-sm:-ml-2`}
                      aria-label={t('editAria', { section: tSections(`${key}.title`), language: t(`locales.${locale}`) })}
                    >
                      {t('edit')}
                    </Link>
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className={`mt-3 max-w-2xl ${META}`}>
        {t('deployment', {
          defaultLocale: t(`locales.${defaultLocale}`),
          enabled: locales.map((l) => t(`locales.${l}`)).join(', '),
        })}
      </p>

      <section aria-labelledby="settings-tools" className="mt-10">
        <h2 id="settings-tools" className={`mb-3 ${H2}`}>
          {t('tools')}
        </h2>
        <div className="divide-y divide-neutral-200 border-y border-neutral-200 border-t-neutral-300">
          <Tool id="settings-export" title={t('export.heading')} text={t('export.hint')}>
            <div className="flex flex-wrap gap-2">
              {LOCALES.map((locale) => (
                <a key={locale} href={`/admin/settings/export?locale=${locale}`} download className={button('secondary')}>
                  {t('export.download', { language: t(`locales.${locale}`) })}
                </a>
              ))}
            </div>
          </Tool>
          <Tool id="settings-profile-import" title={t('profileImport.card.heading')} text={t('profileImport.card.intro')}>
            <Link href="/admin/settings/import" className={button('secondary')}>
              {t('profileImport.card.open')}
            </Link>
          </Tool>
          <Tool id="settings-import" title={t('import.heading')} text={t('import.intro')}>
            <ImportForm onImport={importDocument} />
          </Tool>
          <Tool id="settings-sample-content" title={t('sampleContent.heading')} text={t('sampleContent.intro')}>
            <SampleContentPanel onLoad={loadSampleContent} />
          </Tool>
        </div>
      </section>
    </div>
  )
}

/** One thing that works on the whole site content: what it does on the left, its control on the right. */
function Tool({ id, title, text, children }: { id: string; title: string; text: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-x-14 gap-y-3 py-4 lg:grid-cols-[minmax(0,1fr)_28rem]">
      <div>
        <h3 id={id} className="text-sm font-semibold text-neutral-900">
          {title}
        </h3>
        <p className={`mt-0.5 max-w-2xl ${META}`}>{text}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}
