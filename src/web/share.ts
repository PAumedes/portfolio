import type { Language } from '../domain/language';
import type { Photo } from '../domain/photo';
import type { Series } from '../domain/series';
import { shareShot } from '../domain/share';
import { shareUrl } from './urls';

/** The picture of a link to a page. */
export interface SharedImage {
  /** On this site. */
  readonly url: string;
  readonly alt: string;
}

export function shareImage(
  series: (Series & { readonly photos: readonly Photo[] }) | undefined,
  language: Language,
): SharedImage | undefined {
  const shot = series && shareShot(series);
  return shot
    ? { url: shareUrl(series.slug, shot.photo, shot.colour), alt: shot.photo.alt[language] }
    : undefined;
}
