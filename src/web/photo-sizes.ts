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
/** Under the rack of 48 px and above the bar, which holds the two lines of the credits. */
const STAGE = `${HOME} - 48px - 4.5rem`;
/**
 * The height of the photo on an upright screen, which what is left by the title decides: these
 * are on the generous side.
 */
const PHONE_PHOTO = `${HOME} - 210px`;
const TABLET_PHOTO = `${HOME} - 340px`;
/** The part of a cropped photo that stays in sight at least. */
const IN_SIGHT = 0.78;

export interface HomeShot {
  readonly photo: Shape;
  /** The layout of its scene, and the photos that share the stage there. */
  readonly layout: Layout;
  readonly opening: readonly Shape[];
  /** Whether it fills an upright screen, cropped to it. */
  readonly fills: boolean;
}

export function homeSizes(shot: HomeShot): string {
  const ratio = ratioOf(shot.photo);
  const upright = shot.fills ? fillingLength : uprightLength;
  return list(
    [
      [PHONE, upright(PHONE_PHOTO, ratio)],
      [TABLET, upright(TABLET_PHOTO, ratio)],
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

/** A horizontal one chosen for phones fills the stage: as wide as the screen, or wider, cropped at its sides. */
const fillingLength = (height: string, ratio: number): string =>
  `max(100vw, (${height}) * ${times(ratio)})`;

function wideLength(stage: string, { photo, layout, opening }: HomeShot): string {
  const ratio = ratioOf(photo);
  switch (layout) {
    case 'cover':
      return `max(100vw, (${stage}) * ${times(ratio)})`;
    case 'single':
      return `calc((${stage}) * ${times(ratio)})`;
    case 'pair':
      return `min(50vw, (${stage}) * ${times(ratio / IN_SIGHT)})`;
    case 'framed': {
      const ratios = opening.reduce((sum, one) => sum + ratioOf(one), 0);
      return `min((${stage}) * ${times(0.88 * ratio)}, 76vw * ${times(ratio / ratios)})`;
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
