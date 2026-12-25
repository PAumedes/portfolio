/** The longest the owner's own words may be, so that none breaks the pages that show them. */
export const MOST_CHARACTERS = {
  title: 120,
  name: 120,
  publication: 200,
  description: 500,
  about: 5000,
} as const;

/** As a reader counts them: a new line is one, however it was sent. */
export function charactersIn(text: string): number {
  return Array.from(text.replace(/\r\n/g, '\n')).length;
}
