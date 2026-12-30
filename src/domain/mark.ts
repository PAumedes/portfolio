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
  // Said only where there is one, so that a mark made before there was such a choice holds. Of
  // every photo: one added since and chosen is a choice the form would write over.
  const chosen = series.photos.find((photo) => photo.onPhone);
  return hash(
    JSON.stringify([
      [title.es, title.en, slug, category, publication],
      open ? null : [serialisePaper(paper), ink, layout, feather],
      series.homePosition !== null,
      rowsOfCredits(series.credits),
      series.photos.filter(({ id }) => known.has(id)).map(({ id }) => id),
      openingPhotos(layout, marked).map(({ id }) => id),
      ...(chosen ? [chosen.id] : []),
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

/** The parts a save writes that a mark does not wholly hold. */
export interface Writing {
  readonly look?: boolean;
  readonly order?: boolean;
}

/** Whether the photos a form did not know still follow the others, in the order they came. */
function inOrderOfArrival(series: Editable, known: ReadonlySet<number>): boolean {
  const ids = series.photos.map(({ id }) => id);
  const added = ids.filter((id) => !known.has(id)).toSorted((a, b) => a - b);
  const expected = [...ids.filter((id) => known.has(id)), ...added];
  return ids.every((id, at) => expected[at] === id);
}

/**
 * Whether `series` is no longer what `mark` was made of, as far as what is `writing` minds. A
 * mark that cannot be read: it is not.
 */
export function movedSince(mark: string, series: Editable, writing: Writing = {}): boolean {
  const [, ids, open] = /^v1\.([\d-]*)\.([oc])\./.exec(mark) ?? [];
  if (ids === undefined) return true;
  const known = ids ? ids.split('-').map(Number) : [];
  // Left out so that a look taken by itself changes nothing, not so that one is written over.
  if (open === 'o' && writing.look && !isUntouchedLook(series)) return true;
  // A form lists the photos added since after those it knew: writing that order undoes another.
  if (writing.order && !inOrderOfArrival(series, new Set(known))) return true;
  return markWith(series, known, open === 'o') !== mark;
}

/** A mark that nothing matches: something changed that the form does not show. */
const BEHIND = 'v1..c.behind';

/**
 * The mark of a form that was loaded with `mark` of `before` and is now shown the look of
 * `after`, so that the look is held to from then on.
 */
export function markShown(mark: string, before: Editable, after: Editable): string {
  return movedSince(mark, before, { order: true }) ? BEHIND : markOf(after);
}
