import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CorruptRecordError } from '../../src/data/corrupt';
import { peopleRepository } from '../../src/data/people';
import { photoRepository, type PhotoRepository } from '../../src/data/photos';
import { seriesRepository, type SeriesRepository } from '../../src/data/series';
import { createPaper } from '../../src/domain/paper';
import { colour, person, photo, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { errorOf, valueOf } from '../support/result';

let db: D1Database;
let repository: SeriesRepository;
let photos: PhotoRepository;

beforeEach(async () => {
  db = await freshDatabase();
  repository = seriesRepository(db);
  photos = photoRepository(db);
});

const add = async (name: string, overrides = {}) =>
  valueOf(await repository.create(series(name, { published: true, ...overrides })));
const addPerson = async (name: string) => valueOf(await peopleRepository(db).create(person(name)));
const slugs = async (list: Promise<readonly { slug: string }[]>) =>
  (await list).map(({ slug }) => slug);

describe('reading a series', () => {
  it('returns everything that was written, with its photos and credits', async () => {
    const paper = valueOf(
      createPaper('horizontal', [
        { colour: colour('#b0c8a6'), position: 50 },
        { colour: colour('#ead9b1'), position: 50 },
      ]),
    );
    const written = series('Mint', {
      paper,
      publication: 'Invented Magazine',
      layout: 'pair',
      homePosition: 2,
      published: true,
    });
    const id = valueOf(await repository.create(written));
    const shot = photo('photos/1', {
      startsDeveloped: true,
      focus: { x: 30, y: 10 },
      homePosition: 0,
      title: { es: 'Frente', en: 'Front' },
      paper,
      ink: colour('#000000'),
    });
    const photoId = valueOf(await photos.add(id, shot));
    const personId = await addPerson('Ana');
    valueOf(await repository.setCredits(id, [{ personId, role: 'model' }]));

    expect(await repository.findPublishedBySlug('mint')).toEqual({
      ...written,
      id,
      photos: [{ ...shot, id: photoId }],
      credits: [{ role: 'model', person: { ...person('Ana'), id: personId } }],
      updatedAt: expect.stringMatching(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/) as string,
    });
  });

  it('does not find an unpublished or unknown series', async () => {
    await add('Draft', { published: false });

    expect(await repository.findPublishedBySlug('draft')).toBeNull();
    expect(await repository.findPublishedBySlug('nothing')).toBeNull();
  });

  it('lists published series in their order, new ones last', async () => {
    await add('One');
    await add('Hidden', { published: false });
    await add('Two');

    expect(await slugs(repository.listPublished())).toEqual(['one', 'two']);
  });

  it('lists the rack by home position, leaving out series that are not in it', async () => {
    await add('Second', { homePosition: 1 });
    await add('Outside');
    await add('Hidden', { homePosition: 0, published: false });
    await add('First', { homePosition: 0 });

    expect(await slugs(repository.listRack())).toEqual(['first', 'second']);
  });

  it('lists the published series a person worked on, each once and with all its credits', async () => {
    const mine = await add('Mine');
    const draft = await add('Draft', { published: false });
    await add('Other');
    const ana = await addPerson('Ana');
    const berta = await addPerson('Berta');
    const both = [
      { personId: ana, role: 'makeup' as const },
      { personId: ana, role: 'hair' as const },
      { personId: berta, role: 'model' as const },
    ];
    valueOf(await repository.setCredits(mine, both));
    valueOf(await repository.setCredits(draft, both));

    const found = await repository.listPublishedByPerson('ana');

    expect(found.map(({ slug }) => slug)).toEqual(['mine']);
    expect(found[0]?.credits.map(({ role }) => role)).toEqual(['makeup', 'hair', 'model']);
    expect(await repository.listPublishedByPerson('nobody')).toEqual([]);
  });

  it('gives each series only its own photos and credits', async () => {
    const one = await add('One');
    const two = await add('Two');
    valueOf(await photos.add(one, photo('photos/one')));
    valueOf(await photos.add(two, photo('photos/two')));

    const list = await repository.listPublished();

    expect(list.map((item) => item.photos.map(({ storageKey }) => storageKey))).toEqual([
      ['photos/one'],
      ['photos/two'],
    ]);
  });

  it('asks the database the same number of questions for one series as for many', async () => {
    const prepare = vi.spyOn(db, 'prepare');
    await add('One');
    prepare.mockClear();
    await repository.listPublished();
    const forOne = prepare.mock.calls.length;

    await add('Two');
    await add('Three');
    prepare.mockClear();
    await repository.listPublished();

    expect(forOne).toBeGreaterThan(0);
    expect(prepare).toHaveBeenCalledTimes(forOne);
  });
});

describe('corrupt stored data', () => {
  it('names the series whose paper cannot be read', async () => {
    await add('Lilac');
    await db.prepare(`UPDATE series SET paper = '{"direction":"vertical"}'`).run();

    const reading = repository.listPublished();

    await expect(reading).rejects.toThrow(CorruptRecordError);
    await expect(repository.listPublished()).rejects.toThrow('series "lilac": A paper needs');
  });

  it('names the series of a photo whose paper cannot be read', async () => {
    const id = await add('Lilac');
    valueOf(await photos.add(id, photo('photos/1')));
    await db.prepare(`UPDATE photo SET paper = '[]'`).run();

    await expect(repository.listPublished()).rejects.toThrow('series "lilac", photo');
  });
});

describe('writing a series', () => {
  it('refuses a second series with the same slug', async () => {
    await add('Lilac');

    expect(errorOf(await repository.create(series('Lilac')))).toContain('already');
  });

  it('updates a series and dates the change', async () => {
    const id = await add('Lilac');
    await db.prepare(`UPDATE series SET updated_at = '2000-01-01 00:00:00'`).run();

    valueOf(await repository.update(id, series('Violet', { published: true })));

    expect(await repository.findPublishedBySlug('violet')).toMatchObject({ id });
    const updated = await db.prepare('SELECT updated_at FROM series').first<string>('updated_at');
    expect(updated).not.toBe('2000-01-01 00:00:00');
  });

  it('leaves other series alone when updating or deleting one', async () => {
    const one = await add('One');
    await add('Two');
    const three = await add('Three');
    const two = await repository.findPublishedBySlug('two');

    valueOf(await repository.update(one, series('Uno', { published: true })));
    valueOf(await repository.delete(three));

    expect(await repository.findPublishedBySlug('two')).toEqual(two);
    expect(await slugs(repository.listPublished())).toEqual(['uno', 'two']);
  });

  it('adds a series at the end even after a reorder', async () => {
    const one = await add('One');
    const two = await add('Two');
    valueOf(await repository.reorder([two, one]));

    await add('Three');

    expect(await slugs(repository.listPublished())).toEqual(['two', 'one', 'three']);
  });

  it('refuses to update onto the slug of another series', async () => {
    await add('Lilac');
    const id = await add('Mint');

    expect(errorOf(await repository.update(id, series('Lilac')))).toContain('already');
  });

  it('reports a series that does not exist', async () => {
    expect(errorOf(await repository.update(99, series('Lilac')))).toContain('No series');
    expect(errorOf(await repository.delete(99))).toContain('No series');
  });

  it('deletes a series and returns the storage keys to remove', async () => {
    const id = await add('Lilac');
    const kept = await add('Mint');
    valueOf(await photos.add(id, photo('photos/1')));
    valueOf(await photos.add(id, photo('photos/2')));
    valueOf(await photos.add(kept, photo('photos/3')));

    expect(valueOf(await repository.delete(id)).toSorted()).toEqual(['photos/1', 'photos/2']);
    expect(await slugs(repository.listPublished())).toEqual(['mint']);
  });

  it('reorders all series', async () => {
    const one = await add('One');
    const two = await add('Two');

    valueOf(await repository.reorder([two, one]));

    expect(await slugs(repository.listPublished())).toEqual(['two', 'one']);
  });

  it.each([
    ['misses one', (ids: number[]) => ids.slice(1)],
    ['repeats one', (ids: number[]) => [...ids, ...ids.slice(0, 1)]],
    ['names an unknown one', (ids: number[]) => [...ids.slice(1), 99]],
  ])('refuses an order that %s', async (_, spoil) => {
    const ids = [await add('One'), await add('Two')];

    expect(errorOf(await repository.reorder(spoil(ids)))).toContain('every');
    expect(await slugs(repository.listPublished())).toEqual(['one', 'two']);
  });

  it('reorders all or nothing', async () => {
    const one = await add('One');
    const two = await add('Two');
    await db
      .prepare(
        `CREATE TRIGGER stuck BEFORE UPDATE ON series WHEN OLD.id = ${one}
         BEGIN SELECT RAISE(ABORT, 'stuck'); END`,
      )
      .run();

    await expect(repository.reorder([two, one])).rejects.toThrow('stuck');

    const moved = await db
      .prepare('SELECT position FROM series WHERE id = ?')
      .bind(two)
      .first<number>('position');
    expect(moved).toBe(1);
  });
});

describe('credits of a series', () => {
  it('replaces the whole list, keeping the given order', async () => {
    const id = await add('Lilac');
    const ana = await addPerson('Ana');
    const berta = await addPerson('Berta');
    valueOf(await repository.setCredits(id, [{ personId: ana, role: 'hair' }]));

    valueOf(
      await repository.setCredits(id, [
        { personId: berta, role: 'model' },
        { personId: ana, role: 'model' },
      ]),
    );

    const found = await repository.findPublishedBySlug('lilac');
    expect(found?.credits.map(({ person: { name } }) => name)).toEqual(['Berta', 'Ana']);
  });

  it('cannot be set for a series that does not exist, even to nothing', async () => {
    expect(errorOf(await repository.setCredits(999, []))).toContain('No series');
  });

  it('keeps the old list when the new one cannot be saved', async () => {
    const id = await add('Lilac');
    const ana = await addPerson('Ana');
    valueOf(await repository.setCredits(id, [{ personId: ana, role: 'hair' }]));

    const unknown = await repository.setCredits(id, [{ personId: 99, role: 'model' }]);
    const twice = await repository.setCredits(id, [
      { personId: ana, role: 'model' },
      { personId: ana, role: 'model' },
    ]);

    expect(errorOf(unknown)).toContain('does not exist');
    expect(errorOf(twice)).toContain('twice');
    const found = await repository.findPublishedBySlug('lilac');
    expect(found?.credits.map(({ role }) => role)).toEqual(['hair']);
  });
});

it('keeps the feather of a series', async () => {
  const all = repository;
  const id = valueOf(await all.create(series('Faded', { published: true, feather: 21 })));
  expect((await all.findPublishedBySlug('faded'))?.feather).toBe(21);

  valueOf(await all.update(id, series('Faded', { published: true, feather: 0 })));

  expect((await all.findPublishedBySlug('faded'))?.feather).toBe(0);
});

describe('writing part of a series', () => {
  it('writes only what it is given', async () => {
    const id = await add('Lilac');
    valueOf(await repository.update(id, { published: true }));

    valueOf(await repository.update(id, { ink: colour('#000000') }));

    expect(await repository.findById(id)).toMatchObject({ published: true, ink: '#000000' });
  });

  it('writes while the series still has what is named, and says whether it did', async () => {
    const id = await add('Lilac');
    const was = { ink: colour('#a3125f'), layout: 'single' as const };
    const black = { ink: colour('#000000') };

    expect(await repository.updateIf(id, was, black)).toBe(true);
    expect(await repository.updateIf(id, was, { layout: 'framed' })).toBe(false);

    expect(await repository.findById(id)).toMatchObject({ ink: '#000000', layout: 'single' });
  });

  it('puts a series last on the home page, once', async () => {
    const [one, two] = [await add('One'), await add('Two')];
    valueOf(await repository.setRack([two]));

    await repository.appendToRack(one);
    await repository.appendToRack(two);

    expect((await repository.findById(one))?.homePosition).toBe(1);
    expect((await repository.findById(two))?.homePosition).toBe(0);
  });
});
