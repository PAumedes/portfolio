/** The widths a photo is served in. A fixed list, so nobody can run up transformations. */
const FIXED_WIDTHS = [480, 800, 1200, 1800, 2560] as const;

const LARGEST = 2560;

/** A fixed width this close to the photo's own would be a second file of nearly the same size. */
const TOO_CLOSE = 0.1;

/**
 * The widths made of a photo `width` pixels wide, smallest first: the fixed ones below it, and its
 * own where that is under the largest. A photo is never enlarged.
 */
export function widthsFor(width: number): number[] {
  const own = Math.min(width, LARGEST);
  const smaller = FIXED_WIDTHS.filter((fixed) => fixed < own * (1 - TOO_CLOSE));
  return [...smaller, own];
}
