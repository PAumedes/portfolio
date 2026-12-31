import { localisedPath, type Language } from '../domain/language';
import type { Photo } from '../domain/photo';
import { frameName, type Frame } from '../domain/share';
import type { Slug } from '../domain/slug';

/** The one place that knows where a photo is served from. */
export const photoUrl = ({ storageKey }: Photo, width: number): string =>
  `/photos/${storageKey}/${width}.webp`;

export const seriesUrl = (language: Language, slug: Slug): string =>
  localisedPath(language, `/series/${slug}`);

export const personUrl = (language: Language, slug: Slug): string =>
  localisedPath(language, `/people/${slug}`);

/** The share image of a series. What it shows is in the query, so that apps fetch a new one. */
export const shareUrl = (slug: Slug, { storageKey }: Photo, frame: Frame): string =>
  `/share/${slug}.jpg?v=${storageKey}-${frameName(frame)}`;

/**
 * Where the pages of one response send a browser. The public site goes to the addresses above;
 * the preview of the admin goes to its own.
 */
export interface Addresses {
  photo(photo: Photo, width: number): string;
  /** The address of a page of the site, or what stands for it. */
  page(address: string): string;
}

export const PUBLIC: Addresses = { photo: photoUrl, page: (address) => address };
