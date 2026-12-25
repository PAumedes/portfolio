/** The series: their list, a new one, and each section of the editor but the photos. */
import type { PeopleRepository } from '../../data/people';
import type { StoredSeries } from '../../data/rows';
import type { SeriesRepository } from '../../data/series';
import type { PhotoStore } from '../../media/photo-store';
import { parseColour } from '../../domain/colour';
import { resolveCredits } from '../../domain/credit-rows';
import { flatPaper } from '../../domain/paper';
import { moved, type Step } from '../../domain/move';
import {
  CATEGORIES,
  createSeries,
  LAYOUTS,
  MAXIMUM_FEATHER,
  type SeriesInput,
} from '../../domain/series';
import { parseSlug, slugFromName, withNumber } from '../../domain/slug';
import type { Admin } from '../app';
import { Form, type Refused } from '../fields';
import { DeleteSeries } from '../pages/delete-series';
import { NewSeries } from '../pages/new-series';
import { SeriesList } from '../pages/series-list';
import { readPaper } from '../paper-fields';
import { formOf } from '../request';
import { ordered, redirect, show } from '../respond';
import type { AdminAssets, AdminContext } from '../view';
import { WORDS } from '../words';
import { editorAnswers, type EditorServices } from './editor';

export interface SeriesServices extends EditorServices {
  readonly series: Pick<
    SeriesRepository,
    'listAll' | 'findById' | 'create' | 'update' | 'delete' | 'reorder' | 'saveCredits'
  >;
  readonly people: Pick<PeopleRepository, 'list'>;
  readonly store: Pick<PhotoStore, 'delete'>;
  readonly assets: AdminAssets;
}

export const stepOf = (form: URLSearchParams): Step => (form.get('by') === '-1' ? -1 : 1);

export function addSeriesPages(admin: Admin, services: SeriesServices): void {
  addList(admin, services);
  addNew(admin, services);
  addEditor(admin, services);
  addDeletion(admin, services);
}

function addList(admin: Admin, { series, assets }: SeriesServices): void {
  const list = async (c: AdminContext, status: 200 | 422 = 200) => {
    const all = await series.listAll();
    const saved = c.req.query('saved');
    return show(
      c,
      assets,
      WORDS.list.heading,
      (view) => <SeriesList view={view} all={all} saved={saved} refused={status === 422} />,
      status,
    );
  };

  const reorder = async (c: AdminContext, ids: readonly number[]) => {
    const done = await series.reorder(ids);
    return ordered(c, done.ok, '/admin?saved=order', () => list(c, 422));
  };

  admin.get('/admin', (c) => list(c));

  admin.post('/admin/series/move', async (c) => {
    const form = await formOf(c);
    const ids = (await series.listAll()).map(({ id }) => id);
    return reorder(c, moved(ids, Number(form.get('id')), stepOf(form)));
  });

  admin.post('/admin/series/order', async (c) =>
    reorder(c, (await formOf(c)).getAll('ids').map(Number)),
  );
}

/** White paper and near-black ink, until the look is chosen from the photos. */
const NEUTRAL = { paper: '#ffffff', ink: '#14110f' };

/** The titles of a form, with what is wrong with each. */
function titlesOf(values: URLSearchParams) {
  const title = {
    es: values.get('title_es')?.trim() ?? '',
    en: values.get('title_en')?.trim() ?? '',
  };
  const errors: Record<string, string> = {};
  if (!title.es) errors.title_es = WORDS.errors.title;
  else if (!slugFromName(title.es).ok) errors.title_es = WORDS.errors.unsluggable;
  if (!title.en) errors.title_en = WORDS.errors.title;
  return { title, errors };
}

const isOneOf = (choices: readonly string[], value: string) => choices.includes(value);

function addNew(admin: Admin, { series, assets }: SeriesServices): void {
  const page = (c: AdminContext, refused: Refused | null) =>
    show(
      c,
      assets,
      WORDS.create.heading,
      () => <NewSeries form={new Form('new', refused)} />,
      refused ? 422 : 200,
    );

  admin.get('/admin/series/new', (c) => page(c, null));

  admin.post('/admin/series/new', async (c) => {
    const values = await formOf(c);
    const { title, errors } = titlesOf(values);
    const category = values.get('category') ?? '';
    if (!isOneOf(CATEGORIES, category)) errors.category = WORDS.errors.choice;
    const refuse = () => page(c, { values, errors });
    if (Object.keys(errors).length > 0) return refuse();

    const made = createSeries({
      slug: await freeSlug(series, title.es),
      title,
      category,
      paper: flatPaper(colourOf(NEUTRAL.paper)),
      ink: colourOf(NEUTRAL.ink),
      layout: 'single',
    });
    if (!made.ok) throw new Error(made.error);
    const id = await series.create(made.value);
    if (!id.ok) throw new Error(id.error);
    return redirect(c, `/admin/series/${id.value}`);
  });
}

function colourOf(hex: string) {
  const colour = parseColour(hex);
  if (!colour.ok) throw new Error(colour.error);
  return colour.value;
}

