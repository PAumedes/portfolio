/** Suggests a paper and inks from the pixels of a photo. Only a suggestion: the owner chooses. */
import type { Colour } from './colour';
import { inkFor } from './own-look';
import type { Paper } from './paper';
import type { Pixels } from './pixels';
import { inksFor } from './suggest-inks';
import { paperOfEdges } from './suggest-paper';

export type { Pixels };

export interface Suggestion {
  readonly paper: Paper;
  /** True when the edges are too busy to be the paper of a seamless backdrop. */
  readonly busy: boolean;
  /** Colours that can be read on the paper; none when no colour can. */
  readonly inks: readonly Colour[];
}

export function suggestLook(pixels: Pixels): Suggestion {
  const { paper, busy } = paperOfEdges(pixels);
  return { paper, busy, inks: inksFor(pixels, paper) };
}

/**
 * The look saved without the owner seeing it first, so it has to be one that can be read: a
 * gradient on which no ink reads, such as dark to light, gives way to the one colour of it.
 */
export function lookToTake(pixels: Pixels): { paper: Paper; busy: boolean; ink: Colour } {
  const { paper, flat, busy } = paperOfEdges(pixels);
  const inks = inksFor(pixels, paper);
  const taken = inks.length > 0 ? paper : flat;
  return { paper: taken, busy, ink: inkFor(taken === paper ? inks : inksFor(pixels, flat), taken) };
}
