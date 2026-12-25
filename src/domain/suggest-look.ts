/** Suggests a paper and inks from the pixels of a photo. Only a suggestion: the owner chooses. */
import type { Colour } from './colour';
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
