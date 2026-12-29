/**
 * Which photos open the series, as the sheet of the editor shows them: those tapped, or while
 * none was, those the site would pick. The rules are domain/'s; this needs no page.
 */
import { openingPhotos, tapOpening } from '../../domain/opening';
import type { Layout } from '../../domain/series';

export interface SheetPhoto {
  readonly id: number;
  readonly width: number;
  readonly height: number;
  /** As stored: null when it is not marked to open the series. */
  readonly homePosition: number | null;
}

/** `photos` in the order of the sheet; `tapped` in the order the series opens with them. */
export function openingNow(
  layout: Layout,
  photos: readonly SheetPhoto[],
  tapped: readonly number[],
): number[] {
  const there = new Set(photos.map(({ id }) => id));
  const kept = tapped.filter((id) => there.has(id));
  return kept.length > 0 ? kept : openingPhotos(layout, photos).map(({ id }) => id);
}

/**
 * What was tapped, once `id` is: nothing when the series would open so by itself, so that going
 * back to what is stored stores nothing.
 */
export function afterTap(
  layout: Layout,
  photos: readonly SheetPhoto[],
  tapped: readonly number[],
  id: number,
): number[] {
  const next = tapOpening(layout, openingNow(layout, photos, tapped), id);
  const byItself = openingPhotos(layout, photos).map((photo) => photo.id);
  const same = next.length === byItself.length && next.every((one, at) => byItself[at] === one);
  return same ? [] : next;
}
