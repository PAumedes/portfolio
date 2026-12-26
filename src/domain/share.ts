/** The picture that stands for a page where its link is shared. */
import { openingPhotos } from './opening';
import { middleColour, type Paper } from './paper';
import type { Photo } from './photo';
import type { Layout } from './series';

/** What WhatsApp, Instagram, LinkedIn and the rest show without cropping. */
export const SHARE_SIZE = { width: 1200, height: 630 };

interface Shown<T> {
  readonly layout: Layout;
  readonly paper: Paper;
  readonly photos: readonly T[];
}

/** The photo that opens a series, and the colour of the paper it stands on there. */
export function shareShot<T extends Photo>({ layout, paper, photos }: Shown<T>) {
  const [photo] = openingPhotos(layout, photos);
  return photo ? { photo, colour: middleColour(photo.paper ?? paper) } : null;
}

/** The first series of the home page rack, from a list in the order set in the admin. */
export function firstInRack<T extends { readonly homePosition: number | null }>(
  list: readonly T[],
): T | undefined {
  return list
    .flatMap((one) => (one.homePosition === null ? [] : [{ one, place: one.homePosition }]))
    .toSorted((a, b) => a.place - b.place)[0]?.one;
}
