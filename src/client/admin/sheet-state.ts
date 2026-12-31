/**
 * Which photos open the series, as the sheet of the editor shows them: those tapped, or while
 * none was, those the site would pick. The rules are domain/'s; this needs no page.
 */
import { OPENING_ROOM, openingPhotos, phonePhoto, tapOpening } from '../../domain/opening';
import type { Layout } from '../../domain/series';

export interface SheetPhoto {
  readonly id: number;
  readonly width: number;
  readonly height: number;
  /** As stored: null when it is not marked to open the series. */
  readonly homePosition: number | null;
  /** Whether it is the one chosen for phones. */
  readonly onPhone: boolean;
}

/**
 * `photos` in the order of the sheet; `tapped` in the order the series opens with them; `stored`
 * the layout the series has. What is stored shows as it is, and a choice made since is cut to the
 * room of the layout; the taps are kept, for a layout with more of it.
 */
export function openingNow(
  layout: Layout,
  photos: readonly SheetPhoto[],
  tapped: readonly number[],
  stored: Layout = layout,
): number[] {
  const there = new Set(photos.map(({ id }) => id));
  const kept = tapped.filter((id) => there.has(id));
  const opening = kept.length > 0 ? kept : openingPhotos(layout, photos).map(({ id }) => id);
  const chosen = kept.length > 0 || layout !== stored;
  return chosen ? opening.slice(0, OPENING_ROOM[layout]) : opening;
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

/**
 * The photo phones open with in place of a horizontal one, chosen or not, as the sheet has it
 * now; nothing where the series opens with a vertical one. `photos` as `openingNow` takes them.
 */
export function phoneNow(
  layout: Layout,
  photos: readonly SheetPhoto[],
  tapped: readonly number[],
  stored: Layout | undefined,
): number | undefined {
  const byId = new Map(photos.map((photo) => [photo.id, photo]));
  const opening = openingNow(layout, photos, tapped, stored).flatMap((id) => byId.get(id) ?? []);
  return phonePhoto(opening, photos)?.id;
}

/** What is chosen for phones once `id` is tapped: nothing when it was the one. */
export const afterPhoneTap = (chosen: number | undefined, id: number): number | undefined =>
  chosen === id ? undefined : id;
