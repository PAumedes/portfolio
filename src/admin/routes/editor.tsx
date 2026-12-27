/** What every change to one series shares: finding it, and answering with its editor. */
import type { PeopleRepository } from '../../data/people';
import type { StoredSeries } from '../../data/rows';
import type { SeriesRepository } from '../../data/series';
import { rackWith } from '../../domain/rack';
import type { Refused } from '../fields';
import { Editor, type EditorState } from '../pages/editor/editor';
import { savedAt, redirect, show } from '../respond';
import type { AdminAssets, AdminContext } from '../view';

export interface EditorServices {
  readonly series: Pick<SeriesRepository, 'findById' | 'listAll'>;
  readonly people: Pick<PeopleRepository, 'list'>;
  readonly assets: AdminAssets;
}

export function editorAnswers({ series, people, assets }: EditorServices) {
  /** The series named by the `id` of the address, or null. */
  const find = (c: AdminContext) => series.findById(Number(c.req.param('id')));

  const render = async (c: AdminContext, found: StoredSeries, refused?: EditorState['refused']) => {
    c.set('framesPreview', true);
    const names = (await people.list()).map(({ name }) => name);
    const state = {
      series: found,
      rack: rackWith(await series.listAll(), found),
      names,
      saved: c.req.query('saved'),
      ...(refused && { refused }),
    };
    return show(
      c,
      assets,
      found.title.en,
      (view) => <Editor view={view} state={state} />,
      refused ? 422 : 200,
    );
  };

  return {
    find,
    render,
    /** The editor with a refused form, which keeps what was typed. */
    refuse: (c: AdminContext, found: StoredSeries, section: string, refused: Refused) =>
      render(c, found, { section, refused }),
    /** Back to the section that was saved. */
    saved: (c: AdminContext, id: number, section: string) =>
      redirect(c, savedAt(`/admin/series/${id}`, section)),
  };
}
