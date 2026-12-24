import { fail, ok, type Result } from './result';
import { parseSlug, slugFromName, type Slug } from './slug';
import { optionalText } from './text';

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

export function createPerson(input: PersonInput): Result<Person> {
  const name = input.name.trim();
  const slug = input.slug === undefined ? slugFromName(name) : parseSlug(input.slug);
  if (!slug.ok) return slug;
  const url = optionalText(input.url);
  if (url !== null && !/^https?:\/\/[^\s/?#]+[^\s]*$/i.test(url)) {
    return fail('A web address starts with http:// or https://');
  }
  return ok({ name, slug: slug.value, url });
}
