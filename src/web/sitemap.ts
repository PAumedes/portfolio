/** The pages there are to find, and the file that lets robots in. */
import { LANGUAGES, localisedPath } from '../domain/language';
import type { Series } from '../domain/series';
import type { Credited } from './credits';

interface Listed extends Series, Credited {
  readonly updatedAt: string;
}

interface Page {
  /** The language-neutral path. */
  readonly path: string;
  readonly changed: string | null;
}

/** The last of some moments, which sort as they are written, as a date. */
const latest = (moments: readonly Listed[]): string | null =>
  moments
    .map((one) => one.updatedAt.slice(0, 10))
    .toSorted()
    .at(-1) ?? null;

/** `published` are all the published series. */
function pages(published: readonly Listed[]): Page[] {
  const rack = published.filter((one) => one.homePosition !== null);
  const slugs = new Set(published.flatMap((one) => one.credits.map((c) => c.person.slug)));
  return [
    { path: '/', changed: latest(rack) },
    { path: '/work', changed: latest(published) },
    // Its texts keep no date.
    { path: '/about', changed: null },
    ...published.map((one) => ({ path: `/series/${one.slug}`, changed: latest([one]) })),
    ...[...slugs].map((slug) => ({
      path: `/people/${slug}`,
      changed: latest(published.filter((one) => one.credits.some((c) => c.person.slug === slug))),
    })),
  ];
}

/** Every page in every language, each naming all its languages. Slugs need no escaping. */
export function sitemap(origin: string, published: readonly Listed[]): string {
  const at = (language: (typeof LANGUAGES)[number], path: string) =>
    `${origin}${localisedPath(language, path)}`;
  const link = (language: string, href: string) =>
    `<xhtml:link rel="alternate" hreflang="${language}" href="${href}"/>`;

  const urls = pages(published).flatMap(({ path, changed }) => {
    const alternates = [
      ...LANGUAGES.map((language) => link(language, at(language, path))),
      link('x-default', `${origin}${path}`),
    ].join('');
    const date = changed ? `<lastmod>${changed}</lastmod>` : '';
    return LANGUAGES.map(
      (language) => `<url><loc>${at(language, path)}</loc>${date}${alternates}</url>`,
    );
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}

export const robotsTxt = (origin: string): string =>
  `User-agent: *\nDisallow: /admin\n\nSitemap: ${origin}/sitemap.xml\n`;
