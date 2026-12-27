/** The look a series has before one is chosen for it. */
import { parseColour, type Colour } from './colour';
import { flatPaper, type Paper } from './paper';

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
