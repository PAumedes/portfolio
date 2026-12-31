import { beforeEach, describe, expect, it } from 'vitest';
import { freshDatabase } from '../support/database';

let db: D1Database;

beforeEach(async () => {
  db = await freshDatabase();
});

const run = (sql: string) => db.prepare(sql).run();
const count = async (table: string) =>
  db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<number>('n');

function insertSeries(overrides: Record<string, string> = {}) {
  const columns = {
    id: '1',
    slug: "'lilac'",
    title_es: "'Lila'",
    title_en: "'Lilac'",
    category: "'beauty'",
    paper: `'{"direction":"vertical","stops":[{"colour":"#fde9fb","position":0}]}'`,
    ink: "'#a3125f'",
    layout: "'single'",
    position: '0',
    ...overrides,
  };
  return insert('series', columns);
}

/** Values are SQL literals, so that a test can write what no repository would. */
function insert(table: string, columns: Record<string, string>) {
  return run(
    `INSERT INTO ${table} (${Object.keys(columns).join()})
     VALUES (${Object.values(columns).join()})`,
  );
}

function insertPhoto(overrides: Record<string, string> = {}) {
  return insert('photo', {
    series_id: '1',
    storage_key: "'photos/1'",
    width: '2',
    height: '3',
    alt_es: "''",
    alt_en: "''",
    position: '0',
    ...overrides,
  });
}

const insertPerson = (name = 'Ana') =>
  run(`INSERT INTO person (id, name, slug) VALUES (1, '${name}', 'ana')`);
const insertCredit = (role = 'model', position = 0) =>
  run(`INSERT INTO credit (series_id, person_id, role, position)
       VALUES (1, 1, '${role}', ${position})`);

describe('schema', () => {
  it('fills in a series as unpublished, outside the rack and dated', async () => {
    await insertSeries();

    const row = await db.prepare('SELECT * FROM series').first();

    expect(row).toMatchObject({ published: 0, home_position: null });
    expect(row?.['created_at']).toEqual(expect.any(String));
    expect(row?.['updated_at']).toEqual(expect.any(String));
  });

  it.each([
    ['category', { category: "'wedding'" }],
    ['layout', { layout: "'grid'" }],
    ['published flag', { published: '2' }],
    ['home position', { home_position: '-1' }],
    ['position', { position: '-1' }],
    ['ink', { ink: "'red'" }],
    ['paper that is not JSON', { paper: "'red'" }],
    ['empty Spanish title', { title_es: "''" }],
    ['empty English title', { title_en: "''" }],
  ])('refuses a series with a bad %s', async (_, overrides) => {
    await expect(insertSeries(overrides)).rejects.toThrow('CHECK constraint');
  });

  it('does not coerce types', async () => {
    await expect(insertSeries({ position: '1.5' })).rejects.toThrow('cannot store REAL');
  });

  it('refuses two series with one slug', async () => {
    await insertSeries();

    await expect(insertSeries({ id: '2' })).rejects.toThrow('UNIQUE constraint');
  });

  it('refuses a photo of a series that does not exist', async () => {
    await expect(insertPhoto({ series_id: '99' })).rejects.toThrow('FOREIGN KEY constraint');
  });

  it.each([
    ['storage key', { storage_key: "''" }],
    ['width', { width: '0' }],
    ['height', { height: '0' }],
    ['position', { position: '-1' }],
    ['developed flag', { starts_developed: '2' }],
    ['paper that is not JSON', { paper: "'red'" }],
    ['ink', { ink: "'red'" }],
    ['horizontal focus', { focus_x: '101' }],
    ['vertical focus', { focus_y: '-1' }],
    ['home position', { home_position: '-1' }],
    ['Spanish tile title without an English one', { title_es: "'Frente'" }],
    ['English tile title without a Spanish one', { title_en: "'Front'" }],
  ])('refuses a photo with a bad %s', async (_, overrides) => {
    await insertSeries();

    await expect(insertPhoto(overrides)).rejects.toThrow('CHECK constraint');
  });

  it('refuses a repeated storage key', async () => {
    await insertSeries();
    await insertPhoto();

    await expect(insertPhoto()).rejects.toThrow('UNIQUE constraint');
  });

  it('centres the focus and keeps a photo off the home page by default', async () => {
    await insertSeries();
    await insertPhoto();

    const row = await db.prepare('SELECT * FROM photo').first();

    expect(row).toMatchObject({ focus_x: 50, focus_y: 50, home_position: null });
  });

  it('refuses one home position twice in a series, but not across series', async () => {
    await insertSeries();
    await insertSeries({ id: '2', slug: "'mint'" });
    await insertPhoto({ home_position: '0' });
    await insertPhoto({ storage_key: "'photos/2'" });
    await insertPhoto({ storage_key: "'photos/3'" });
    await insertPhoto({ storage_key: "'photos/4'", series_id: '2', home_position: '0' });

    await expect(insertPhoto({ storage_key: "'photos/5'", home_position: '0' })).rejects.toThrow(
      'UNIQUE constraint',
    );
  });

  it('refuses a person without a name', async () => {
    await expect(insertPerson('')).rejects.toThrow('CHECK constraint');
  });

  it('refuses a negative credit position', async () => {
    await insertSeries();
    await insertPerson();

    await expect(insertCredit('model', -1)).rejects.toThrow('CHECK constraint');
  });

  it('refuses an unknown role, or the same credit twice', async () => {
    await insertSeries();
    await insertPerson();

    await expect(insertCredit('driver')).rejects.toThrow('CHECK constraint');
    await insertCredit();
    await expect(insertCredit()).rejects.toThrow('UNIQUE constraint');
  });

  it('removes the photos and credits of a deleted series, and keeps the people', async () => {
    await insertSeries();
    await insertPhoto();
    await insertPerson();
    await insertCredit();

    await run('DELETE FROM series');

    expect([await count('photo'), await count('credit'), await count('person')]).toEqual([0, 0, 1]);
  });

  it('refuses to delete a person who has credits', async () => {
    await insertSeries();
    await insertPerson();
    await insertCredit();

    await expect(run('DELETE FROM person')).rejects.toThrow('FOREIGN KEY constraint');
  });

  it('refuses a setting key twice', async () => {
    await run("INSERT INTO setting (key, value) VALUES ('email', 'a@example.com')");

    await expect(run("INSERT INTO setting (key, value) VALUES ('email', 'b')")).rejects.toThrow(
      'UNIQUE constraint',
    );
  });
});

