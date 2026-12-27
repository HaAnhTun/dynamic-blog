import { useTranslations } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import AdminOnly from '@/components/admin/AdminOnly'
import SectionStatus from '@/components/admin/settings/SectionStatus'
import SectionWorkbench from '@/components/admin/settings/SectionWorkbench'
import { PageHeader } from '@/components/admin/primitives'
import { defaultPayload } from '@/content/defaults'
import { Tabs } from '@/components/admin/Tabs'
import { FOCUS_RING, META, PAGE, STATUS_TEXT } from '@/components/admin/ui'
import { DEFAULT_LOCALE, LOCALES, isLocale } from '@/i18n/config'
import { SessionExpiredError } from '@/lib/admin-api'
import { adminRole } from '@/lib/admin-role'
import { getSectionRow, listRevisions } from '@/lib/admin-site-content'
import { ApiError } from '@/lib/api'
import { SITE_CONTENT_KEYS, type SiteContentKey } from '@/lib/site-content-types'
import { restoreRevision, saveSection, uploadAvatar } from '../actions'

const isKey = (value: string): value is SiteContentKey => (SITE_CONTENT_KEYS as readonly string[]).includes(value)

export default async function SettingsSectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>
  searchParams: Promise<{ locale?: string | string[] }>
}) {
  const t = await getTranslations('Admin.settings')
  const tSections = await getTranslations('Admin.settings.sections')
  if ((await adminRole()) !== 'ADMIN') return <AdminOnly title={t('title')} />
  const { key } = await params
  if (!isKey(key)) notFound()
  const requested = (await searchParams).locale
  const locale = isLocale(requested) ? requested : DEFAULT_LOCALE
  const other = LOCALES.find((candidate) => candidate !== locale) ?? locale

  let row, otherRow, revisions
  try {
    ;[row, otherRow] = await Promise.all([getSectionRow(key, locale), getSectionRow(key, other)])
    revisions = row === null ? [] : await listRevisions(key, locale)
  } catch (error) {
    if (error instanceof SessionExpiredError) redirect('/admin/login')
    if (error instanceof ApiError && error.status === 403) return <AdminOnly title={t('title')} />
    throw error
  }

  async function onSave(payload: unknown) {
    'use server'
    return saveSection(key, locale, payload)
  }
  async function onRestore(id: number) {
    'use server'
    return restoreRevision(key, locale, id)
  }

  return (
    <div className={PAGE}>
      <PageHeader
        back={{ href: '/admin/settings', label: t('allSettings') }}
        title={tSections(`${key}.title`)}
        description={tSections(`${key}.description`)}
      />

      <Tabs
        label={t('languageSwitch')}
        className="mb-5"
        tabs={LOCALES.map((candidate) => ({
          key: candidate,
          href: `/admin/settings/${key}?locale=${candidate}`,
          label: t(`locales.${candidate}`),
          state: <SectionStatus saved={candidate === locale ? row !== null : otherRow !== null} />,
          current: candidate === locale,
        }))}
      />

      <SectionWorkbench
        key={`${key}-${locale}`}
        sectionKey={key}
        payload={row?.payload ?? defaultPayload(locale, key)}
        revisions={revisions}
        onSave={onSave}
        onRestore={onRestore}
        onUploadAvatar={uploadAvatar}
        rail={<OtherSections current={key} locale={locale} />}
      >
        {row === null && <p className={STATUS_TEXT}>{t('notSaved')}</p>}
        <details className="text-[13px] leading-5">
          <summary
            className={`w-fit cursor-pointer rounded-sm py-1 font-medium text-neutral-700 hover:text-neutral-900 pointer-coarse:py-3 ${FOCUS_RING}`}
          >
            {t('otherLanguage', { language: t(`locales.${other}`) })}
          </summary>
          {otherRow === null ? (
            <p className={`mt-2 ${META}`}>{t('otherMissing')}</p>
          ) : (
            <pre className="mt-2 max-h-96 overflow-auto rounded-md bg-neutral-50 p-3 font-mono text-xs leading-5 whitespace-pre-wrap text-neutral-800">
              {JSON.stringify(otherRow.payload, null, 2)}
            </pre>
          )}
        </details>
      </SectionWorkbench>
    </div>
  )
}

/** The other sections of the site content, in the same language: from one form to the next without the list in between. */
function OtherSections({ current, locale }: { current: SiteContentKey; locale: string }) {
  const t = useTranslations('Admin.settings')
  return (
    <nav aria-labelledby="settings-sections">
      <h2 id="settings-sections" className="text-[13px] leading-5 font-semibold text-neutral-900">
        {t('otherSections')}
      </h2>
      <ul className="mt-1.5 border-l-2 border-neutral-200">
        {SITE_CONTENT_KEYS.map((key) => (
          <li key={key}>
            <Link
              href={`/admin/settings/${key}?locale=${locale}`}
              aria-current={key === current ? 'page' : undefined}
              className={`-ml-0.5 flex min-h-10 items-center border-l-2 pl-3 text-[13px] leading-5 transition-colors duration-150 motion-reduce:transition-none sm:min-h-7 pointer-coarse:min-h-11 ${FOCUS_RING} ${
                key === current
                  ? 'border-brand font-medium text-neutral-900'
                  : 'border-transparent text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {t(`sections.${key}.title`)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
