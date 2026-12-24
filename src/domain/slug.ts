import { fail, ok, type Result } from './result';

declare const slugBrand: unique symbol;

/** A URL-safe name: lowercase letters and digits joined by single hyphens. */
export type Slug = string & { readonly [slugBrand]: true };

export function slugFromName(name: string): Result<Slug> {
  const slug = name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug ? ok(slug as Slug) : fail(`"${name}" has no letters or numbers to make a slug from`);
}

/** The slug already chosen, or else one made from the name. */
export function givenSlugOr(given: string | undefined, name: string): Result<Slug> {
  return given === undefined ? slugFromName(name) : parseSlug(given);
}

export function parseSlug(input: string): Result<Slug> {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(input)
    ? ok(input as Slug)
    : fail(`"${input}" is not a valid slug`);
}
