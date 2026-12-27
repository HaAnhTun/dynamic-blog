import { INPUT } from '../ui'

/**
 * The input of a six-digit authenticator code: large spaced digits, as wide as the code, so a missing digit is seen. Not for a field that
 * also takes a recovery code, which is far longer. `!`: INPUT sets a text size per breakpoint.
 */
export const CODE_INPUT = `${INPUT} max-w-48 text-lg! tracking-widest tabular-nums`
