import type { Language } from './language';

export type LocalisedText = Readonly<Record<Language, string>>;

export function trimText({ es, en }: LocalisedText): LocalisedText {
  return { es: es.trim(), en: en.trim() };
}

export function isComplete({ es, en }: LocalisedText): boolean {
  return es !== '' && en !== '';
}

/** Trims optional free text; blank means none. */
export function optionalText(input: string | null | undefined): string | null {
  return input?.trim() || null;
}
