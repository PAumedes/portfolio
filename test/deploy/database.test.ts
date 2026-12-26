import { describe, expect, it } from 'vitest';
import { isOurDatabase, readContents, readMigrations } from '../../scripts/deploy/database.ts';

const MIGRATIONS = [
  { name: '0001_first.sql', sql: 'CREATE TABLE series (id);\nCREATE TABLE photo (id);' },
  { name: '0002_more.sql', sql: 'ALTER TABLE series ADD x;\nCREATE TABLE person (id);' },
];

describe('the database that already has our name', () => {
  const contents = (tables: string[], applied: string[]) => ({ tables, applied });
  const is = (tables: string[], applied: string[]) =>
    isOurDatabase(contents(tables, applied), MIGRATIONS);

  it.each([
    ['nothing at all', [], []],
    ['only what D1 and SQLite keep', ['_cf_KV', 'sqlite_sequence', 'd1_migrations'], []],
  ])('is free to take with %s', (_, tables, applied) => {
    expect(is(tables, applied)).toBe(true);
  });

  it('is ours with our history and the tables that history makes', () => {
    expect(is(['d1_migrations', 'series', 'photo'], ['0001_first.sql'])).toBe(true);
    expect(
      is(['d1_migrations', 'series', 'photo', 'person'], ['0001_first.sql', '0002_more.sql']),
    ).toBe(true);
  });

  it.each([
    ['tables and no history', ['series', 'photo'], []],
    ['another history', ['d1_migrations', 'series', 'photo'], ['0001_customers.sql']],
    [
      'a history that is longer than ours',
      ['series', 'photo', 'person'],
      ['0001_first.sql', '0002_more.sql', '0003_unknown.sql'],
    ],
    ['our history without its tables', ['d1_migrations', 'customers'], ['0001_first.sql']],
    ['a table of another and an empty history', ['d1_migrations', 'customers'], []],
  ])('is not ours with %s', (_, tables, applied) => {
    expect(is(tables, applied)).toBe(false);
  });

  it('is read through its tables, and its history where it has one', async () => {
    const asked: string[] = [];
    const answering = (tables: string[]) => (sql: string) => {
      asked.push(sql);
      const names = sql.includes('sqlite_master') ? tables : ['0001_first.sql'];
      return Promise.resolve(names.map((name) => ({ name })));
    };

    expect(await readContents(answering(['d1_migrations', 'series']))).toEqual({
      tables: ['d1_migrations', 'series'],
      applied: ['0001_first.sql'],
    });
    asked.length = 0;
    expect(await readContents(answering([]))).toEqual({ tables: [], applied: [] });
    expect(asked).toHaveLength(1);
  });

  it('is judged by the migrations of the repository, in order', () => {
    const ours = readMigrations('migrations');

    expect(ours.map(({ name }) => name).slice(0, 2)).toEqual([
      '0001_initial.sql',
      '0002_series_feather.sql',
    ]);
    const tables = ['series', 'photo', 'person', 'credit', 'setting'];
    expect(isOurDatabase({ tables, applied: ours.map(({ name }) => name) }, ours)).toBe(true);
  });
});
