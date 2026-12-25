/**
 * The `sizes` of each place a photo appears: how wide the whole photo is drawn there, which the
 * browser needs to choose a file before there is any layout. A photo cropped to fill its box is
 * drawn wider than the box where the box is the taller of the two.
 *
 * The lengths follow src/client/site.css, and a change there needs one here.
 */
import { isLandscape, type Photo } from '../domain/photo';
import type { Row } from '../domain/series-page';
import type { Layout } from '../domain/series';
import { COMPACT, PHONE, TABLET } from './screens';

type Shape = Pick<Photo, 'width' | 'height'>;

const ratioOf = ({ width, height }: Shape) => width / height;
const times = (factor: number) => factor.toFixed(4);

/** A list of `sizes`: a length for each screen named, and then the one for any other. */
const list = (screens: readonly (readonly [query: string, length: string])[], other: string) =>
  [...screens.map(([query, length]) => `${query} ${length}`), other].join(', ');

/** The height of the home page, under which it scrolls. */
const HOME = 'max(100vh, 34rem)';
/** Under the rack of 48 px and above the bar, which takes two lines on a compact screen. */
const STAGE = `${HOME} - 48px - 3.75rem`;
const COMPACT_STAGE = `${HOME} - 48px - 6.25rem`;
/**
 * The height of the photo on an upright screen, which what is left by the title decides: these
 * are on the generous side.
 */
const PHONE_PHOTO = `${HOME} - 210px`;
const TABLET_PHOTO = `${HOME} - 310px`;
/** The part of a cropped photo that stays in sight at least. */
const IN_SIGHT = 0.78;

export interface HomeShot {
  readonly photo: Shape;
  /** The layout of its scene, and the photos that share the stage there. */
  readonly layout: Layout;
  readonly opening: readonly Shape[];
  /** The scene the page opens with, which leaves room for the large name. */
  readonly first: boolean;
}

export function homeSizes(shot: HomeShot): string {
  const ratio = ratioOf(shot.photo);
  return list(
    [
      [PHONE, uprightLength(PHONE_PHOTO, ratio)],
      [TABLET, uprightLength(TABLET_PHOTO, ratio)],
      [COMPACT, wideLength(COMPACT_STAGE, shot)],
    ],
    wideLength(STAGE, shot),
  );
}

/** Alone under the title: as large as fits, with no more than a part of it cropped away. */
function uprightLength(height: string, ratio: number): string {
  const boxWidth = `min(100vw, (${height}) * ${times(ratio / IN_SIGHT)})`;
  const boxHeight = `min((${height}) * ${times(ratio)}, ${times(100 / IN_SIGHT)}vw)`;
  return `max(${boxWidth}, ${boxHeight})`;
}

function wideLength(stage: string, { photo, layout, opening, first }: HomeShot): string {
  const ratio = ratioOf(photo);
  switch (layout) {
    case 'cover':
      return `max(100vw, (${stage}) * ${times(ratio)})`;
    case 'single':
      return `calc((${stage}) * ${times(ratio)})`;
    case 'pair': {
      // Above a pair that opens the page there is the large name.
      const height = first ? `${stage} - 7vw - 56px` : stage;
      return `min(50vw, (${height}) * ${times(ratio / IN_SIGHT)})`;
    }
    case 'framed': {
      const ratios = opening.reduce((sum, one) => sum + ratioOf(one), 0);
      const room = first ? 60 : 76;
      return `min((${stage}) * ${times(0.88 * ratio)}, ${room}vw * ${times(ratio / ratios)})`;
    }
  }
}

/** A tile of the wall: one column of 2:3, or for a landscape two columns of 4:3. */
export function tileSizes(photo: Shape): string {
  const [columns, tile] = isLandscape(photo) ? [2, 4 / 3] : [1, 2 / 3];
  const cut = times(Math.max(1, ratioOf(photo) / tile));
  const length = (column: number) => `calc(${column * columns}vw * ${cut})`;
  return list(
    [
      [PHONE, length(50)],
      [COMPACT, length(33.34)],
    ],
    length(20),
  );
}

/** Beside the title of its series. */
export const LEAD_SIZES = list([[PHONE, '100vw']], '50vw');

export function rowSizes(kind: Row<Photo>['kind']): string {
  if (kind === 'wide') return '100vw';
  return list([[PHONE, '100vw']], kind === 'pair' ? '50vw' : 'min(56vw, 720px)');
}
