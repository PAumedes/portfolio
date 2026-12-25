/** The preview of each page is at the address of the page, under /admin/preview. */
import { localisedPath, type Language } from '../domain/language';

export const PREVIEW = '/admin/preview';

export const previewUrl = (language: Language, page: 'home' | 'series', slug: string): string =>
  `${PREVIEW}${localisedPath(language, `/${page}/${slug}`)}`;
