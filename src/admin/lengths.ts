import { charactersIn } from '../domain/limits';
import { WORDS } from './words';

/** Adds an error for each field whose text is above `most` characters. */
export function checkLengths(
  errors: Record<string, string>,
  most: number,
  fields: Readonly<Record<string, string>>,
): void {
  for (const [field, text] of Object.entries(fields)) {
    const length = charactersIn(text);
    if (length > most) errors[field] = WORDS.errors.tooLong(most, length);
  }
}
