import { localisedPath, type Language } from '../domain/language';
import type { Photo } from '../domain/photo';
import type { Slug } from '../domain/slug';

/** The one place that knows where a photo is served from. */
export const photoUrl = ({ storageKey }: Photo, width: number): string =>
  `/photos/${storageKey}/${width}.webp`;

export const seriesUrl = (language: Language, slug: Slug): string =>
  localisedPath(language, `/series/${slug}`);

export const personUrl = (language: Language, slug: Slug): string =>
  localisedPath(language, `/people/${slug}`);
