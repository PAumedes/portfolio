/** The swatch wall of the portfolio. */
import { serialisePaper, type Paper } from './paper';

interface Tile {
  readonly startsDeveloped: boolean;
  readonly paper: Paper;
}

/**
 * Whether each tile starts developed, going by their order in the list: a plain tile that comes
 * right after a plain one of the same paper shows its photo, so the two do not merge into a
 * shapeless block. The order is not where they end up on screen: the grid wraps and fills gaps,
 * so tiles above one another, or moved up into a gap, can still match.
 */
export function developInListOrder(tiles: readonly Tile[]): boolean[] {
  let plain: string | null = null;
  return tiles.map(({ startsDeveloped, paper }) => {
    const colours = serialisePaper(paper);
    const developed = startsDeveloped || colours === plain;
    plain = developed ? null : colours;
    return developed;
  });
}
