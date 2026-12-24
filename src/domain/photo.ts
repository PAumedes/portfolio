import type { Colour } from './colour';
import { CENTRE, createFocus, type Focus } from './focus';
import { isCount } from './number';
import type { Paper } from './paper';
import { fail, ok, type Result } from './result';
import { isComplete, trimText, type LocalisedText } from './text';

export interface Photo {
  readonly storageKey: string;
  readonly width: number;
  readonly height: number;
  readonly alt: LocalisedText;
  /** Whether its tile on the wall shows the photo, not the paper, before anyone points at it. */
  readonly startsDeveloped: boolean;
  /** Its own name on the wall, instead of the series title. */
  readonly title: LocalisedText | null;
  /** Its own colours, instead of the series colours. */
  readonly paper: Paper | null;
  readonly ink: Colour | null;
  readonly focus: Focus;
  /** Place among the photos that open the series on the home page; null keeps it out. */
  readonly homePosition: number | null;
}

export interface PhotoInput {
  readonly storageKey: string;
  readonly width: number;
  readonly height: number;
  readonly alt: LocalisedText;
  readonly startsDeveloped?: boolean;
  readonly title?: LocalisedText | null;
  readonly paper?: Paper | null;
  readonly ink?: Colour | null;
  readonly focus?: Focus;
  readonly homePosition?: number | null;
}

export function createPhoto(input: PhotoInput): Result<Photo> {
  const { storageKey, width, height } = input;
  if (!storageKey) return fail('A photo needs a storage key');
  if (![width, height].every((side) => isCount(side) && side > 0)) {
    return fail('A photo size is in whole pixels above 0');
  }
  const title = input.title ? trimText(input.title) : null;
  if (title && !isComplete(title)) return fail('A tile title needs both languages, or neither');

  const focus = createFocus((input.focus ?? CENTRE).x, (input.focus ?? CENTRE).y);
  if (!focus.ok) return focus;
  const homePosition = input.homePosition ?? null;
  if (homePosition !== null && !isCount(homePosition)) {
    return fail('A home position is a whole number from 0');
  }

  return ok({
    storageKey,
    width,
    height,
    alt: trimText(input.alt),
    startsDeveloped: input.startsDeveloped ?? false,
    title,
    paper: input.paper ?? null,
    ink: input.ink ?? null,
    focus: focus.value,
    homePosition,
  });
}

export function isLandscape({ width, height }: Pick<Photo, 'width' | 'height'>): boolean {
  return width > height;
}

/**
 * The photos a series opens with on the home page: the marked ones in home order, or else its
 * first. `photos` are in series page order.
 */
export function openingPhotos<T extends Pick<Photo, 'homePosition'>>(photos: readonly T[]): T[] {
  const marked = photos
    .flatMap((photo) => (photo.homePosition === null ? [] : [{ photo, place: photo.homePosition }]))
    .toSorted((a, b) => a.place - b.place)
    .map(({ photo }) => photo);
  return marked.length > 0 ? marked : photos.slice(0, 1);
}
