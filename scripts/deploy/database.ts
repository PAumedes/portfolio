/** Whether a database that already has our name may be used: it is empty, or it is ours. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Migration {
  readonly name: string;
  readonly sql: string;
}

export interface Contents {
  readonly tables: readonly string[];
  /** The migrations applied to it, in order. */
  readonly applied: readonly string[];
}

/** Asks one question of the database. */
export type Query = (sql: string) => Promise<readonly unknown[]>;

/** Where wrangler keeps which migrations it has applied. */
const HISTORY = 'd1_migrations';
/** What D1 and SQLite make for themselves. */
const INTERNAL = /^(sqlite_|_cf_)/;

export const readMigrations = (folder: string): Migration[] =>
  readdirSync(folder)
    .filter((name) => name.endsWith('.sql'))
    .toSorted()
    .map((name) => ({ name, sql: readFileSync(join(folder, name), 'utf8') }));

export async function readContents(query: Query): Promise<Contents> {
  const names = async (sql: string) =>
    ((await query(sql)) as readonly { name: string }[]).map((row) => row.name);
  const tables = await names("SELECT name FROM sqlite_master WHERE type = 'table'");
  const applied = tables.includes(HISTORY)
    ? await names(`SELECT name FROM ${HISTORY} ORDER BY id`)
    : [];
  return { tables, applied };
}

const made = ({ sql }: Migration) =>
  [...sql.matchAll(/^CREATE TABLE (\w+)/gm)].map(([, table = '']) => table);

export function isOurDatabase(
  { tables, applied }: Contents,
  migrations: readonly Migration[],
): boolean {
  if (applied.length === 0) {
    return tables.every((table) => table === HISTORY || INTERNAL.test(table));
  }
  return (
    applied.every((name, index) => migrations[index]?.name === name) &&
    migrations
      .slice(0, applied.length)
      .flatMap(made)
      .every((table) => tables.includes(table))
  );
}
