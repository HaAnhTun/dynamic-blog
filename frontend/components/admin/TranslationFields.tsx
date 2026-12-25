import { useTranslations } from 'next-intl'
import type { Dispatch, SetStateAction } from 'react'
import { LANGUAGE_NAMES } from '@/components/site/language-names'
import { TRANSLATED_LOCALES, type TranslationDraft } from '@/lib/taxonomy-translations'
import { INPUT, LABEL } from './ui'

/**
 * The boxes for the translated name (and description) of a category, tag or series: one group per language the base text is
 * not in. They belong to the form around them, which builds what is sent with `mergedTranslations`.
 */
export default function TranslationFields({
  id,
  draft,
  onChange,
  maxName,
  maxDescription,
  disabled,
}: {
  /** A `useId` value of the form: the box ids are made from it. */
  id: string
  draft: TranslationDraft
  onChange: Dispatch<SetStateAction<TranslationDraft>>
  maxName: number
  /** Absent: no description box (a tag has no description). */
  maxDescription?: number
  disabled?: boolean
}) {
  // The words of the Topics page, which had these boxes first; they read the same for a series.
  const t = useTranslations('Admin.topics.manager')

  function set(locale: string, field: 'name' | 'description', value: string) {
    onChange((current) => ({ ...current, [locale]: { ...current[locale], [field]: value } }))
  }

  return TRANSLATED_LOCALES.map((locale) => (
    <fieldset key={locale} className="space-y-3">
      <legend className={LABEL}>{t('translationLegend', { language: LANGUAGE_NAMES[locale] })}</legend>
      <div>
        <label htmlFor={`${id}-name-${locale}`} className="sr-only">
          {t('translatedNameLabel', { language: LANGUAGE_NAMES[locale] })}
        </label>
        <input
          id={`${id}-name-${locale}`}
          lang={locale}
          value={draft[locale].name}
          maxLength={maxName}
          disabled={disabled}
          placeholder={t('translatedNamePlaceholder')}
          onChange={(event) => set(locale, 'name', event.target.value)}
          className={INPUT}
        />
      </div>
      {maxDescription !== undefined && (
        <div>
          <label htmlFor={`${id}-description-${locale}`} className="sr-only">
            {t('translatedDescriptionLabel', { language: LANGUAGE_NAMES[locale] })}
          </label>
          <textarea
            id={`${id}-description-${locale}`}
            lang={locale}
            rows={2}
            value={draft[locale].description}
            maxLength={maxDescription}
            disabled={disabled}
            onChange={(event) => set(locale, 'description', event.target.value)}
            className={INPUT}
          />
        </div>
      )}
    </fieldset>
  ))
}
