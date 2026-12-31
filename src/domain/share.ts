/** The picture that stands for a page where its link is shared. */
import type { Colour } from './colour';
import { openingPhotos } from './opening';
import { middleColour, type Paper } from './paper';
import type { Photo } from './photo';
import type { Layout } from './series';

/** What WhatsApp, Instagram, LinkedIn and the rest show without cropping. */
export const SHARE_SIZE = { width: 1200, height: 630 };

/** A rectangle of a photo, in pixels of it as it is seen, upright. */
export interface Crop {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** A photo fills the picture when that keeps this many tenths of it, or more. */
const KEPT_TENTHS = 7;

/**
 * What a share image keeps of a photo that fills it, placed by its focus point as the site's
 * `object-position` does: x% and y% of what is left over go before it. Null for a photo that
 * would lose too much, which is shown whole: a vertical one, a square or a long panorama.
 */
export function fillCrop({ width, height, focus }: Pick<Photo, 'width' | 'height' | 'focus'>) {
  // How wide the photo and the picture are, over the same height, in whole numbers.
  const [own, wanted] = [width * SHARE_SIZE.height, height * SHARE_SIZE.width];
  if (Math.min(own, wanted) * 10 < Math.max(own, wanted) * KEPT_TENTHS) return null;

  const kept = {
    width: Math.min(width, Math.round(wanted / SHARE_SIZE.height)),
    height: Math.min(height, Math.round(own / SHARE_SIZE.width)),
  };
  return {
    left: Math.round(((width - kept.width) * focus.x) / 100),
    top: Math.round(((height - kept.height) * focus.y) / 100),
    ...kept,
  } satisfies Crop;
}

/** How the photo stands in the picture: whole on a paper of a colour, or filling it. */
export type Frame = { readonly colour: Colour } | { readonly crop: Crop };

/** What tells a picture of a photo from its others, in its address and in its file. */
export function frameName(frame: Frame): string {
  if ('colour' in frame) return frame.colour.slice(1);
  const { left, top, width, height } = frame.crop;
  return [left, top, width, height].join('-');
}

interface Shown<T> {
  readonly layout: Layout;
  readonly paper: Paper;
  readonly photos: readonly T[];
}

/**
 * The photo that opens a series, and how it is framed: filling the picture if it can, else
 * whole on the colour of its paper there.
 */
export function shareShot<T extends Photo>({ layout, paper, photos }: Shown<T>) {
  const [photo] = openingPhotos(layout, photos);
  if (!photo) return null;
  const crop = fillCrop(photo);
  const frame: Frame = crop ? { crop } : { colour: middleColour(photo.paper ?? paper) };
  return { photo, frame };
}

/** The first series of the home page rack, from a list in the order set in the admin. */
export function firstInRack<T extends { readonly homePosition: number | null }>(
  list: readonly T[],
): T | undefined {
  return list
    .flatMap((one) => (one.homePosition === null ? [] : [{ one, place: one.homePosition }]))
    .toSorted((a, b) => a.place - b.place)[0]?.one;
}
