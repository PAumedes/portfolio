/**
 * The buttons of the editor that change what is typed and save nothing: a person added, moved or
 * taken out, and a photo moved. The script does the same on the page.
 */
import { typedRows } from '../domain/draft';
import { moved } from '../domain/move';

/** The form with these rows of credits, numbered in order. */
function withRows(values: URLSearchParams, rows: ReturnType<typeof typedRows>): URLSearchParams {
  const kept = new URLSearchParams(
    [...values].filter(([name]) => !/^(row|name|roles-\d+)$/.test(name)),
  );
  for (const [number, { name, roles }] of rows.entries()) {
    kept.append('row', String(number));
    kept.append('name', name);
    for (const role of roles) kept.append(`roles-${number}`, role);
  }
  return kept;
}

function onRows(values: URLSearchParams, action: string, at: number): URLSearchParams {
  const rows = typedRows(values);
  if (action === 'add') return withRows(values, [...rows, { name: '', roles: [] }]);
  const row = rows[at];
  if (!row) return values;
  const result =
    action === 'remove'
      ? rows.filter((one) => one !== row)
      : moved(rows, row, action === 'up' ? -1 : 1);
  return withRows(values, result);
}

function onPhotos(values: URLSearchParams, action: string, id: string): URLSearchParams {
  const order = moved(values.getAll('photo'), id, action === 'earlier' ? -1 : 1);
  const kept = new URLSearchParams([...values].filter(([name]) => name !== 'photo'));
  for (const one of order) kept.append('photo', one);
  return kept;
}

/** The form as the button pressed leaves it, or null when the button is one that saves. */
export function draftAction(values: URLSearchParams): URLSearchParams | null {
  const [action = '', which = ''] = (values.get('action') ?? '').split(':');
  if (['add', 'up', 'down', 'remove'].includes(action)) {
    return onRows(values, action, Number(which));
  }
  return action === 'earlier' || action === 'later' ? onPhotos(values, action, which) : null;
}
