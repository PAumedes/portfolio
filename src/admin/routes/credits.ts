/** The credits of a series: rows of a name and its roles, saved together. */
import type { PeopleRepository } from '../../data/people';
import type { SeriesRepository } from '../../data/series';
import { resolveCredits, type CreditRow } from '../../domain/credit-rows';
import { moved } from '../../domain/move';
import type { Admin } from '../app';
import { formOf } from '../request';
import { WORDS } from '../words';
import { editorAnswers, type EditorServices } from './editor';

export interface CreditServices extends EditorServices {
  readonly series: EditorServices['series'] & Pick<SeriesRepository, 'saveCredits'>;
  readonly people: Pick<PeopleRepository, 'list'>;
}

export function addCreditPages(admin: Admin, services: CreditServices): void {
  const { series, people } = services;
  const editor = editorAnswers(services);

  admin.post('/admin/series/:id{[0-9]+}/credits', async (c) => {
    const found = await editor.find(c);
    if (!found) return c.notFound();
    const values = withAction(await formOf(c));
    const rows = rowsOf(values);
    const refuse = (errors: Record<string, string>) =>
      editor.refuse(c, found, 'credits', { values, errors });
    /** Saves the rows with the people there are now; answers only when they are refused. */
    const save = async () => {
      const resolved = resolveCredits(rows, await people.list());
      if (!resolved.ok) {
        const errors = { [`credit:${resolved.row}`]: WORDS.errors.credit[resolved.problem] };
        return { refused: errors };
      }
      return { written: await series.saveCredits(found.id, resolved) };
    };
    let done = await save();
    // A save made at the same moment may have added the same new person: look again, once.
    if (done.written && !done.written.ok) done = await save();
    if (done.refused) return refuse(done.refused);
    if (!done.written.ok) throw new Error(done.written.error);
    return editor.saved(c, found.id, 'credits');
  });
}

/**
 * The rows of a credits form. Each sends its number, which its ticked roles are named after. A
 * form that sends no roles so named is refused for every name in it, and so changes nothing.
 */
function rowsOf(values: URLSearchParams): CreditRow[] {
  const numbers = values.getAll('row');
  return values.getAll('name').map((name, at) => ({
    name,
    roles: values.getAll(`roles-${numbers[at] ?? at}`),
  }));
}

/** The form after the button pressed: a row moved or taken out, or none, numbered in order. */
function withAction(values: URLSearchParams): URLSearchParams {
  const [action, at] = (values.get('action') ?? '').split(':');
  const rows = rowsOf(values);
  const row = rows[Number(at)];
  let result = rows;
  if (row && action === 'remove') result = rows.filter((one) => one !== row);
  if (row && (action === 'up' || action === 'down')) {
    result = moved(rows, row, action === 'up' ? -1 : 1);
  }
  const kept = new URLSearchParams();
  for (const [number, { name, roles }] of result.entries()) {
    kept.append('row', String(number));
    kept.append('name', name);
    for (const role of roles) kept.append(`roles-${number}`, role);
  }
  return kept;
}
