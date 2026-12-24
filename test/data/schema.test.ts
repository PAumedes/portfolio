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
  return run(
    `INSERT INTO series (${Object.keys(columns).join()}) VALUES (${Object.values(columns).join()})`,
  );
}

const insertPhoto = (seriesId = 1, key = 'photos/1', extra = { columns: '', values: '' }) =>
  run(`INSERT INTO photo (series_id, storage_key, width, height, alt_es, alt_en, position${extra.columns})
       VALUES (${seriesId}, '${key}', 2, 3, '', '', 0${extra.values})`);
const insertPerson = (slug = 'ana') =>
  run(`INSERT INTO person (id, name, slug) VALUES (1, 'Ana', '${slug}')`);
const insertCredit = (role = 'model') =>
  run(`INSERT INTO credit (series_id, person_id, role, position) VALUES (1, 1, '${role}', 0)`);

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
    ['empty title', { title_es: "''" }],
  ])('refuses a series with a bad %s', async (_, overrides) => {
    await expect(insertSeries(overrides)).rejects.toThrow('CHECK constraint');
  });

  it('refuses two series with one slug', async () => {
    await insertSeries();

    await expect(insertSeries({ id: '2' })).rejects.toThrow('UNIQUE constraint');
  });

  it('refuses a photo of a series that does not exist', async () => {
    await expect(insertPhoto(99)).rejects.toThrow('FOREIGN KEY constraint');
  });

  it('refuses a repeated storage key', async () => {
    await insertSeries();
    await insertPhoto();

    await expect(insertPhoto()).rejects.toThrow('UNIQUE constraint');
  });

  it('refuses half a tile title', async () => {
    await insertSeries();

    const half = { columns: ', title_es', values: ", 'Frente'" };

    await expect(insertPhoto(1, 'photos/1', half)).rejects.toThrow('CHECK constraint');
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