/** The address made from a title, with a number after it while another series has it. */
async function freeSlug(series: Pick<SeriesRepository, 'listAll'>, title: string): Promise<string> {
  const plain = slugFromName(title);
  if (!plain.ok) throw new Error(plain.error);
  const taken = new Set((await series.listAll()).map(({ slug }) => slug));
  let slug = plain.value;
  for (let number = 2; taken.has(slug); number++) slug = withNumber(plain.value, number);
  return slug;
}

/** A change to a series: what to write, or what is wrong with which fields. */
type Change =
  | { readonly changes: Partial<SeriesInput> }
  | { readonly errors: Readonly<Record<string, string>> };

function detailsChange(values: URLSearchParams): Change {
  const { title, errors } = titlesOf(values);
  const category = values.get('category') ?? '';
  if (!isOneOf(CATEGORIES, category)) errors.category = WORDS.errors.choice;
  const typed = values.get('slug')?.trim() ?? '';
  const slug = typed ? parseSlug(typed) : slugFromName(title.es);
  if (!slug.ok && (typed || !errors.title_es)) errors.slug = WORDS.errors.slug;
  if (!slug.ok || Object.keys(errors).length > 0) return { errors };
  const publication = values.get('publication');
  return { changes: { title, category, slug: slug.value, publication } };
}

function lookChange(values: URLSearchParams): Change {
  const errors: Record<string, string> = {};
  const layout = values.get('layout') ?? '';
  if (!isOneOf(LAYOUTS, layout)) errors.layout = WORDS.errors.choice;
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

function addEditor(admin: Admin, services: SeriesServices): void {
  const { series } = services;
  const editor = editorAnswers(services);
  const path = '/admin/series/:id{[0-9]+}';

  /** Writes the series with `changes`, which the rules of a series must allow. */
  const write = async (found: StoredSeries, changes: Partial<SeriesInput>) => {
    const made = createSeries({ ...found, ...changes });
    if (!made.ok) throw new Error(made.error);
    return series.update(found.id, made.value);
  };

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

  admin.post(`${path}/credits`, async (c) => {
    const found = await editor.find(c);
    if (!found) return c.notFound();
    const values = withAction(await formOf(c));
    const names = values.getAll('name');
    const rows = values.getAll('role').map((role, row) => ({ role, name: names[row] ?? '' }));
    const resolved = resolveCredits(rows, await knownPeople(services));
    const refuse = (errors: Record<string, string>) =>
      editor.refuse(c, found, 'credits', { values, errors });
    if (!resolved.ok) {
      return refuse({ [`credit:${resolved.row}`]: WORDS.errors.credit[resolved.problem] });
    }
    const written = await series.saveCredits(found.id, resolved);
    if (!written.ok) throw new Error(written.error);
    return editor.saved(c, found.id, 'credits');
  });

  for (const published of [true, false]) {
    admin.post(`${path}/${published ? 'publish' : 'unpublish'}`, async (c) => {
      const found = await editor.find(c);
      if (!found) return c.notFound();
      if (published && found.photos.length === 0) {
        const errors = { publish: WORDS.errors.publishNeedsPhoto };
        return editor.refuse(c, found, 'publish', { values: new URLSearchParams(), errors });
      }
      const written = await write(found, { published });
      if (!written.ok) throw new Error(written.error);
      return editor.saved(c, found.id, 'publish');
    });
  }
}

const knownPeople = async ({ people }: SeriesServices) => people.list();

/** The rows of a credits form after the button pressed: one moved or taken out, or none. */
function withAction(values: URLSearchParams): URLSearchParams {
  const [action, at] = (values.get('action') ?? '').split(':');
  const names = values.getAll('name');
  const roles = values.getAll('role');
  const rows = names.map((name, row) => ({ name, role: roles[row] ?? '' }));
  const row = rows[Number(at)];
  let result = rows;
  if (row && action === 'remove') result = rows.filter((one) => one !== row);
  if (row && (action === 'up' || action === 'down')) {
    result = moved(rows, row, action === 'up' ? -1 : 1);
  }
  const kept = new URLSearchParams();
  for (const one of result) {
    kept.append('role', one.role);
    kept.append('name', one.name);
  }
  return kept;
}

function addDeletion(admin: Admin, { series, store, assets }: SeriesServices): void {
  const path = '/admin/series/:id{[0-9]+}/delete';

  admin.get(path, async (c) => {
    const found = await series.findById(Number(c.req.param('id')));
    if (!found) return c.notFound();
    return show(c, assets, WORDS.remove.link, () => <DeleteSeries series={found} />);
  });

  admin.post(path, async (c) => {
    await formOf(c);
    // The database first: a file left over is swept away, a row without its file is not.
    const keys = await series.delete(Number(c.req.param('id')));
    if (!keys.ok) return c.notFound();
    await deleteFiles(store, keys.value);
    return redirect(c, '/admin?saved=deleted');
  });
}

/** Removes what it can. What it cannot, the daily sweep finds. */
export async function deleteFiles(
  store: Pick<PhotoStore, 'delete'>,
  keys: readonly string[],
): Promise<void> {
  for (const key of keys) {
    try {
      await store.delete(key);
    } catch (error) {
      console.error(error);
    }
  }
}
