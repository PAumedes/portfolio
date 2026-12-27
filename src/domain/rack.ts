/** The papers across the top of the home page. */

interface Paper {
  readonly id: number;
  readonly homePosition: number | null;
  readonly published: boolean;
  readonly photos: readonly unknown[];
}

/**
 * The papers as the site will show them once `series` is published, in their order; `all` in the
 * order of the admin. A series new to them comes last. One published and not among them was left
 * off, and stays off.
 */
export function rackWith<T extends Paper>(all: readonly T[], series: T): T[] {
  const among = all.filter(
    (one) =>
      one.homePosition !== null && one.photos.length > 0 && (one.published || one.id === series.id),
  );
  const rack = among.toSorted((a, b) => (a.homePosition ?? 0) - (b.homePosition ?? 0));
  const isNew = series.homePosition === null && !series.published && series.photos.length > 0;
  return isNew ? [...rack, series] : rack;
}
