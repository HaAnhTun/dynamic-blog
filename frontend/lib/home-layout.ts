import type { TimelineEntry } from './site-content-types'

/**
 * A layout choice of the home page that depends on how much the owner wrote. It is made on the server from the text itself, so
 * the page arrives in its final shape: nothing is measured in the browser and nothing moves after the first paint.
 */

const lines = (text: string | null | undefined, perLine: number) => Math.ceil((text?.trim().length ?? 0) / perLine)

/** A rough height of the journey, in lines of text, when it takes 7 of 12 columns. */
function journeyLines(entries: readonly TimelineEntry[]): number {
  return entries.reduce((total, entry) => {
    const bullets = (entry.highlights ?? []).reduce((sum, item) => sum + lines(item, 60), 0)
    const pills = lines((entry.tech ?? []).join('     '), 60) * 1.5
    return total + 5 + lines(entry.summary, 58) + bullets + pills
  }, 0)
}

/** A row of two photos in the narrow column is about as high as eight lines of text. */
const PHOTO_ROW_LINES = 8

/**
 * Whether the journey and the photos can stand side by side without a hole under the shorter one. When they cannot (a long journey
 * beside one photo, two short entries beside six photos, nothing on one side), each gets the full width of the page.
 */
export function journeyBesidePhotos(entries: readonly TimelineEntry[], photoCount: number): boolean {
  if (entries.length === 0 || photoCount === 0) return false
  const ratio = journeyLines(entries) / (Math.ceil(photoCount / 2) * PHOTO_ROW_LINES)
  return ratio >= 0.7 && ratio <= 1.25
}
