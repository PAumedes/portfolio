import { DatabaseSync } from 'node:sqlite';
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

  it('is ours after later migrations rebuild, rename and drop tables', () => {
    const migrations = [
      { name: '1.sql', sql: 'CREATE TABLE IF NOT EXISTS series (id);\ncreate table "old" (id);' },
      {
        name: '2.sql',
        sql: [
          '-- DROP TABLE series; is only said here',
          'CREATE TABLE series_new (id);',
          'DROP TABLE series;',
          '  ALTER TABLE series_new RENAME TO series;',
          'DROP TABLE IF EXISTS `old`;',
          'CREATE TABLE IF NOT EXISTS [person] (id);',
          'ALTER TABLE person RENAME COLUMN id TO key;',
        ].join('\n'),
      },
    ];
    const is = (tables: string[], count: number) => {
      const applied = migrations.slice(0, count).map(({ name }) => name);
      return isOurDatabase({ tables: ['d1_migrations', ...tables], applied }, migrations);
    };

    expect(is(['series', 'old'], 1)).toBe(true);
    expect(is(['series', 'person'], 2)).toBe(true);
    expect(is(['series'], 2)).toBe(false);
    expect(is(['person'], 2)).toBe(false);
    expect(is(['old'], 1)).toBe(false);
  });

  it('knows its own after each of the real migrations', () => {
    const ours = readMigrations('migrations');
    const database = new DatabaseSync(':memory:');
    database.exec('CREATE TABLE d1_migrations (name TEXT)');

    for (const [index, { name, sql }] of ours.entries()) {
      database.exec(sql);
      const tables = database
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .map((row) => String(row.name));
      const applied = ours.slice(0, index + 1).map((one) => one.name);

      expect(isOurDatabase({ tables, applied }, ours), name).toBe(true);
    }
    database.close();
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
