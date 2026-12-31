/**
 * The editor of a series and its one save. All of it is saved or none: every field is read
 * first, and the write itself asks whether the series is still as it was read.
 */
import type { PeopleRepository } from '../../data/people';
import type { StoredPerson, StoredSeries } from '../../data/rows';
import type { SeriesRepository, SeriesWrite } from '../../data/series';
import { resolveCredits, type NewCredits } from '../../domain/credit-rows';
import { readDraft, type DraftProblem, type Edit } from '../../domain/draft';
import { markOf, movedSince } from '../../domain/mark';
import { rackWith } from '../../domain/rack';
import { createSeries } from '../../domain/series';
import type { Admin } from '../app';
import { draftAction } from '../draft-actions';
import { drafted } from '../drafted';
import { Editor, type EditorState, type Notice } from '../pages/editor/editor';
import { formOf } from '../request';
import { redirect, show } from '../respond';
import type { AdminAssets, AdminContext } from '../view';
import { WORDS } from '../words';

export interface EditorServices {
  readonly series: Pick<SeriesRepository, 'findById' | 'listAll' | 'revision' | 'saveEdit'>;
  readonly people: Pick<PeopleRepository, 'list'>;
  readonly assets: AdminAssets;
}

type Errors = Record<string, string>;

const STATUS = { refused: 422, changed: 409, failed: 500, draft: 200 } as const;

/** How often a save reads again after something moved under it. */
const ATTEMPTS = 3;

export function addEditorPages(admin: Admin, services: EditorServices): void {
  const { series, people, assets } = services;
  const path = '/admin/series/:id{[0-9]+}';

  /** The editor, with what is typed in place of what is stored. */
  const render = async (
    c: AdminContext,
    found: StoredSeries,
    typed: { values: URLSearchParams; errors?: Errors; notice: Notice } | null,
    mark = markOf(found),
  ) => {
    c.set('framesPreview', true);
    const known = await people.list();
    const shown = typed ? drafted(found, readDraft(found, typed.values).edit, known) : found;
    const state: EditorState = {
      series: found,
      drafted: shown,
      rack: rackWith(await series.listAll(), found),
      names: known.map(({ name }) => name),
      saved: c.req.query('saved'),
      typed: typed && { values: typed.values, errors: typed.errors ?? {} },
      notice: typed?.notice ?? null,
      mark,
    };
    return show(
      c,
      assets,
      found.title.en,
      (view) => <Editor view={view} state={state} />,
      typed ? STATUS[typed.notice] : 200,
      { bare: true },
    );
  };

  const save = async (c: AdminContext, values: URLSearchParams) => {
    const id = Number(c.req.param('id'));
    const mark = values.get('mark') ?? '';
    let found: StoredSeries | null = null;
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      // Before the series: whatever changes after this is refused by the write.
      const revision = await series.revision(id);
      found = await series.findById(id);
      if (revision === null || !found) return c.notFound();
      const read = readSave(found, values, await people.list());
      if ('errors' in read) {
        const refused = { values, errors: read.errors, notice: 'refused' as const };
        // The mark stays, so that what changed elsewhere is still told of later.
        return render(c, found, refused, mark);
      }
      if (Object.keys(read.write).length > 0 && movedSince(mark, found, writing(read.write))) break;
      let done;
      try {
        done = await series.saveEdit(id, revision, read.write);
      } catch (error) {
        // The page comes back with what was typed: a plain error page would lose it.
        console.error(error);
        return render(c, found, { values, notice: 'failed' }, mark);
      }
      if (done === 'saved') return redirect(c, `/admin/series/${id}?saved=series`);
      if (done === 'slugTaken') {
        const errors = { slug: WORDS.errors.slugTaken };
        return render(c, found, { values, errors, notice: 'refused' }, mark);
      }
    }
    // With the mark of what is stored now, so that saving again writes what is typed.
    return found ? render(c, found, { values, notice: 'changed' }) : c.notFound();
  };

  admin.get(path, async (c) => {
    const found = await series.findById(Number(c.req.param('id')));
    return found ? render(c, found, null) : c.notFound();
  });

  admin.post(path, async (c) => {
    const values = await formOf(c);
    const changed = draftAction(values);
    if (!changed) return save(c, values);
    const found = await series.findById(Number(c.req.param('id')));
    if (!found) return c.notFound();
    return render(c, found, { values: changed, notice: 'draft' }, values.get('mark') ?? '');
  });
}

/** What of a write the mark does not wholly hold. */
const writing = ({ series: columns = {}, order }: SeriesWrite) => ({
  look: ['paper', 'ink', 'layout', 'feather'].some((column) => column in columns),
  order: order !== undefined,
});

function wordsFor(problem: DraftProblem): string {
  const words = WORDS.errors;
  switch (problem.kind) {
    case 'tooLong':
      return words.tooLong(problem.most, problem.length);
    case 'credit':
      return words.credit[problem.credit];
    default:
      return words[problem.kind];
  }
}

/** What a form asks to be written, or what is wrong with which fields. */
function readSave(
  found: StoredSeries,
  values: URLSearchParams,
  people: readonly StoredPerson[],
): { write: SeriesWrite } | { errors: Errors } {
  const { edit, problems } = readDraft(found, values);
  const errors: Errors = Object.fromEntries(
    problems.map((problem) => [problem.field, wordsFor(problem)]),
  );
  const action = values.get('action');
  if (action === 'publish' && found.photos.length === 0) {
    errors.publish = WORDS.errors.publishNeedsPhoto;
  }
  let credits: NewCredits | undefined;
  if (edit.rows) {
    const resolved = resolveCredits(edit.rows, people);
    if (resolved.ok) credits = { newPeople: resolved.newPeople, credits: resolved.credits };
    else errors[`credit:${resolved.row}`] = WORDS.errors.credit[resolved.problem];
  }
  if (Object.keys(errors).length > 0) return { errors };
  return { write: writeOf(found, edit, action, credits) };
}

function writeOf(
  found: StoredSeries,
  edit: Edit,
  action: string | null,
  credits: NewCredits | undefined,
): SeriesWrite {
  const published = action === 'publish' ? true : action === 'unpublish' ? false : found.published;
  const columns = { ...edit.series, ...(published !== found.published && { published }) };
  // What is written has to leave a series that its rules allow.
  const made = createSeries({ ...found, ...columns });
  if (!made.ok) throw new Error(made.error);
  const { onHome, order, openings, onPhone } = edit;
  return {
    ...(Object.keys(columns).length > 0 && { series: columns }),
    ...(onHome !== undefined && { onHome }),
    ...(order && { order }),
    ...(openings && { openings }),
    ...(onPhone !== undefined && { onPhone }),
    ...(credits && { credits }),
  };
}
