export const LANGUAGES = ['es', 'en'] as const;

export type Language = (typeof LANGUAGES)[number];

export const DEFAULT_LANGUAGE: Language = 'es';

/** Spanish lives at `/`, English under `/en/`. `path` is the language-neutral path. */
export function localisedPath(language: Language, path: string): string {
  return language === DEFAULT_LANGUAGE ? path : `/${language}${path}`;
}

export function resolvePath(pathname: string): { language: Language; path: string } {
  const match = /^\/en(\/.*)?$/.exec(pathname);
  if (!match) return { language: DEFAULT_LANGUAGE, path: pathname };
  return { language: 'en', path: match[1] ?? '/' };
}
