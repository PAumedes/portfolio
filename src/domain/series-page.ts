import { isLandscape, type Photo } from './photo';

type Sized = Pick<Photo, 'width' | 'height'>;

export interface Row<T> {
  /** Two verticals side by side, a landscape across the page, or a vertical without a partner. */
  readonly kind: 'pair' | 'wide' | 'lone';
  readonly photos: readonly T[];
}

export interface SeriesPageLayout<T> {
  /** The photo beside the title: the first one, when it is vertical. */
  readonly lead: T | null;
  readonly rows: readonly Row<T>[];
}

/** Arranges the photos of a series page without changing their order. */
export function seriesPageLayout<T extends Sized>(photos: readonly T[]): SeriesPageLayout<T> {
  const [first, ...others] = photos;
  const lead = first && !isLandscape(first) ? first : null;
  return { lead, rows: rowsOf(lead ? others : photos) };
}

function rowsOf<T extends Sized>(photos: readonly T[]): Row<T>[] {
  const rows: Row<T>[] = [];
  let waiting: T | null = null;
  const alone = () => {
    if (waiting) rows.push({ kind: 'lone', photos: [waiting] });
    waiting = null;
  };
  for (const photo of photos) {
    if (isLandscape(photo)) {
      alone();
      rows.push({ kind: 'wide', photos: [photo] });
    } else if (waiting) {
      rows.push({ kind: 'pair', photos: [waiting, photo] });
      waiting = null;
    } else {
      waiting = photo;
    }
  }
  alone();
  return rows;
}
