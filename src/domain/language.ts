export const LANGUAGES = ['es', 'en'] as const;

export type Language = (typeof LANGUAGES)[number];

export const DEFAULT_LANGUAGE: Language = 'es';

/** Spanish lives at `/`, English under `/en/`. `path` is the language-neutral path. */
export function localisedPath(language: Language, path: string): string {
  const local = onSite(path);
  return language === DEFAULT_LANGUAGE ? local : `/${language}${local}`;
}

export function resolvePath(pathname: string): { language: Language; path: string } {
  const local = onSite(pathname);
  const match = /^\/en(\/.*)?$/.exec(local);
  if (!match) return { language: DEFAULT_LANGUAGE, path: local };
  return { language: 'en', path: onSite(match[1] ?? '/') };
}

/**
 * Browsers drop tabs and line breaks from a URL and read a leading `//` or `/\` as another
 * host, so one leading slash is all a path may start with.
 */
function onSite(path: string): string {
  return path.replace(/[\t\n\r]/g, '').replace(/^[/\\]+/, '/');
}
