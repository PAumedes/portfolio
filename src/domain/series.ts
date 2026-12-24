import { parseChoice } from './choice';
import type { Colour } from './colour';
import type { Paper } from './paper';
import { fail, ok, type Result } from './result';
import { parseSlug, slugFromName, type Slug } from './slug';
import { isComplete, optionalText, trimText, type LocalisedText } from './text';

export const CATEGORIES = ['beauty', 'test', 'editorial'] as const;
export const LAYOUTS = ['cover', 'single', 'pair', 'framed'] as const;

export type Category = (typeof CATEGORIES)[number];
export type Layout = (typeof LAYOUTS)[number];

export interface Series {
  readonly slug: Slug;
  readonly title: LocalisedText;
  readonly category: Category;
  readonly publication: string | null;
  readonly paper: Paper;
  readonly ink: Colour;
  readonly layout: Layout;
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
  readonly homePosition?: number | null;
  readonly published?: boolean;
}

export function createSeries(input: SeriesInput): Result<Series> {
  const title = trimText(input.title);
  if (!isComplete(title)) return fail('A series needs a title in Spanish and in English');

  const slug = input.slug === undefined ? slugFromName(title.es) : parseSlug(input.slug);
  if (!slug.ok) return slug;
  const category = parseChoice(CATEGORIES, input.category, 'category');
  if (!category.ok) return category;
  const layout = parseChoice(LAYOUTS, input.layout, 'layout');
  if (!layout.ok) return layout;

  const homePosition = input.homePosition ?? null;
  if (homePosition !== null && !(Number.isInteger(homePosition) && homePosition >= 0)) {
    return fail('A home position is a whole number from 0');
  }

  return ok({
    slug: slug.value,
    title,
    category: category.value,
    publication: optionalText(input.publication),
    paper: input.paper,
    ink: input.ink,
    layout: layout.value,
    homePosition,
    published: input.published ?? false,
  });
}
