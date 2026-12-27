/**
 * How long a page title is, in three steps: a title the owner typed can have 120 characters or more, and at the largest size it would
 * fill the first screen. The step is chosen on the server from the character count, so nothing is measured in the browser.
 */
export type TitleStep = 'short' | 'medium' | 'long'

/** NFC first: a letter typed with separate marks (a name pasted from macOS) counts once. */
export function titleStep(title: string): TitleStep {
  const length = [...title.trim().normalize('NFC')].length
  if (length <= 60) return 'short'
  return length <= 110 ? 'medium' : 'long'
}

/** The h1 of a skill page. Never under a line height of 1.2: stacked Vietnamese marks of two lines would touch. */
export const SKILL_TITLE_SIZE: Readonly<Record<TitleStep, string>> = {
  short: 'text-[clamp(2.125rem,1.4rem+2.6vw,3.5rem)]',
  medium: 'text-[clamp(1.75rem,1.3rem+1.6vw,2.5rem)]',
  long: 'text-[clamp(1.5rem,1.2rem+1vw,2rem)]',
}
