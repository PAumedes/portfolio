/** How a series opens on the home page. */
import type { Photo } from './photo';
import type { Layout } from './series';

export interface Opening<T> {
  readonly layout: Layout;
  readonly photos: readonly T[];
}

/**
 * The photos a series opens with: the marked ones in home order, or else its first. `photos`
 * are in series page order.
 */
export function openingPhotos<T extends Pick<Photo, 'homePosition'>>(photos: readonly T[]): T[] {
  const marked = photos
    .flatMap((photo) => (photo.homePosition === null ? [] : [{ photo, place: photo.homePosition }]))
    .toSorted((a, b) => a.place - b.place)
    .map(({ photo }) => photo);
  return marked.length > 0 ? marked : photos.slice(0, 1);
}

/** A `pair` needs two photos and shows two; `framed` shows all. Null without photos. */
export function openingOf<T extends Pick<Photo, 'homePosition'>>(
  layout: Layout,
  photos: readonly T[],
): Opening<T> | null {
  const opening = openingPhotos(photos);
  if (opening.length === 0) return null;
  const shownAs = layout === 'pair' && opening.length < 2 ? 'single' : layout;
  const count = { cover: 1, single: 1, pair: 2, framed: opening.length }[shownAs];
  return { layout: shownAs, photos: opening.slice(0, count) };
}
