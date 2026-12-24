/** The swatch wall of All work. */
import { serialisePaper, type Paper } from './paper';

interface Tile {
  readonly startsDeveloped: boolean;
  readonly paper: Paper;
}

/**
 * Whether each tile starts developed. Two plain tiles of one paper side by side would merge
 * into a shapeless block, so the second of them shows its photo.
 */
export function developedTiles(tiles: readonly Tile[]): boolean[] {
  let plain: string | null = null;
  return tiles.map(({ startsDeveloped, paper }) => {
    const colours = serialisePaper(paper);
    const developed = startsDeveloped || colours === plain;
    plain = developed ? null : colours;
    return developed;
  });
}
