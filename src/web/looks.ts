import { flatPaper, type Paper } from '../domain/paper';
import type { Photo } from '../domain/photo';
import type { Series } from '../domain/series';
import type { Look } from './theme';

/** A photo's own colours where it has them, or else those of its series. */
export function photoLook(series: Series, photo: Photo | undefined): Look {
  return { paper: photo?.paper ?? series.paper, ink: photo?.ink ?? series.ink };
}

/**
 * The backdrop of a page taller than the screen. A gradient from top to bottom would stretch
 * over all of it, so such a paper continues as its first colour.
 */
export function longPageLook({ paper, ink }: Look): Look {
  const [first] = paper.stops;
  const flat: Paper = paper.direction === 'vertical' && first ? flatPaper(first.colour) : paper;
  return { paper: flat, ink };
}
