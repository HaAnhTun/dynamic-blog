import { DEFAULT_LOCALE, LOCALES } from '@/i18n/config'
import type { LocalizedText } from '@/lib/types'

/*
 * The per-language texts (`translations`) of categories, tags and series: what the admin forms edit and their actions send.
 * A plain module, no directive: the client forms and the 'use server' action files both use it.
 */

/** The languages the base text is NOT in: each gets its own name (and description) fields next to the base ones. */
export const TRANSLATED_LOCALES = LOCALES.filter((locale) => locale !== DEFAULT_LOCALE)

/** What the boxes of a form hold, per translated language. */
export type TranslationDraft = Record<string, { name: string; description: string }>

export function draftOf(stored: Record<string, LocalizedText> | undefined): TranslationDraft {
  return Object.fromEntries(
    TRANSLATED_LOCALES.map((locale) => [
      locale,
      { name: stored?.[locale]?.name ?? '', description: stored?.[locale]?.description ?? '' },
    ]),
  )
}

/**
 * What a form sends: the stored map with the edited languages replaced; a blank entry is dropped (the backend does too).
 * The backend replaces the whole map, so the stored languages the form has no box for go back as they were.
 */
export function mergedTranslations(
  stored: Record<string, LocalizedText> | undefined,
  draft: TranslationDraft,
  withDescription: boolean,
): Record<string, LocalizedText> {
  const result: Record<string, LocalizedText> = { ...stored }
  for (const locale of TRANSLATED_LOCALES) {
    const name = draft[locale].name.trim()
    const description = withDescription ? draft[locale].description.trim() : ''
    if (name === '' && description === '') delete result[locale]
    else result[locale] = { name: name === '' ? null : name, description: description === '' ? null : description }
  }
  return result
}

/**
 * The per-language texts an action sends, or undefined when none were given (the backend then keeps what it has). Only enabled
 * locales and trimmed text pass: an action is an endpoint anyone can POST to, and the backend answers an unknown locale with a
 * 400 that names no field.
 */
export function cleanTranslations(raw: Record<string, LocalizedText> | undefined): Record<string, LocalizedText> | undefined {
  if (raw === undefined || raw === null || typeof raw !== 'object') return undefined
  const result: Record<string, LocalizedText> = {}
  for (const locale of LOCALES) {
    const entry = raw[locale]
    const name = typeof entry?.name === 'string' ? entry.name.trim() : ''
    const description = typeof entry?.description === 'string' ? entry.description.trim() : ''
    if (name !== '' || description !== '') {
      result[locale] = { name: name === '' ? null : name, description: description === '' ? null : description }
    }
  }
  return result
}
