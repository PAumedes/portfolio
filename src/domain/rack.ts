/** The papers across the top of the home page. */

interface Paper {
  readonly id: number;
  readonly homePosition: number | null;
  readonly published: boolean;
  readonly photos: readonly unknown[];
}

/**
 * The papers as the site will show them once `series` is published, in their order; `all` in the
 * order of the admin. One without a place is left off, a draft too.
 */
export function rackWith<T extends Paper>(all: readonly T[], series: T): T[] {
  return all
    .filter(
      (one) =>
        one.homePosition !== null &&
        one.photos.length > 0 &&
        (one.published || one.id === series.id),
    )
    .toSorted((a, b) => (a.homePosition ?? 0) - (b.homePosition ?? 0));
}
