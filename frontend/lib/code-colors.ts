/**
 * The colours of the Shiki themes of lib/markdown.tsx that are under 4.5:1 on a code background (the plain block, or the tint of a
 * highlighted, added or removed line), and what is drawn in their place: the same hue, darker in the light theme and lighter in the
 * dark one. Keys are lower case, as Shiki looks them up. `code-colors.test.ts` holds every colour of both themes to 4.5:1.
 */
export const CODE_COLOR_REPLACEMENTS = {
  'github-light': {
    '#6a737d': '#59636e', // comment
    '#22863a': '#116329', // tag, inserted
    '#d73a49': '#bf1b2c', // keyword
    '#e36209': '#953800', // variable
  },
  'github-dark': {
    '#6a737d': '#a3acb6', // comment
    '#f97583': '#ff8b95', // keyword
  },
}
