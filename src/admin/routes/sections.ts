/** The sections of the editor that are the series itself: details, look, and publishing. */
import type { StoredSeries } from '../../data/rows';
import type { SeriesRepository } from '../../data/series';
import { parseColour } from '../../domain/colour';
import { MOST_CHARACTERS } from '../../domain/limits';
import {
  createSeries,
  LAYOUTS,
  MAXIMUM_FEATHER,
  type Series,
  type SeriesInput,
} from '../../domain/series';
import { parseSlug, slugFromName } from '../../domain/slug';
import type { Admin } from '../app';
import { checkLengths } from '../lengths';
import { readPaper } from '../paper-fields';
import { formOf } from '../request';
import { WORDS } from '../words';
import { editorAnswers, type EditorServices } from './editor';
import { isCategory, titlesOf } from './titles';

export interface SectionServices extends EditorServices {
  readonly series: EditorServices['series'] & Pick<SeriesRepository, 'update' | 'appendToRack'>;
}

/** A change to a series: what to write, or what is wrong with which fields. */
type Change =
  | { readonly changes: Partial<SeriesInput> }
  | { readonly errors: Readonly<Record<string, string>> };

function detailsChange(values: URLSearchParams): Change {
  const { title, errors } = titlesOf(values);
  const category = values.get('category') ?? '';
  if (!isCategory(category)) errors.category = WORDS.errors.choice;
  const typed = values.get('slug')?.trim() ?? '';
  const slug = typed ? parseSlug(typed) : slugFromName(title.es);
  if (!slug.ok && (typed || !errors.title_es)) errors.slug = WORDS.errors.slug;
  // A post without the field leaves what is stored; an empty field clears it.
  const publication = values.get('publication')?.trim();
  checkLengths(errors, MOST_CHARACTERS.publication, { publication: publication ?? '' });
  if (!slug.ok || Object.keys(errors).length > 0) return { errors };
  const kept = publication === undefined ? {} : { publication };
  return { changes: { title, category, slug: slug.value, ...kept } };
}

function lookChange(values: URLSearchParams): Change {
  const errors: Record<string, string> = {};
  const layout = values.get('layout') ?? '';
  if (!(LAYOUTS as readonly string[]).includes(layout)) errors.layout = WORDS.errors.choice;
  const paper = readPaper(values);
  if (!paper.ok) errors[paper.field] = paper.error;
  const ink = parseColour(values.get('ink') ?? '');
  if (!ink.ok) errors.ink = WORDS.errors.colour;
  const typed = values.get('feather')?.trim() ?? '';
  const feather = Number(typed);
  if (!/^\d+$/.test(typed) || feather > MAXIMUM_FEATHER) errors.feather = WORDS.errors.feather;
  if (!paper.ok || !ink.ok || Object.keys(errors).length > 0) return { errors };
  return { changes: { layout, paper: paper.value, ink: ink.value, feather } };
}

/**
 * Writes `changes` to a series, which its rules must allow. What is not changed is not written,
 * so that a save made since the series was read stays.
 */
export const writerOf =
  (series: Pick<SeriesRepository, 'update'>) =>
  (found: StoredSeries, changes: Partial<SeriesInput>) => {
    const made = createSeries({ ...found, ...changes });
    if (!made.ok) throw new Error(made.error);
    const written = Object.keys(changes).map((key) => [key, made.value[key as keyof Series]]);
    return series.update(found.id, Object.fromEntries(written) as Partial<Series>);
  };

export function addSectionPages(admin: Admin, services: SectionServices): void {
  const { series } = services;
  const editor = editorAnswers(services);
  const path = '/admin/series/:id{[0-9]+}';

  const write = writerOf(series);

  admin.get(path, async (c) => {
    const found = await editor.find(c);
    return found ? editor.render(c, found) : c.notFound();
  });

  for (const [section, read] of [
    ['details', detailsChange],
    ['look', lookChange],
  ] as const) {
    admin.post(`${path}/${section}`, async (c) => {
      const found = await editor.find(c);
      if (!found) return c.notFound();
      const values = await formOf(c);
      const change = read(values);
      const refuse = (errors: Readonly<Record<string, string>>) =>
        editor.refuse(c, found, section, { values, errors });
      if ('errors' in change) return refuse(change.errors);
      const written = await write(found, change.changes);
      // The one thing the database can refuse of a series is an address that is taken.
      return written.ok
        ? editor.saved(c, found.id, section)
        : refuse({ slug: WORDS.errors.slugTaken });
    });
  }

  for (const published of [true, false]) {
    admin.post(`${path}/${published ? 'publish' : 'unpublish'}`, async (c) => {
      const found = await editor.find(c);
      if (!found) return c.notFound();
      const values = await formOf(c);
      if (published && found.photos.length === 0) {
        const errors = { publish: WORDS.errors.publishNeedsPhoto };
        return editor.refuse(c, found, 'publish', { values, errors });
      }
      const written = await write(found, { published });
      if (!written.ok) throw new Error(written.error);
      if (published && values.has('home')) await series.appendToRack(found.id);
      return editor.saved(c, found.id, 'publish');
    });
  }
}
