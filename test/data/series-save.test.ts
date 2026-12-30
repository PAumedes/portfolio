import { changeSeries } from '../support/change-series';
/** One save of everything the editor holds: all or nothing, and only if nothing has moved. */
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { peopleRepository } from '../../src/data/people';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository, type SeriesWrite } from '../../src/data/series';
import { parseSlug } from '../../src/domain/slug';
import { colour, person, photo, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { aged, everything } from '../support/dump';
import { valueOf } from '../support/result';

const all = () => seriesRepository(env.DB);
const photos = () => photoRepository(env.DB);
let id: number;
let other: number;
let ids: number[];

const slug = (text: string) => valueOf(parseSlug(text));
const stored = async () => {
  const found = await all().findById(id);
  if (!found) throw new Error('No series');
  return found;
};
const revision = async () => {
  const found = await all().revision(id);
  if (found === null) throw new Error('No revision');
  return found;
};
const save = async (write: SeriesWrite) => all().saveEdit(id, await revision(), write);

beforeEach(async () => {
  await freshDatabase();
  id = valueOf(await all().create(series('Lilac')));
  other = valueOf(await all().create(series('Other', { homePosition: 2 })));
  ids = [];
  for (const key of ['a', 'b', 'c']) {
    ids.push(valueOf(await photos().add(id, photo(key, { homePosition: key === 'a' ? 0 : null }))));
  }
  await save({
    credits: {
      newPeople: [person('Ada Invented')],
      credits: [{ role: 'model', slug: slug('ada-invented') }],
    },
  });
  await aged();
});

/** A change of every part. */
const whole = (): SeriesWrite => {
  const [a = 0, b = 0, c = 0] = ids;
  return {
    series: { title: { es: 'Rojo', en: 'Red' }, ink: colour('#000000'), published: true },
    onHome: true,
    order: [c, a, b],
    openings: [b, a],
    credits: {
      newPeople: [person('Bo Invented')],
      credits: [{ role: 'hair', slug: slug('bo-invented') }],
    },
  };
};

describe('a save of an edited series', () => {
  it('writes every part at once', async () => {
    expect(await save(whole())).toBe('saved');

    const found = await stored();
    const [a, b, c] = ids;
    expect(found).toMatchObject({
      title: { es: 'Rojo', en: 'Red' },
      ink: '#000000',
      published: true,
      homePosition: 3,
    });
    expect(found.photos.map((one) => [one.id, one.homePosition])).toEqual([
      [c, null],
      [a, 1],
      [b, 0],
    ]);
    expect(found.credits.map((one) => `${one.role}:${one.person.name}`)).toEqual([
      'hair:Bo Invented',
    ]);
  });

  it('writes nothing at all when there is nothing to write, not even the time', async () => {
    const before = await everything();

    expect(await save({})).toBe('saved');

    expect(await everything()).toEqual(before);
  });

  it('swaps the places of two openings, which no two may share', async () => {
    const [a = 0, b = 0] = ids;
    await save({ openings: [a, b] });

    expect(await save({ openings: [b, a] })).toBe('saved');
  });

  it('takes it off the home page, the places of the others as they were', async () => {
    await save({ onHome: true });

    await save({ onHome: false });

    expect((await stored()).homePosition).toBeNull();
    expect((await all().findById(other))?.homePosition).toBe(2);
  });

  /** What someone else does between the read and the write. */
  const meanwhile: [string, () => Promise<unknown>][] = [
    ['a column of the series', () => changeSeries(id, { feather: 3 })],
    ['a photo added', () => photos().add(id, photo('d'))],
    ['a photo deleted', () => photos().delete(ids[2] ?? 0)],
    ['the order', () => photos().reorder(id, ids.toReversed())],
    [
      'an opening',
      () =>
        env.DB.prepare('UPDATE photo SET home_position = 4 WHERE storage_key = ?').bind('b').run(),
    ],
    ['the credits', () => all().setCredits(id, [])],
    ['the place on the home page', () => all().setRack([other, id])],
    ['publishing', () => changeSeries(id, { published: true })],
    ['the series deleted', () => all().delete(id)],
  ];

  it.each(meanwhile)('writes none of it when there was %s meanwhile', async (_what, change) => {
    const read = await revision();
    await change();
    await aged();
    const before = await everything();

    expect(await all().saveEdit(id, read, whole())).toBe('changed');

    // No series, no photo, no credit, and no new person.
    expect(await everything()).toEqual(before);
  });

  it('is not put off by the description of a photo, or by another series', async () => {
    const read = await revision();
    await env.DB.prepare("UPDATE photo SET alt_es = 'x', focus_x = 1").run();
    await changeSeries(other, { feather: 3 });

    expect(await all().saveEdit(id, read, whole())).toBe('saved');
  });

  it('lets one of two made at the same moment through, and writes nothing of the other', async () => {
    const read = await revision();

    const answers = await Promise.all([
      all().saveEdit(id, read, { ...whole(), series: { feather: 1 }, order: ids }),
      all().saveEdit(id, read, { series: { feather: 2 }, order: ids.toReversed() }),
    ]);

    expect(answers.toSorted()).toEqual(['changed', 'saved']);
    const found = await stored();
    const first = answers[0] === 'saved';
    expect(found.feather).toBe(first ? 1 : 2);
    expect(found.photos.map((one) => one.id)).toEqual(first ? ids : ids.toReversed());
    expect(found.credits[0]?.person.name).toBe(first ? 'Bo Invented' : 'Ada Invented');
  });

  it('writes none of it for an address that is taken', async () => {
    const before = await everything();

    const write = whole();
    const answer = await save({ ...write, series: { ...write.series, slug: slug('other') } });

    expect(answer).toBe('slugTaken');
    expect(await everything()).toEqual(before);
  });

  it('writes none of it when a new person’s address was taken meanwhile', async () => {
    const read = await revision();
    valueOf(await peopleRepository(env.DB).create(person('Bo Invented')));
    const before = await everything();

    expect(await all().saveEdit(id, read, whole())).toBe('peopleChanged');
    expect(await everything()).toEqual(before);
  });

  it('writes none of it when a credited person was removed meanwhile', async () => {
    const credits = {
      newPeople: [],
      credits: [{ role: 'hair' as const, slug: slug('gone-invented') }],
    };
    const before = await everything();

    expect(await save({ ...whole(), credits })).toBe('peopleChanged');
    expect(await everything()).toEqual(before);
  });

  it('writes only the columns it is given, dates the change and leaves other series be', async () => {
    const before = await stored();
    const theirs = await all().findById(other);

    expect(await save({ series: { published: true } })).toBe('saved');

    const found = await stored();
    expect(found).toEqual({ ...before, published: true, updatedAt: found.updatedAt });
    expect(found.updatedAt).not.toBe(before.updatedAt);
    expect(await all().findById(other)).toEqual(theirs);
  });

  it('replaces the credits by name, new and known people, in the order given', async () => {
    await save({
      credits: {
        newPeople: [person('Bo Invented')],
        credits: [
          { role: 'makeup', slug: slug('bo-invented') },
          { role: 'model', slug: slug('ada-invented') },
        ],
      },
    });

    expect((await stored()).credits.map((one) => `${one.role}:${one.person.name}`)).toEqual([
      'makeup:Bo Invented',
      'model:Ada Invented',
    ]);
  });

  it('writes nothing for a series that does not exist, and creates nobody', async () => {
    const before = await everything();

    expect(await all().saveEdit(99, await revision(), whole())).toBe('changed');

    expect(await everything()).toEqual(before);
  });

  it('has no revision of a series that does not exist', async () => {
    expect(await all().revision(99)).toBeNull();
  });
});

describe('a save of the photo phones open with', () => {
  const onPhone = async () =>
    (await stored()).photos.filter((one) => one.onPhone).map((one) => one.id);

  it('chooses one, another in its place, and none', async () => {
    const [a = 0, b = 0] = ids;

    expect(await save({ onPhone: a })).toBe('saved');
    expect(await onPhone()).toEqual([a]);
    expect(await save({ onPhone: b })).toBe('saved');
    expect(await onPhone()).toEqual([b]);
    expect(await save({ onPhone: null })).toBe('saved');
    expect(await onPhone()).toEqual([]);
  });

  it('counts the choice as part of what was read', async () => {
    const [a = 0, b = 0] = ids;
    const read = await revision();
    await save({ onPhone: a });

    expect(await all().saveEdit(id, read, { onPhone: b })).toBe('changed');
    expect(await onPhone()).toEqual([a]);
  });

  it('is written with the rest or not at all', async () => {
    const before = await everything();

    const done = await save({ ...whole(), series: { slug: slug('other') }, onPhone: ids[1] ?? 0 });

    expect(done).toBe('slugTaken');
    expect(await everything()).toEqual(before);
  });

  it('is the automatic one again once the chosen photo is deleted', async () => {
    const [, b = 0] = ids;
    await save({ onPhone: b });

    valueOf(await photos().delete(b));

    expect(await onPhone()).toEqual([]);
  });

  it('chooses no photo of another series', async () => {
    const theirs = valueOf(await photos().add(other, photo('theirs')));

    await save({ onPhone: theirs });

    expect((await all().findById(other))?.photos[0]?.onPhone).toBe(false);
  });
});
