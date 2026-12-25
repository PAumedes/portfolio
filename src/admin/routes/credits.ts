/** The credits of a series: rows of a role and a name, saved together. */
import type { PeopleRepository } from '../../data/people';
import type { SeriesRepository } from '../../data/series';
import { resolveCredits } from '../../domain/credit-rows';
import { moved } from '../../domain/move';
import type { Admin } from '../app';
import { formOf } from '../request';
import { WORDS } from '../words';
import { editorAnswers, type EditorServices } from './editor';

export interface CreditServices extends EditorServices {
  readonly series: Pick<SeriesRepository, 'findById' | 'saveCredits'>;
  readonly people: Pick<PeopleRepository, 'list'>;
}

export function addCreditPages(admin: Admin, services: CreditServices): void {
  const { series, people } = services;
  const editor = editorAnswers(services);

  admin.post('/admin/series/:id{[0-9]+}/credits', async (c) => {
    const found = await editor.find(c);
    if (!found) return c.notFound();
    const values = withAction(await formOf(c));
    const names = values.getAll('name');
    const rows = values.getAll('role').map((role, row) => ({ role, name: names[row] ?? '' }));
    const resolved = resolveCredits(rows, await people.list());
    const refuse = (errors: Record<string, string>) =>
      editor.refuse(c, found, 'credits', { values, errors });
    if (!resolved.ok) {
      return refuse({ [`credit:${resolved.row}`]: WORDS.errors.credit[resolved.problem] });
    }
    const written = await series.saveCredits(found.id, resolved);
    if (!written.ok) throw new Error(written.error);
    return editor.saved(c, found.id, 'credits');
  });
}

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
