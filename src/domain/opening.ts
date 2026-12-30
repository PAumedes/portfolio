/** How a series opens on the home page. */
import { isLandscape, type Photo } from './photo';
import type { Layout } from './series';

type Shot = Pick<Photo, 'homePosition' | 'onPhone' | 'width' | 'height'>;

/** How many photos the editor lets each layout open with. */
export const OPENING_ROOM: Record<Layout, number> = { cover: 1, single: 1, pair: 2, framed: 2 };

export interface Opening<T> {
  readonly layout: Layout;
  readonly photos: readonly T[];
}

/**
 * The photos a series opens with: the marked ones in home order. With none marked, a `pair`
 * takes its first two verticals, a `framed` its first two photos, and the others their first.
 * `photos` are in series page order.
 */
export function openingPhotos<T extends Shot>(layout: Layout, photos: readonly T[]): T[] {
  const marked = photos
    .flatMap((photo) => (photo.homePosition === null ? [] : [{ photo, place: photo.homePosition }]))
    .toSorted((a, b) => a.place - b.place)
    .map(({ photo }) => photo);
  return marked.length > 0 ? marked : unmarked(layout, photos);
}

function unmarked<T extends Shot>(layout: Layout, photos: readonly T[]): T[] {
  if (layout === 'framed') return photos.slice(0, 2);
  if (layout === 'pair') {
    const verticals = photos.filter((photo) => !isLandscape(photo)).slice(0, 2);
    if (verticals.length > 0) return verticals;
  }
  return photos.slice(0, 1);
}

/**
 * The layout and photos the home page shows. A `pair` needs two photos and `framed` shows all.
 * A landscape standing alone fills the stage, leaving no paper beside it, so it is a `cover`.
 */
export function openingOf<T extends Shot>(layout: Layout, photos: readonly T[]): Opening<T> | null {
  const opening = openingPhotos(layout, photos);
  const [first] = opening;
  if (!first) return null;
  const paired = layout === 'pair' && opening.length < 2 ? 'single' : layout;
  const shownAs = paired === 'single' && isLandscape(first) ? 'cover' : paired;
  const count = { cover: 1, single: 1, pair: 2, framed: opening.length }[shownAs];
  return { layout: shownAs, photos: opening.slice(0, count) };
}

/**
 * The one photo an upright screen shows: the first of the opening if it is vertical, else the
 * one chosen for phones, else the first vertical of the series, else the landscape.
 */
export function uprightPhoto<T extends Shot>(
  opening: readonly T[],
  photos: readonly T[],
): T | undefined {
  const [first] = opening;
  if (first && !isLandscape(first)) return first;
  return (
    photos.find((photo) => photo.onPhone) ?? photos.find((photo) => !isLandscape(photo)) ?? first
  );
}

/**
 * The photo upright screens show in place of an opening that begins with a horizontal one:
 * nothing where it begins vertical, as there is then nothing to choose.
 */
export function phonePhoto<T extends Shot>(
  opening: readonly T[],
  photos: readonly T[],
): T | undefined {
  const [first] = opening;
  return first && isLandscape(first) ? uprightPhoto(opening, photos) : undefined;
}

export interface Place {
  readonly id: number;
  readonly homePosition: number | null;
}

/**
 * What else changes when photo `id` takes `place` in the opening: the one that had it gets the
 * place left behind, or leaves the opening.
 */
export function placeInOpening(
  photos: readonly Place[],
  id: number,
  place: number | null,
): Place[] {
  const left = photos.find((photo) => photo.id === id)?.homePosition ?? null;
  return place === null
    ? []
    : photos
        .filter((photo) => photo.id !== id && photo.homePosition === place)
        .map((photo) => ({ id: photo.id, homePosition: left }));
}

/**
 * The photos a series opens with once one is tapped, in the order they open it: a marked one is
 * let go of, but never the last; any other joins, and the oldest beyond the room of the layout
 * are let go of.
 */
export function tapOpening<T>(layout: Layout, opening: readonly T[], tapped: T): T[] {
  if (!opening.includes(tapped)) return [...opening, tapped].slice(-OPENING_ROOM[layout]);
  return opening.length > 1 ? opening.filter((one) => one !== tapped) : [...opening];
}
