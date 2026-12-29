import { env } from 'cloudflare:workers';

/** Every row of every table, times of change included, to tell whether anything was written. */
export async function everything(): Promise<Record<string, unknown[]>> {
  const tables = {
    series: 'id',
    photo: 'id',
    person: 'id',
    credit: 'series_id, position, person_id, role',
    setting: 'key',
  };
  const results = await env.DB.batch(
    Object.entries(tables).map(([table, order]) =>
      env.DB.prepare(`SELECT * FROM ${table} ORDER BY ${order}`),
    ),
  );
  return Object.fromEntries(
    Object.keys(tables).map((table, at) => [table, results[at]?.results ?? []]),
  );
}

/** Sets every time of change far back, so that any write shows. */
export async function aged(): Promise<void> {
  await env.DB.prepare("UPDATE series SET updated_at = '2000-01-01 00:00:00'").run();
}
