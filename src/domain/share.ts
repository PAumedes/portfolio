/** The picture that stands for a page where its link is shared. */
import type { Colour } from './colour';
import { openingPhotos } from './opening';
import { middleColour, type Paper } from './paper';
import type { Photo } from './photo';
import type { Layout } from './series';

/** What WhatsApp, Instagram, LinkedIn and the rest show without cropping. */
export const SHARE_SIZE = { width: 1200, height: 630 };

/** How the photo stands in the picture: whole, on a paper of this colour. */
export interface Frame {
  readonly colour: Colour;
}

/** What tells a picture of a photo from its others, in its address and in its file. */
export const frameName = ({ colour }: Frame): string => colour.slice(1);

interface Shown<T> {
  readonly layout: Layout;
  readonly paper: Paper;
  readonly photos: readonly T[];
}

/** The photo that opens a series, and how it is framed: on the colour of its paper there. */
export function shareShot<T extends Photo>({ layout, paper, photos }: Shown<T>) {
  const [photo] = openingPhotos(layout, photos);
  return photo ? { photo, frame: { colour: middleColour(photo.paper ?? paper) } } : null;
}

/** The first series of the home page rack, from a list in the order set in the admin. */
export function firstInRack<T extends { readonly homePosition: number | null }>(
  list: readonly T[],
): T | undefined {
  return list
    .flatMap((one) => (one.homePosition === null ? [] : [{ one, place: one.homePosition }]))
    .toSorted((a, b) => a.place - b.place)[0]?.one;
}
