import { fail, ok, type Result } from './result';

declare const slugBrand: unique symbol;

/** A URL-safe name: lowercase letters and digits joined by single hyphens. */
export type Slug = string & { readonly [slugBrand]: true };

const MAXIMUM_LENGTH = 80;

/** Letters that Unicode does not split into a plain letter and a mark. */
const SPELLINGS: Record<string, string> = {
  ø: 'o',
  ł: 'l',
  đ: 'd',
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
};

export function slugFromName(name: string): Result<Slug> {
  const slug = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[øłđßæœ]/g, (letter) => SPELLINGS[letter] ?? letter)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-/, '')
    .slice(0, MAXIMUM_LENGTH)
    .replace(/-$/, '');
  return slug ? ok(slug as Slug) : fail(`"${name}" has no letters or numbers to make a slug from`);
}

/** A second or later slug for the same name. */
export function withNumber(slug: Slug, number: number): Slug {
  const suffix = `-${number}`;
  const base = slug.slice(0, MAXIMUM_LENGTH - suffix.length).replace(/-$/, '');
  return `${base}${suffix}` as Slug;
}

/** The slug already chosen, or else one made from the name. */
export function givenSlugOr(given: string | undefined, name: string): Result<Slug> {
  return given === undefined ? slugFromName(name) : parseSlug(given);
}

export function parseSlug(input: string): Result<Slug> {
  return input.length <= MAXIMUM_LENGTH && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(input)
    ? ok(input as Slug)
    : fail(`"${input}" is not a valid slug`);
}
