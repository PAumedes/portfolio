/** What a search engine is told in its own terms: nothing that a page does not say. */
import { raw } from 'hono/html';
import type { SiteView } from './view';
import { NAME, WORDS } from './words';

export function photographer({ language, origin, contact }: SiteView) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: NAME,
    url: `${origin}/`,
    jobTitle: WORDS[language].jobTitle,
    ...(contact.instagram && { sameAs: [contact.instagram.url] }),
  };
}

/**
 * A block of data, which no policy runs as a script. A `<` in it could end the element early, so
 * each is written as its escape, which JSON reads back.
 */
export const DataBlock = ({ data }: { data: object }) => (
  <script type="application/ld+json">{raw(JSON.stringify(data).replaceAll('<', '\\u003c'))}</script>
);
