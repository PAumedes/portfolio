/** What the forms that name a series, the new one and its details, ask alike. */
import { MOST_CHARACTERS } from '../../domain/limits';
import { CATEGORIES } from '../../domain/series';
import { checkLengths } from '../lengths';
import { slugFromName } from '../../domain/slug';
import { WORDS } from '../words';

/** The titles of a form, with what is wrong with each. */
export function titlesOf(values: URLSearchParams) {
  const title = {
    es: values.get('title_es')?.trim() ?? '',
    en: values.get('title_en')?.trim() ?? '',
  };
  const errors: Record<string, string> = {};
  if (!title.es) errors.title_es = WORDS.errors.title;
  else if (!slugFromName(title.es).ok) errors.title_es = WORDS.errors.unsluggable;
  if (!title.en) errors.title_en = WORDS.errors.title;
  checkLengths(errors, MOST_CHARACTERS.title, { title_es: title.es, title_en: title.en });
  return { title, errors };
}

export const isCategory = (value: string): boolean =>
  (CATEGORIES as readonly string[]).includes(value);
