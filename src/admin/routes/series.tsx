/** The series: their list, a new one and their end; the sections of the editor are apart. */
import type { SeriesRepository } from '../../data/series';
import type { PhotoStore } from '../../media/photo-store';
import { parseColour } from '../../domain/colour';
import { flatPaper } from '../../domain/paper';
import { moved } from '../../domain/move';
import { createSeries } from '../../domain/series';
import { slugFromName, withNumber } from '../../domain/slug';
import type { Admin } from '../app';
import { deleteFiles } from '../delete-files';
import { Form, type Refused } from '../fields';
import { DeleteSeries } from '../pages/delete-series';
import { NewSeries } from '../pages/new-series';
import { SeriesList } from '../pages/series-list';
import { formOf, stepOf } from '../request';
import { ordered, redirect, show } from '../respond';
import type { AdminAssets, AdminContext } from '../view';
import { WORDS } from '../words';
import { addCreditPages, type CreditServices } from './credits';
import { addSectionPages, type SectionServices } from './sections';
import { isCategory, titlesOf } from './titles';

export interface SeriesServices extends SectionServices, CreditServices {
  readonly series: SectionServices['series'] &
    CreditServices['series'] &
    Pick<SeriesRepository, 'listAll' | 'create' | 'delete' | 'reorder'>;
  readonly store: Pick<PhotoStore, 'delete'>;
  readonly assets: AdminAssets;
}

export function addSeriesPages(admin: Admin, services: SeriesServices): void {
  addList(admin, services);
  addNew(admin, services);
  addSectionPages(admin, services);
  addCreditPages(admin, services);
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
    if (!isCategory(category)) errors.category = WORDS.errors.choice;
    const refuse = () => page(c, { values, errors });
    if (Object.keys(errors).length > 0) return refuse();

    const create = async () => {
      const made = createSeries({
        slug: await freeSlug(series, title.es),
        title,
        category,
        paper: flatPaper(colourOf(NEUTRAL.paper)),
        ink: colourOf(NEUTRAL.ink),
        layout: 'single',
      });
      if (!made.ok) throw new Error(made.error);
      return series.create(made.value);
    };
    let id = await create();
    // Another made at the same moment may have taken the address: once more, with the next.
    if (!id.ok) id = await create();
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
