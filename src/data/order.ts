import { fail, ok, type Result } from '../domain/result';

export interface Ordered {
  readonly table: 'series' | 'photo';
  /** Narrows the rows that are ordered together. */
  readonly where?: { readonly column: 'series_id'; readonly value: number };
}

/** Writes `ids` as the new order. All or nothing: D1 runs a batch in one transaction. */
export async function reorder(
  db: D1Database,
  { table, where }: Ordered,
  ids: readonly number[],
): Promise<Result<null>> {
  const select = db.prepare(`SELECT id FROM ${table}${where ? ` WHERE ${where.column} = ?` : ''}`);
  const { results } = await (where ? select.bind(where.value) : select).all<{ id: number }>();

  if (
    !isPermutation(
      ids,
      results.map(({ id }) => id),
    )
  ) {
    return fail(`The new order must list every ${table} exactly once`);
  }
  if (ids.length > 0) {
    const move = db.prepare(`UPDATE ${table} SET position = ? WHERE id = ?`);
    await db.batch(ids.map((id, position) => move.bind(position, id)));
  }
  return ok(null);
}

function isPermutation(ids: readonly number[], existing: readonly number[]): boolean {
  const given = new Set(ids);
  return (
    ids.length === existing.length &&
    given.size === ids.length &&
    existing.every((id) => given.has(id))
  );
}
