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

/** A table's name, however it is quoted. */
const NAME = String.raw`["'\x60\[]?(\w+)["'\x60\]]?`;
/** The statements that make, rename or drop a table. */
const TABLE_CHANGE = new RegExp(
  [
    String.raw`\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?${NAME}`,
    String.raw`\bDROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?${NAME}`,
    String.raw`\bALTER\s+TABLE\s+${NAME}\s+RENAME\s+TO\s+${NAME}`,
  ].join('|'),
  'gi',
);
const COMMENT = /--.*|\/\*[\s\S]*?\*\//g;

/** The tables there are once these have run, in order. */
function tablesOf(migrations: readonly Migration[]): Set<string> {
  const tables = new Set<string>();
  for (const { sql } of migrations) {
    for (const change of sql.replace(COMMENT, '').matchAll(TABLE_CHANGE)) {
      const [, created, dropped, from, to] = change;
      if (created) tables.add(created);
      if (dropped) tables.delete(dropped);
      if (from && to) {
        tables.delete(from);
        tables.add(to);
      }
    }
  }
  return tables;
}

export function isOurDatabase(
  { tables, applied }: Contents,
  migrations: readonly Migration[],
): boolean {
  if (applied.length === 0) {
    return tables.every((table) => table === HISTORY || INTERNAL.test(table));
  }
  return (
    applied.every((name, index) => migrations[index]?.name === name) &&
    [...tablesOf(migrations.slice(0, applied.length))].every((table) => tables.includes(table))
  );
}
