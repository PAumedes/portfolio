/** What the admin reads and writes, beyond what the public site reads. */
import { beforeEach, describe, expect, it } from 'vitest';
import { peopleRepository, type PeopleRepository } from '../../src/data/people';
import { photoRepository, type PhotoRepository } from '../../src/data/photos';
import { seriesRepository, type SeriesRepository } from '../../src/data/series';
import { parseSlug } from '../../src/domain/slug';
import { person, photo, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { errorOf, valueOf } from '../support/result';

let db: D1Database;
let all: SeriesRepository;
let photos: PhotoRepository;
let people: PeopleRepository;

beforeEach(async () => {
  db = await freshDatabase();
  all = seriesRepository(db);
  photos = photoRepository(db);
  people = peopleRepository(db);
});

const slug = (text: string) => valueOf(parseSlug(text));
const add = async (name: string, overrides = {}) =>
  valueOf(await all.create(series(name, overrides)));
const names = async () => (await all.listAll()).map(({ title }) => title.es);
const published = async (id: number) => (await all.findById(id))?.published;

describe('series for the admin', () => {
  it('are all listed, drafts too, in order, with their photos', async () => {
    const draft = await add('Draft');
    await add('Shown', { published: true });
    valueOf(await photos.add(draft, photo('one')));

    expect(await names()).toEqual(['Draft', 'Shown']);
    expect((await all.listAll())[0]?.photos).toHaveLength(1);
  });

  it('are found by id', async () => {
    const id = await add('Draft');

    expect((await all.findById(id))?.slug).toBe('draft');
    expect(await all.findById(id + 1)).toBeNull();
  });

  it('are put in the rack in the order given, and the others taken out', async () => {
    const [a, b, c] = [await add('A', { homePosition: 0 }), await add('B'), await add('C')];

    valueOf(await all.setRack([c, b]));

    const places = (await all.listAll()).map(({ homePosition }) => homePosition);
    expect(places).toEqual([null, 1, 0]);
    expect(a).toBeDefined();
  });

  it.each([
    ['a series twice', [1, 1]],
    ['a series that does not exist', [1, 9]],
  ])('leave the rack alone for %s', async (_name, ids) => {
    await add('A', { homePosition: 0 });

    errorOf(await all.setRack(ids));

    expect((await all.findById(1))?.homePosition).toBe(0);
  });
});

describe('saving credits by name', () => {
  const credits = async (id: number) =>
    (await all.findById(id))?.credits.map(({ role, person }) => `${role}:${person.name}`);

  it('creates the new people and replaces the credits, in order', async () => {
    const id = await add('A');
    valueOf(await people.create(person('Ada Invented')));

    valueOf(
      await all.saveCredits(id, {
        newPeople: [person('Bo Invented')],
        credits: [
          { role: 'makeup', slug: slug('bo-invented') },
          { role: 'model', slug: slug('ada-invented') },
        ],
      }),
    );

    expect(await credits(id)).toEqual(['makeup:Bo Invented', 'model:Ada Invented']);
  });

  it('writes nothing when a part of it cannot be', async () => {
    const id = await add('A');
    valueOf(await people.create(person('Ada Invented')));
    valueOf(
      await all.saveCredits(id, {
        newPeople: [],
        credits: [{ role: 'model', slug: slug('ada-invented') }],
      }),
    );

    errorOf(
      await all.saveCredits(id, {
        newPeople: [person('Bo Invented')],
        credits: [{ role: 'hair', slug: slug('nobody') }],
      }),
    );

    expect(await credits(id)).toEqual(['model:Ada Invented']);
    expect(await people.findBySlug('bo-invented')).toBeNull();
  });

  it('refuses a series that does not exist, and creates nobody', async () => {
    errorOf(await all.saveCredits(7, { newPeople: [person('Bo Invented')], credits: [] }));

    expect(await people.findBySlug('bo-invented')).toBeNull();
  });
});

describe('people for the admin', () => {
  it('are listed by name with the number of series that credit them', async () => {
    const [a, b] = [await add('A'), await add('B')];
    const zed = valueOf(await people.create(person('zed invented')));
    const ada = valueOf(await people.create(person('Ada Invented')));
    valueOf(await all.setCredits(a, [{ personId: zed, role: 'model' }]));
    valueOf(
      await all.setCredits(b, [
        { personId: zed, role: 'model' },
        { personId: zed, role: 'hair' },
      ]),
    );

    expect(await people.list()).toEqual([
      { id: ada, name: 'Ada Invented', slug: 'ada-invented', url: null, seriesCount: 0 },
      { id: zed, name: 'zed invented', slug: 'zed-invented', url: null, seriesCount: 2 },
    ]);
    expect((await people.findById(ada))?.name).toBe('Ada Invented');
    expect(await people.findById(99)).toBeNull();
  });
});

describe('photos for the admin', () => {
  it('are found by id and by key, with their series', async () => {
    const series = await add('A');
    const id = valueOf(await photos.add(series, photo('one')));

    expect(await photos.findById(id)).toMatchObject({
      seriesId: series,
      photo: { id, storageKey: 'one' },
    });
    expect(await photos.findById(id + 1)).toBeNull();
    expect(await photos.findByKey('one')).toEqual({ id, seriesId: series });
    expect(await photos.findByKey('two')).toBeNull();
  });

  it('tell which keys are in use, however many are asked about', async () => {
    valueOf(await photos.add(await add('A'), photo('one')));
    const many = Array.from({ length: 500 }, (_, index) => `key-${index}`);

    expect(await photos.usedKeys([...many, 'one'])).toEqual(new Set(['one']));
    expect(await photos.usedKeys([])).toEqual(new Set());
  });

  it('move other photos of the opening in the same write', async () => {
    const series = await add('A');
    const first = valueOf(await photos.add(series, photo('one', { homePosition: 0 })));
    const second = valueOf(await photos.add(series, photo('two', { homePosition: 1 })));

    valueOf(
      await photos.update(second, photo('two', { homePosition: 0 }), [
        { id: first, homePosition: 1 },
      ]),
    );

    const places = (await all.findById(series))?.photos.map(({ homePosition }) => homePosition);
    expect(places).toEqual([1, 0]);
  });

  it('turn a published series into a draft when its last one goes', async () => {
    const series = await add('A', { published: true });
    const one = valueOf(await photos.add(series, photo('one')));
    const two = valueOf(await photos.add(series, photo('two')));

    valueOf(await photos.delete(one));
    expect(await published(series)).toBe(true);

    valueOf(await photos.delete(two));
    expect(await published(series)).toBe(false);
  });
});
