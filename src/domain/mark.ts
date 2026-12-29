/**
 * The mark a form carries of what it was loaded with, to tell whether that has been changed
 * since: in another tab, on a phone or on a photo's own page. It says which photos the form
 * knew, so that photos added since change nothing of it.
 */
import { rowsOfCredits } from './credit-rows';
import type { Editable } from './draft';
import { openingPhotos } from './opening';
import { isUntouchedLook } from './own-look';
import { serialisePaper } from './paper';

/** cyrb53: enough to tell two states of one series apart. */
function hash(text: string): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let at = 0; at < text.length; at++) {
    const code = text.charCodeAt(at);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** `open`: the look is left out, as a series with no photo and no look may still take one. */
function written(series: Editable, known: ReadonlySet<number>, open: boolean): string {
  const marked = series.photos.filter((photo) => photo.homePosition !== null);
  const { title, slug, category, publication, paper, ink, layout, feather } = series;
  return hash(
    JSON.stringify([
      [title.es, title.en, slug, category, publication],
      open ? null : [serialisePaper(paper), ink, layout, feather],
      series.homePosition !== null,
      rowsOfCredits(series.credits),
      series.photos.filter(({ id }) => known.has(id)).map(({ id }) => id),
      openingPhotos(layout, marked).map(({ id }) => id),
    ]),
  );
}

const markWith = (series: Editable, ids: readonly number[], open: boolean) =>
  `v1.${ids.join('-')}.${open ? 'o' : 'c'}.${written(series, new Set(ids), open)}`;

export function markOf(series: Editable): string {
  const open = series.photos.length === 0 && isUntouchedLook(series);
  const ids = series.photos.map(({ id }) => id).toSorted((a, b) => a - b);
  return markWith(series, ids, open);
}

/** Whether `series` is no longer what `mark` was made of. A mark that cannot be read: it is not. */
export function movedSince(mark: string, series: Editable): boolean {
  const [, ids, open] = /^v1\.([\d-]*)\.([oc])\./.exec(mark) ?? [];
  if (ids === undefined) return true;
  const known = ids ? ids.split('-').map(Number) : [];
  return markWith(series, known, open === 'o') !== mark;
}
