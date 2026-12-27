/**
 * Characters that a reader does not see, or that reorder what is around them, so that a copied command differs from the shown
 * one. The backend refuses them in an install command (`TextRules.isHidden`): keep both lists the same.
 */
const HIDDEN = /[\u00AD\u061C\u200B-\u200F\u2028-\u202E\u2060\u2066-\u2069\uFEFF]/

export const hasHiddenCharacters = (value: string): boolean => HIDDEN.test(value)
