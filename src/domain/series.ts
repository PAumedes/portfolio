import { parseChoice } from './choice';
import type { Colour } from './colour';
import { isCount } from './number';
import type { Paper } from './paper';
import { fail, ok, type Result } from './result';
import { givenSlugOr, type Slug } from './slug';
import { isComplete, optionalText, trimText, type LocalisedText } from './text';

export const CATEGORIES = ['beauty', 'test', 'editorial'] as const;
export const LAYOUTS = ['cover', 'single', 'pair', 'framed'] as const;

export type Category = (typeof CATEGORIES)[number];
export type Layout = (typeof LAYOUTS)[number];

export const DEFAULT_FEATHER = 8;
export const MAXIMUM_FEATHER = 30;

export interface Series {
  readonly slug: Slug;
  readonly title: LocalisedText;
  readonly category: Category;
  readonly publication: string | null;
  readonly paper: Paper;
  readonly ink: Colour;
  readonly layout: Layout;
  /** How much of a `single` photo's width fades into the paper at each side, in percent. */
  readonly feather: number;
  /** Place in the home page rack; null keeps the series out of it. */
  readonly homePosition: number | null;
  readonly published: boolean;
}

export interface SeriesInput {
  /** Made from the Spanish title when absent. */
  readonly slug?: string;
  readonly title: LocalisedText;
  readonly category: string;
  readonly publication?: string | null;
  readonly paper: Paper;
  readonly ink: Colour;
  readonly layout: string;
  readonly feather?: number;
  readonly homePosition?: number | null;
  readonly published?: boolean;
}

export function createSeries(input: SeriesInput): Result<Series> {
  const title = trimText(input.title);
  if (!isComplete(title)) return fail('A series needs a title in Spanish and in English');

  const slug = givenSlugOr(input.slug, title.es);
  if (!slug.ok) return slug;
  const category = parseChoice(CATEGORIES, input.category, 'category');
  if (!category.ok) return category;
  const layout = parseChoice(LAYOUTS, input.layout, 'layout');
  if (!layout.ok) return layout;

  const homePosition = input.homePosition ?? null;
  if (homePosition !== null && !isCount(homePosition)) {
    return fail('A home position is a whole number from 0');
  }

  const feather = input.feather ?? DEFAULT_FEATHER;
  if (!isCount(feather) || feather > MAXIMUM_FEATHER) {
    return fail(`A feather is a whole percentage from 0 to ${MAXIMUM_FEATHER}`);
  }

  return ok({
    slug: slug.value,
    title,
    category: category.value,
    publication: optionalText(input.publication),
    paper: input.paper,
    ink: input.ink,
    layout: layout.value,
    feather,
    homePosition,
    published: input.published ?? false,
  });
}

/** The series after `slug` in `all`, wrapping to the first; null when there is no other. */
export function followingSeries<T extends { readonly slug: string }>(
  all: readonly T[],
  slug: string,
): T | null {
  const after = all[(all.findIndex((series) => series.slug === slug) + 1) % all.length];
  return after && after.slug !== slug ? after : null;
}
