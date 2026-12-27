/** Which series the rack of the home page holds, and in what order. */
import type { SeriesRepository } from '../../data/series';
import { moved } from '../../domain/move';
import type { Admin } from '../app';
import { HomePage } from '../pages/home-page';
import { formOf, stepOf } from '../request';
import { ordered, show } from '../respond';
import type { AdminAssets, AdminContext } from '../view';
import { WORDS } from '../words';

export interface HomeServices {
  readonly series: Pick<SeriesRepository, 'listAll' | 'setRack'>;
  readonly assets: AdminAssets;
}

/** The series of the rack, in its order, drafts included. */
export const rackOf = <T extends { readonly homePosition: number | null }>(
  all: readonly T[],
): T[] =>
  all
    .filter(({ homePosition }) => homePosition !== null)
    .toSorted((a, b) => (a.homePosition ?? 0) - (b.homePosition ?? 0));

export function addHomePages(admin: Admin, { series, assets }: HomeServices): void {
  /** Every series, and those of the rack in its order. */
  const read = async () => {
    const all = await series.listAll();
    return { all, rack: rackOf(all) };
  };

  const page = async (c: AdminContext, status: 200 | 422 = 200) => {
    const { all, rack } = await read();
    const others = all.filter(({ homePosition }) => homePosition === null);
    const saved = c.req.query('saved');
    return show(
      c,
      assets,
      WORDS.homePage,
      (view) => (
        <HomePage view={view} rack={rack} others={others} saved={saved} refused={status === 422} />
      ),
      status,
    );
  };

  const set = async (c: AdminContext, ids: readonly number[]) => {
    const done = await series.setRack(ids);
    return ordered(c, done.ok, '/admin/home?saved=rack', () => page(c, 422));
  };

  /** The rack as it is to be after the change that a form asks for. */
  const change = (
    action: string,
    next: (rack: readonly number[], form: URLSearchParams) => readonly number[],
  ) => {
    admin.post(`/admin/home/${action}`, async (c) => {
      const form = await formOf(c);
      const ids = (await read()).rack.map(({ id }) => id);
      return set(c, next(ids, form));
    });
  };

  admin.get('/admin/home', (c) => page(c));
  change('move', (rack, form) => moved(rack, Number(form.get('id')), stepOf(form)));
  change('remove', (rack, form) => rack.filter((id) => id !== Number(form.get('id'))));
  change('add', (rack, form) => {
    const id = Number(form.get('id'));
    return rack.includes(id) ? rack : [...rack, id];
  });
  change('order', (_rack, form) => form.getAll('ids').map(Number));
}