describe('the feather of a series', () => {
  const stored = () => db.prepare('SELECT feather FROM series').first<number>('feather');

  it('is 8 for a series that says nothing', async () => {
    await insertSeries();

    expect(await stored()).toBe(8);
  });

  it.each(['-1', '31', "'wide'"])('refuses %s', async (feather) => {
    await expect(insertSeries({ feather })).rejects.toThrow();
  });
});

describe('when a series last changed', () => {
  const LONG_AGO = '2001-02-03 04:05:06';
  const updated = () =>
    db.prepare('SELECT updated_at FROM series WHERE id = 1').first<string>('updated_at');

  beforeEach(async () => {
    await insertSeries();
    await insertPhoto();
    await insert('person', { id: '1', name: "'Ada'", slug: "'ada'" });
    await insert('credit', { series_id: '1', person_id: '1', role: "'model'", position: '0' });
    await run(`UPDATE series SET updated_at = '${LONG_AGO}'`);
  });

  it.each([
    ['a photo is added', () => insertPhoto({ id: '2', storage_key: "'two'" })],
    ['a photo is changed', () => run("UPDATE photo SET alt_es = 'Otra'")],
    ['a photo is removed', () => run('DELETE FROM photo')],
    [
      'a credit is added',
      () => insert('credit', { series_id: '1', person_id: '1', role: "'hair'", position: '1' }),
    ],
    ['a credit is removed', () => run('DELETE FROM credit')],
    ['a credited person is renamed', () => run("UPDATE person SET name = 'Ada B'")],
  ])('is when %s', async (_, change) => {
    await change();

    expect(await updated()).not.toBe(LONG_AGO);
  });

  it('is not when a series only takes another place', async () => {
    await run('UPDATE series SET position = 3, home_position = 1');

    expect(await updated()).toBe(LONG_AGO);
  });

  it('does not stop a series from being deleted with its photos', async () => {
    await run('DELETE FROM series');

    expect(await count('photo')).toBe(0);
  });
});

describe('the photo phones open with', () => {
  beforeEach(async () => {
    await insertSeries();
  });

  it('is none unless one is chosen', async () => {
    await insertPhoto();

    expect(await db.prepare('SELECT on_phone FROM photo').first<number>('on_phone')).toBe(0);
  });

  it('is 0 or 1', async () => {
    await expect(insertPhoto({ on_phone: '2' })).rejects.toThrow(/CHECK/);
  });

  it('is one at most in a series', async () => {
    await insertPhoto({ on_phone: '1' });

    await expect(insertPhoto({ storage_key: "'photos/2'", on_phone: '1' })).rejects.toThrow(
      /UNIQUE/,
    );
    await insertSeries({ id: '2', slug: "'other'" });
    await insertPhoto({ series_id: '2', storage_key: "'photos/3'", on_phone: '1' });
    expect(await count('photo')).toBe(2);
  });
});
