/** The look a series has before one is chosen for it, and the one it takes from its photos. */
import { parseColour, type Colour } from './colour';
import { flatPaper, legibility, serialisePaper, type Paper } from './paper';
import { isLandscape, type Photo } from './photo';
import { DEFAULT_FEATHER, type Layout, type Series } from './series';

function colourOf(hex: string): Colour {
  const colour = parseColour(hex);
  if (!colour.ok) throw new Error(colour.error);
  return colour.value;
}

/** White paper and near-black ink, until the look is chosen from the photos. */
export const NEUTRAL: { readonly paper: Paper; readonly ink: Colour } = {
  paper: flatPaper(colourOf('#ffffff')),
  ink: colourOf('#14110f'),
};

/** What a new series is given, of which only a hand changes anything. */
export const NEW_LAYOUT: Layout = 'single';

export function hasNeutralColours({ paper, ink }: Pick<Series, 'paper' | 'ink'>): boolean {
  return ink === NEUTRAL.ink && serialisePaper(paper) === serialisePaper(NEUTRAL.paper);
}

/** What the Look section of a series holds. */
export type Look = Pick<Series, 'paper' | 'ink' | 'layout' | 'feather'>;

/** Nothing of the look differs from that of a new series. */
export function isUntouchedLook(series: Look): boolean {
  return (
    hasNeutralColours(series) && series.layout === NEW_LAYOUT && series.feather === DEFAULT_FEATHER
  );
}

/** `photos` in series page order; `busy` as the suggestion from the opening photo says. */
export function layoutFor(
  photos: readonly Pick<Photo, 'width' | 'height'>[],
  busy: boolean,
): Layout {
  if (busy) return 'framed';
  const [first, second] = photos;
  if (first && isLandscape(first)) return 'cover';
  return second && !isLandscape(second) ? 'pair' : 'single';
}

/** The first of the inks suggested; where none can be read, the plain one that reads better. */
export function inkFor(suggested: readonly Colour[], paper: Paper): Colour {
  const [first] = suggested;
  if (first) return first;
  const read = (ink: Colour) => legibility(ink, paper).worstContrast;
  const white = colourOf('#ffffff');
  return read(white) > read(NEUTRAL.ink) ? white : NEUTRAL.ink;
}
