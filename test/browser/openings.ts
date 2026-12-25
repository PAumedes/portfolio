/**
 * The servers whose rack starts with another series than the sample's cover, one for each other
 * layout. playwright.config.ts runs them.
 */
export const OPENINGS = [
  { slug: 'menta-y-manteca', port: 8790 },
  { slug: 'sastreria', port: 8791 },
  { slug: 'ciudad', port: 8792 },
] as const;

export const openingUrl = (slug: (typeof OPENINGS)[number]['slug']): string => {
  const port = OPENINGS.find((opening) => opening.slug === slug)?.port ?? 0;
  return `http://127.0.0.1:${port}/`;
};
