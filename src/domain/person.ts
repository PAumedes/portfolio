import { fail, ok, type Result } from './result';
import { givenSlugOr, type Slug } from './slug';
import { parseWebAddress } from './web-address';

export interface Person {
  readonly name: string;
  readonly slug: Slug;
  readonly url: string | null;
}

export interface PersonInput {
  readonly name: string;
  /** Made from the name when absent. */
  readonly slug?: string;
  readonly url?: string | null;
}

/** Two names that differ only in case, or in the space around them, are one name. */
export function personKey(name: string): string {
  return name.trim().normalize('NFC').toLocaleLowerCase('es');
}

export function createPerson(input: PersonInput): Result<Person> {
  const name = input.name.trim();
  if (!name) return fail('A person needs a name');
  const slug = givenSlugOr(input.slug, name);
  if (!slug.ok) return slug;
  const url = parseWebAddress(input.url);
  if (!url.ok) return url;
  return ok({ name, slug: slug.value, url: url.value });
}
