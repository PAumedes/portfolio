/** The one form of the editor and its one save: all of it, or none. */
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { peopleRepository } from '../../src/data/people';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
import { ROLES } from '../../src/domain/credits';
import { NEUTRAL } from '../../src/domain/own-look';
import { CATEGORIES, LAYOUTS, type SeriesInput } from '../../src/domain/series';
import { attribute, page, submit, tags, textOf, valuesOf } from '../support/admin-client';
import { colour, person, photo, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { aged, everything } from '../support/dump';
import { fieldsOfEditor, loaded, save, send } from '../support/editor-form';
import { valueOf } from '../support/result';

const all = () => seriesRepository(env.DB);
const stored = async (id: number) => {
  const found = await all().findById(id);
  if (!found) throw new Error(`No series ${id}`);
  return found;
};
const add = async (name: string, overrides: Partial<SeriesInput> = {}) =>
  valueOf(await all().create(series(name, overrides)));
const addPhoto = async (id: number, key: string) =>
  valueOf(await photoRepository(env.DB).add(id, photo(key)));
const run = (sql: string, ...values: (string | number | null)[]) =>
  env.DB.prepare(sql)
    .bind(...values)
    .run();
const marks = async (id: number) =>
  (await stored(id)).photos
    .filter(({ homePosition }) => homePosition !== null)
    .sort((a, b) => (a.homePosition ?? 0) - (b.homePosition ?? 0))
    .map((one) => one.id);

beforeEach(async () => {
  await freshDatabase();
});

/** Numbers that look like chance and are the same in every run. */
function chance(seed: number) {
  let state = seed;
  const next = (below: number) => {
    state = (state * 48_271) % 2_147_483_647;
    return state % below;
  };
  const one = <T>(of: readonly T[]) => of[next(of.length)] as T;
  return { next, one };
}

/** A series as years of use may have left it, with much that today's forms would not make. */
async function anySeries(seed: number, people: readonly number[]) {
  const { next, one } = chance(seed * 7919 + 1);
  const id = await add(`Serie ${seed}`, {
    title: {
      es: one(['Lila', 'Fuego & "agua" <1>', `Muy ${'largo '.repeat(30)}fin`]),
      en: one(['Lilac', "Fire 'and' water", `Very ${'long '.repeat(30)}end`]),
    },
    slug: `serie-${seed}`,
    category: one(CATEGORIES),
    publication: one([null, 'Invented Magazine, 4']),
    layout: one(LAYOUTS),
    feather: next(31),
    paper: {
      direction: one(['vertical', 'horizontal'] as const),
      stops: Array.from({ length: one([1, 2, 3, 6]) }, (_, at) => ({
        colour: colour(one(['#fde9fb', '#000000', '#ffffff'])),
        position: at * 16.5,
      })),
    },
    ink: colour(one(['#a3125f', '#14110f'])),
    published: next(2) === 0,
    homePosition: one([null, 0, 3, 41]),
  });
  const count = one([0, 1, 2, 4, 40]);
  const photos = [];
  for (let at = 0; at < count; at++) photos.push(await addPhoto(id, `${seed}-${at}`));
  // None, one or two of them marked, as the layout may or may not use them.
  const marked = [...new Set([next(count || 1), next(count || 1)])].slice(0, next(3));
  for (const [place, at] of marked.entries()) {
    if (photos[at]) await run('UPDATE photo SET home_position = ? WHERE id = ?', place, photos[at]);
  }
  if (photos[0]) {
    await run("UPDATE photo SET ink = '#112233' WHERE id = ?", photos[0]);
  }
  // Credits at any position, each person with roles in an order of their own.
  let position = next(3);
  for (const who of people.slice(0, one([0, 1, 3, 10]))) {
    const roles = [...ROLES].sort(() => next(3) - 1).slice(0, 1 + next(3));
    for (const role of roles) {
      await run('INSERT INTO credit VALUES (?, ?, ?, ?)', id, who, role, position);
      position += 1 + next(2);
    }
  }
  return id;
}

describe('saving the form as it loads', () => {
  it('changes nothing at all, whatever the series holds', async () => {
    const people = [];
    for (let at = 0; at < 10; at++) {
      const name = `Person ${'abcdefghij'[at]} "Invented" & Co`;
      people.push(valueOf(await peopleRepository(env.DB).create(person(name))));
    }
    const ids = [];
    for (let seed = 0; seed < 30; seed++) ids.push(await anySeries(seed, people));
    await aged();
    const before = await everything();

    for (const id of ids) {
      const response = await send(id, await loaded(id));
      expect([id, response.status]).toEqual([id, 303]);
    }

    expect(await everything()).toEqual(before);
  }, 60_000);
});

describe('one save', () => {
  let id: number;
  let first: number;
  let second: number;

  beforeEach(async () => {
    id = await add('Lilac', { homePosition: 0 });
    first = await addPhoto(id, 'one');
    second = await addPhoto(id, 'two');
  });

  const everyPart = () => ({
    title_es: 'Lila',
    category: 'test',
    layout: 'framed',
    ink: '#000000',
    home: '0',
    photo: [String(second), String(first)],
    opens: [String(second), String(first)],
    openingOrder: `${second},${first}`,
    row: ['0'],
    name: ['Ada Invented'],
    'roles-0': ['model'],
  });

  it('writes every part, and publishes with it when asked', async () => {
    const response = await save(id, everyPart(), 'publish');

    expect(response.headers.get('Location')).toBe(`/admin/series/${id}?saved=series`);
    const after = await stored(id);
    expect(after).toMatchObject({
      title: { es: 'Lila' },
      category: 'test',
      layout: 'framed',
      ink: '#000000',
      published: true,
      homePosition: null,
    });
    expect(after.photos.map((one) => one.id)).toEqual([second, first]);
    expect(await marks(id)).toEqual([second, first]);
    expect(after.credits.map(({ person }) => person.name)).toEqual(['Ada Invented']);
  });

  it.each([
    ['a title is missing', { title_es: '' }, 'save'],
    ['a colour is none', { colour0: 'red' }, 'save'],
    ['a row of the credits has no role', { 'roles-0': null }, 'publish'],
  ])('writes no part while %s, and keeps all that was typed', async (_why, wrong, action) => {
    const before = await everything();

    const response = await save(id, { ...everyPart(), ...wrong }, action);
    const body = await response.text();
    const kept = fieldsOfEditor(body);

    expect(response.status).toBe(422);
    expect(textOf(body)).toContain('Nothing was saved');
    expect(await everything()).toEqual(before);
    expect(kept.get('category')).toBe('test');
    expect(kept.get('name')).toBe('Ada Invented');
    expect(kept.getAll('photo')).toEqual([String(second), String(first)]);
    expect(kept.getAll('opens').sort()).toEqual([String(first), String(second)].sort());
  });
});

describe('what was changed elsewhere since the form was loaded', () => {
  let id: number;
  let first: number;

  beforeEach(async () => {
    id = await add('Lilac');
    first = await addPhoto(id, 'one');
  });

  it('is not written over: the page says so, keeps what was typed, and saves on asking again', async () => {
    const tab = await loaded(id);
    await save(id, { title_es: 'Otra' });
    const before = await everything();

    const response = await send(id, tab, { ink: '#000000' });
    const body = await response.text();

    expect(response.status).toBe(409);
    expect(textOf(body)).toContain('changed');
    expect(await everything()).toEqual(before);
    expect(valuesOf(body, 'ink')).toEqual(['#000000']);

    expect((await send(id, fieldsOfEditor(body))).status).toBe(303);
    expect(await stored(id)).toMatchObject({ ink: '#000000', title: { es: 'Lilac' } });
  });

  it('includes what the page of a photo changes', async () => {
    const second = await addPhoto(id, 'two');
    const tab = await loaded(id);
    await submit(`/admin/photos/${second}/move`, { by: '-1' });

    expect((await send(id, tab, { title_es: 'Otra' })).status).toBe(409);
    expect((await stored(id)).photos.map((one) => one.id)).toEqual([second, first]);
  });

  it('is told of also after a save that was refused', async () => {
    const tab = await loaded(id);
    await save(id, { title_es: 'Otra' });

    const refused = await send(id, tab, { colour0: 'red' });
    const again = await send(id, fieldsOfEditor(await refused.text()), { colour0: '#000000' });

    expect(again.status).toBe(409);
  });

  it('is assumed of a form that does not say what it was loaded with', async () => {
    const before = await everything();

    for (const mark of [null, 'nonsense']) {
      const response = await save(id, { title_es: 'Otra', mark });
      expect(response.status).toBe(409);
    }

    expect(await everything()).toEqual(before);
  });

  it('does not stop a form that would write nothing', async () => {
    const tab = await loaded(id);
    await save(id, { title_es: 'Otra' });

    expect((await send(id, tab, { title_es: 'Otra' })).status).toBe(303);
  });

  it('lets only one of two saves at the same moment through', async () => {
    const tab = await loaded(id);

    const answers = await Promise.all([
      send(id, tab, { title_es: 'Una' }),
      send(id, tab, { ink: '#000000' }),
    ]);

    expect(answers.map(({ status }) => status).sort()).toEqual([303, 409]);
    const after = await stored(id);
    expect(after.title.es === 'Una').not.toBe(after.ink === '#000000');
  });

  it('is not made by publishing', async () => {
    const tab = await loaded(id);
    await save(id, {}, 'publish');

    expect((await send(id, tab, { title_es: 'Otra' })).status).toBe(303);
    expect(await stored(id)).toMatchObject({ published: true, title: { es: 'Otra' } });
  });
});

describe('what happens by itself while the editor is open', () => {
  it('photos added keep their place, last, whatever order is saved', async () => {
    const id = await add('Lilac');
    const [one, two] = [await addPhoto(id, 'one'), await addPhoto(id, 'two')];
    const tab = await loaded(id);
    const three = await addPhoto(id, 'three');

    const response = await send(id, tab, { photo: [String(two), String(one)] });

    expect(response.status).toBe(303);
    expect((await stored(id)).photos.map(({ id }) => id)).toEqual([two, one, three]);
    expect(await marks(id)).toEqual([]);
  });

  it('the look taken from the first photo stays, unless one is chosen in that form', async () => {
    const id = await add('Lilac', NEUTRAL);
    const tab = await loaded(id);
    await addPhoto(id, 'one');
    await submit(`/admin/series/${id}/look/auto`, {
      direction: 'vertical',
      colour0: '#02080a',
      ink: '#a9dfe8',
    });

    expect((await send(id, tab, { title_es: 'Otra' })).status).toBe(303);
    expect(await stored(id)).toMatchObject({ ink: '#a9dfe8', title: { es: 'Otra' } });

    const older = new URLSearchParams(tab);
    older.set('title_es', 'Otra');
    expect((await send(id, older, { ink: '#ffffff' })).status).toBe(409);
  });
});

describe('the photos a series opens with, without the script', () => {
  let id: number;
  let ids: number[];

  beforeEach(async () => {
    id = await add('Lilac', { layout: 'single' });
    ids = [await addPhoto(id, 'one'), await addPhoto(id, 'two'), await addPhoto(id, 'three')];
  });

  const ticked = (...at: number[]) => at.map((one) => String(ids[one]));

  it('are not marked by saving the form as it loads', async () => {
    expect((await loaded(id)).getAll('opens')).toEqual(ticked(0));

    await save(id);

    expect(await marks(id)).toEqual([]);
  });

  it('push out the oldest when more are ticked than the layout has room for', async () => {
    await save(id, { opens: ticked(0, 2) });

    expect(await marks(id)).toEqual([ids[2]]);
  });

  it('stay as they are when every box is cleared', async () => {
    await save(id, { opens: ticked(1) });

    await save(id, { opens: null });

    expect(await marks(id)).toEqual([ids[1]]);
  });
});

describe('a button that moves or takes something out', () => {
  it.each(['earlier', 'later'])('saves nothing by itself: %s', async (action) => {
    const id = await add('Lilac');
    const photos = [await addPhoto(id, 'one'), await addPhoto(id, 'two')];
    const before = await everything();

    const moved = action === 'earlier' ? photos[1] : photos[0];
    const response = await save(id, { title_es: 'Otra' }, `${action}:${moved}`);
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(await everything()).toEqual(before);
    expect(fieldsOfEditor(body).getAll('photo')).toEqual([...photos].reverse().map(String));
    expect(valuesOf(body, 'title_es')).toEqual(['Otra']);
    expect(textOf(body)).toContain('Not saved yet');
  });
});

describe('a page of the editor opened before it had one form', () => {
  it.each(['details', 'look', 'look/colours', 'credits', 'publish', 'unpublish'])(
    'is told to open the series again, and nothing is written: %s',
    async (address) => {
      const id = await add('Lilac');
      await addPhoto(id, 'one');
      const before = await everything();

      const response = await submit(`/admin/series/${id}/${address}`, {
        title_es: 'Otra',
        colour0: '#000000',
      });
      const body = await response.text();

      expect(response.status).toBe(409);
      expect(body).toContain(`href="/admin/series/${id}"`);
      expect(await everything()).toEqual(before);
    },
  );
});

describe('the photo phones open with', () => {
  /** A series that opens with a horizontal photo, then two vertical ones. */
  async function opensWide() {
    const id = await add('Lilac', { layout: 'cover' });
    const photos = photoRepository(env.DB);
    const wide = valueOf(await photos.add(id, photo('wide', { width: 3000, height: 2000 })));
    return [id, wide, await addPhoto(id, 'a'), await addPhoto(id, 'b')] as const;
  }
  const body = async (id: number) => page(`/admin/series/${id}`);
  const onPhone = async (id: number) =>
    (await stored(id)).photos.filter((one) => one.onPhone).map((one) => one.id);
  const block = (html: string) =>
    tags(html, 'div').find((tag) => tag.includes('data-phone-choice'));
  const radios = (html: string) =>
    tags(html, 'input').filter((tag) => attribute(tag, 'name') === 'onPhone');
  const chosen = (html: string) =>
    radios(html)
      .filter((tag) => /\schecked/.test(tag))
      .map((tag) => attribute(tag, 'value'));
  const marked = (html: string) =>
    [...html.matchAll(/data-phone-mark[^>]*>([^<]*)</g)].map((found) => found[1]);
  const line = (html: string, name: string) =>
    tags(html, 'p').find((tag) => tag.includes(name)) ?? '';
  const cropLink = (html: string) => [
    '',
    line(html, 'data-phone-crop').includes('hidden') ? 'hidden' : undefined,
    /data-phone-crop.*?href="([^"]*)"/s.exec(html)?.[1],
  ];

  it('is offered while the series opens with a horizontal one, with the automatic one marked', async () => {
    const [id, , a, b] = await opensWide();
    const html = await body(id);

    expect(block(html)).not.toContain('hidden');
    expect(textOf(html)).toContain('Tap to choose what opens the series on');
    expect(radios(html).map((tag) => attribute(tag, 'value'))).toEqual(
      expect.arrayContaining(['', String(a), String(b)]),
    );
    expect(chosen(html)).toEqual(['']);
    expect(marked(html)).toEqual(['', 'Phone', '']);
    expect(cropLink(html)[1]).toBe('hidden');
    expect(line(html, 'data-phone-why')).not.toContain('hidden');
  });

  it('speaks of no other photo where there is no vertical one', async () => {
    const id = await add('Lilac', { layout: 'cover' });
    const photos = photoRepository(env.DB);
    const shape = { width: 3000, height: 2000 };
    const a = valueOf(await photos.add(id, photo('a', shape)));
    valueOf(await photos.add(id, photo('b', shape)));
    const words = textOf(await body(id));

    expect(words).toContain(
      'With no vertical photo, phones show almost all of this one. Tap one to fill the screen with it.',
    );
    expect(words).toContain('Automatic');
    expect(words).not.toContain('The first vertical one');
    let html = await body(id);
    expect(line(html, 'data-phone-none')).not.toContain('hidden');
    expect(line(html, 'data-phone-why')).toContain('hidden');
    expect(line(html, 'data-phone-crop')).toContain('hidden');

    await save(id, { onPhone: String(a) });
    html = await body(id);
    expect(line(html, 'data-phone-none')).toContain('hidden');
    expect(line(html, 'data-phone-crop')).not.toContain('hidden');
  });

  it('is put away while it opens with a vertical one', async () => {
    const id = await add('Lilac');
    await addPhoto(id, 'a');
    const html = await body(id);

    expect(block(html)).toContain('hidden');
    expect(marked(html)).toEqual(['']);
  });

  it('is chosen by its radio, and let go of by that of the first vertical one', async () => {
    const [id, , , b] = await opensWide();

    await save(id, { onPhone: String(b) });
    expect(await onPhone(id)).toEqual([b]);
    const html = await body(id);
    expect(chosen(html)).toEqual([String(b)]);
    expect(marked(html)).toEqual(['', '', 'Phone']);

    await save(id, { onPhone: '' });
    expect(await onPhone(id)).toEqual([]);
  });

  it('may be the horizontal one, with the way to the point that stays visible', async () => {
    const [id, wide] = await opensWide();

    await save(id, { onPhone: String(wide) });

    const html = await body(id);
    expect(cropLink(html)).toEqual(['', undefined, `/admin/photos/${wide}`]);
    // One line or the other, never both.
    expect(line(html, 'data-phone-why')).toContain('hidden');
  });

  it('stores nothing by a save of an untouched form, chosen or not', async () => {
    const [id, , a] = await opensWide();
    for (const typed of [{}, { onPhone: String(a) }]) {
      await save(id, typed);
      await aged();
      const before = await everything();

      await save(id);

      expect(await everything()).toEqual(before);
    }
  });

  it('keeps a choice while the series opens with a vertical one', async () => {
    const [id, , a, b] = await opensWide();
    await save(id, { onPhone: String(b) });

    await save(id, { opens: String(a), openingOrder: String(a), layout: 'single' });
    expect(block(await body(id))).toContain('hidden');
    await save(id);

    expect(await onPhone(id)).toEqual([b]);
  });

  it('is left alone by a form loaded before there was such a choice', async () => {
    const [id, , a] = await opensWide();
    const before = await loaded(id);
    before.delete('onPhone');

    const answer = await send(id, before, { title_es: 'Otro' });
    expect(answer.status).toBe(303);
    expect(await onPhone(id)).toEqual([]);

    await save(id, { onPhone: String(a) });
    const late = await send(id, before, { title_es: 'Tarde' });
    expect(late.status).toBe(409);
    expect((await send(id, fieldsOfEditor(await late.text()))).status).toBe(303);
    expect(await onPhone(id)).toEqual([a]);
  });

  it('is not written over by a form loaded before another was chosen', async () => {
    const [id, , a, b] = await opensWide();
    const old = await loaded(id);
    await save(id, { onPhone: String(a) });

    const answer = await send(id, old, { onPhone: String(b) });

    expect(answer.status).toBe(409);
    expect(await onPhone(id)).toEqual([a]);
  });

  it('is kept as typed by the buttons that move a photo', async () => {
    const [id, , , b] = await opensWide();

    const answer = await send(id, await loaded(id), { onPhone: String(b) }, `earlier:${b}`);

    expect(chosen(await answer.text())).toEqual([String(b)]);
  });
});
