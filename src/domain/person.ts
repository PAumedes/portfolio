import { fail, ok, type Result } from './result';
import { givenSlugOr, type Slug } from './slug';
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
  if (!name) return fail('A person needs a name');
  const slug = givenSlugOr(input.slug, name);
  if (!slug.ok) return slug;
  const url = optionalText(input.url);
  if (url !== null && !/^https?:\/\/[^\s/?#]+[^\s]*$/i.test(url)) {
    return fail('A web address starts with http:// or https://');
  }
  return ok({ name, slug: slug.value, url });
}
