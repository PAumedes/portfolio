/**
 * The ink held back, for a word that says what another is: the role over a name. It is the same
 * ink, seen through, and still has to be read.
 */
import { contrastRatio, parseColour, type Colour } from './colour';
import { legibility, MINIMUM_CONTRAST, type Paper } from './paper';

export const QUIET = 0.65;

/** The least opacity from `QUIET` up at which `ink` reads on every colour of `paper`. */
export function quietOpacity(ink: Colour, paper: Paper): number {
  // An ink that does not read as it is gets all there is of it.
  if (legibility(ink, paper).warning) return 1;
  for (let percent = QUIET * 100; percent < 100; percent++) {
    const opacity = percent / 100;
    const reads = paper.stops.every(
      ({ colour }) => contrastRatio(mixed(ink, colour, opacity), colour) >= MINIMUM_CONTRAST,
    );
    if (reads) return opacity;
  }
  return 1;
}

/** `over` on `under` at this opacity, mixed channel by channel as a browser does. */
function mixed(over: Colour, under: Colour, opacity: number): Colour {
  const channel = (colour: Colour, at: number) => Number.parseInt(colour.slice(at, at + 2), 16);
  const hex = [1, 3, 5]
    .map((at) => channel(over, at) * opacity + channel(under, at) * (1 - opacity))
    .map((value) => Math.round(value).toString(16).padStart(2, '0'))
    .join('');
  const colour = parseColour(`#${hex}`);
  // Six hex digits make a colour.
  if (!colour.ok) throw new Error(colour.error);
  return colour.value;
}
