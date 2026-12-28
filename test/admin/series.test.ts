import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { peopleRepository } from '../../src/data/people';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
import {
  attribute,
  chosenIn,
  get,
  page,
  submit,
  tags,
  textOf,
  valuesOf,
} from '../support/admin-client';
import { person, photo, series } from '../support/builders';
import { ROLES } from '../../src/domain/credits';
import { NEUTRAL } from '../../src/domain/own-look';
import { freshDatabase } from '../support/database';
import { valueOf } from '../support/result';

const all = () => seriesRepository(env.DB);
const add = async (name: string, overrides = {}) =>
  valueOf(await all().create(series(name, overrides)));
const addPhoto = async (id: number, key: string, overrides = {}) =>
  valueOf(await photoRepository(env.DB).add(id, photo(key, overrides)));
const stored = async (id: number) => {
  const found = await all().findById(id);
  if (!found) throw new Error(`No series ${id}`);
  return found;
};
const titles = async () => (await all().listAll()).map(({ title }) => title.es);
/** Text that would be markup if it were not escaped. */
const HOSTILE = '"><script>alert(1)</script>';
const unescaped = (body: string) => body.includes('<script>alert');

beforeEach(async () => {
  await freshDatabase();
});

describe('the list of series', () => {
  it('shows each on its paper, with its cover, category, state and number of photos', async () => {
    const id = await add('Lilac');
    await addPhoto(id, 'one');
    await add('Shown', { published: true, category: 'editorial' });

    const body = await page('/admin');
    const text = textOf(body);

    expect(text).toMatch(/Lilac Beauty Draft 1 photo/);
    expect(text).toMatch(/Shown Editorial Published 0 photos/);
    expect(textOf(body.slice(body.indexOf('<main')))).not.toContain('\u00b7');
    // A draft stands out by more than its word.
    expect(body.match(/class="draft"/g)).toHaveLength(1);
    expect(body).toContain('src="/admin/files/one/480.webp"');
    expect(body).toMatch(/\.t\d+\{background:#fde9fb;color:#a3125f[;}]/);
    expect(body).toContain('href="/admin/series/new"');
    expect(body).not.toMatch(/ style="/);
  });

  it('calls a test shot by its name', async () => {
    await add('Lilac', { category: 'test' });

    expect(textOf(await page('/admin'))).toMatch(/Lilac Test shot Draft/);
  });

  it('names each button of a move after its series', async () => {
    await add('Lilac');
    await add('Gloss');

    const names = tags(await page('/admin'), 'button').map((tag) => attribute(tag, 'aria-label'));

    expect(names).toEqual(['Move Lilac up', 'Move Lilac down', 'Move Gloss up', 'Move Gloss down']);
  });

  it('moves a series up and down', async () => {
    await add('A');
    const b = await add('B');
    await add('C');

    const up = await submit('/admin/series/move', { id: String(b), by: '-1' });
    expect([up.status, up.headers.get('Location')]).toEqual([303, '/admin?saved=order']);
    expect(await titles()).toEqual(['B', 'A', 'C']);

    await submit('/admin/series/move', { id: String(b), by: '1' });
    expect(await titles()).toEqual(['A', 'B', 'C']);
  });

  it('takes a whole new order, all or nothing', async () => {
    await add('A');
    await add('B');

    expect((await submit('/admin/series/order', { ids: ['2', '1'] })).status).toBe(303);
    expect(await titles()).toEqual(['B', 'A']);
    expect((await submit('/admin/series/order', { ids: ['1'] })).status).toBe(422);
    expect(await titles()).toEqual(['B', 'A']);
  });

  it('answers a script that asks for JSON with JSON', async () => {
    await add('A');
    await add('B');
    const order = async (ids: string[]) => {
      const accept = { Accept: 'application/json' };
      const response = await submit('/admin/series/order', { ids }, accept);
      return [response.status, await response.json()];
    };

    expect(await order(['2', '1'])).toEqual([200, { ok: true }]);
    expect(await titles()).toEqual(['B', 'A']);
    expect(await order(['1'])).toEqual([
      422,
      { error: expect.stringContaining('list has changed') as string },
    ]);
  });

  it('escapes what was typed', async () => {
    await add(HOSTILE, { slug: 'hostile' });

    expect(unescaped(await page('/admin'))).toBe(false);
  });
});

describe('a new series', () => {
  const create = (es: string, en = 'Red gloss', category = 'beauty') =>
    submit('/admin/series/new', { title_es: es, title_en: en, category });

  it('is a draft on neutral paper, and opens in the editor', async () => {
    const response = await create(' Gloss rojo ');

    expect(response.status).toBe(303);
    expect(response.headers.get('Location')).toBe('/admin/series/1');
    expect(await stored(1)).toMatchObject({
      slug: 'gloss-rojo',
      title: { es: 'Gloss rojo', en: 'Red gloss' },
      layout: 'single',
      published: false,
      homePosition: null,
      paper: { stops: [{ colour: '#ffffff' }] },
      ink: '#14110f',
    });
  });

  it('can be created twice at once, each at an address of its own', async () => {
    const create = () =>
      submit('/admin/series/new', { title_es: 'Lila', title_en: 'Lilac', category: 'beauty' });

    const answers = await Promise.all([create(), create()]);

    expect(answers.map(({ status }) => status)).toEqual([303, 303]);
    expect((await all().listAll()).map(({ slug }) => slug).sort()).toEqual(['lila', 'lila-2']);
  });

  it('takes no title above 120 characters', async () => {
    const response = await submit('/admin/series/new', {
      title_es: 'a'.repeat(121),
      title_en: 'b'.repeat(121),
      category: 'beauty',
    });

    expect(response.status).toBe(422);
    expect(textOf(await response.text())).toContain('At most 120 characters');
    expect(await titles()).toEqual([]);
  });

  it('gets an address of its own when the title is taken', async () => {
    await create('Gloss');
    await create('Gloss');

    expect((await stored(2)).slug).toBe('gloss-2');
  });

  it.each([
    ['title_es', ['', 'Red'], 'Write the title'],
    ['title_en', ['Rojo', ' '], 'Write the title'],
    ['title_es', ['???', 'Red'], 'needs a letter or a number'],
  ])('is refused beside %s, keeping what was typed', async (_field, [es, en], message) => {
    const response = await create(es ?? '', en, 'editorial');
    const body = await response.text();

    expect(response.status).toBe(422);
    expect(textOf(body)).toContain(message);
    expect(valuesOf(body, 'title_es')).toEqual([es]);
    expect(valuesOf(body, 'title_en')).toEqual([en]);
    expect(chosenIn(body, 'category')).toEqual(['editorial']);
    expect(await titles()).toEqual([]);
  });

  it('escapes what was typed', async () => {
    const body = await (await create('', HOSTILE)).text();

    expect(unescaped(body)).toBe(false);
  });

  it('has a form', async () => {
    expect((await get('/admin/series/new')).status).toBe(200);
  });
});

describe('the editor', () => {
  it('has its sections, and says whether the series is on the site', async () => {
    const id = await add('Lilac');
    const body = await page(`/admin/series/${id}`);

    for (const section of ['photos', 'look', 'details', 'credits', 'publish', 'delete']) {
      expect(body).toContain(`id="${section}"`);
      expect(body).toContain(`href="#${section}"`);
    }
    expect(textOf(body)).toContain('Draft');
    expect(textOf(body)).not.toContain('as soon as you save');

    await all().update(id, series('Lilac', { published: true }));

    expect(textOf(await page(`/admin/series/${id}`))).toContain('as soon as you save');
  });

  it('loads the script of the admin, which the previews do without', async () => {
    const id = await add('Lilac');

    expect(await page(`/admin/series/${id}`)).toContain('<script src="/admin.js" defer');
    expect(await page('/admin/preview/series/lilac')).not.toContain('/admin.js');
  });

  it('is not there for a series that does not exist', async () => {
    expect((await get('/admin/series/9')).status).toBe(404);
    expect((await submit('/admin/series/9/details', {})).status).toBe(404);
  });
});

describe('details', () => {
  const details = {
    title_es: 'Lila',
    title_en: 'Lilac',
    category: 'test',
    publication: ' Invented Magazine ',
    slug: 'lilac-two',
  };
  let id: number;

  beforeEach(async () => {
    id = await add('Lilac');
  });

  it('are saved, and said to be', async () => {
    const response = await submit(`/admin/series/${id}/details`, details);

    expect(response.status).toBe(303);
    expect(response.headers.get('Location')).toBe(`/admin/series/${id}?saved=details#details`);
    expect(await stored(id)).toMatchObject({
      title: { es: 'Lila', en: 'Lilac' },
      category: 'test',
      publication: 'Invented Magazine',
      slug: 'lilac-two',
    });
    expect(textOf(await page(`/admin/series/${id}?saved=details`))).toContain('Saved');
  });

  it.each([
    ['title_es', 120],
    ['title_en', 120],
    ['publication', 200],
  ])('take, as %s, %i characters and no more', async (field, most) => {
    const send = (length: number) =>
      submit(`/admin/series/${id}/details`, {
        ...details,
        slug: 'lilac',
        [field]: 'a'.repeat(length),
      });

    const refused = await send(most + 1);
    expect(textOf(await refused.text())).toContain(
      `At most ${most} characters. This has ${most + 1}.`,
    );
    expect((await send(most)).status).toBe(303);
  });

  it('keep the publication of a post without the field, and clear it when it is empty', async () => {
    const { publication, ...without } = details;
    await submit(`/admin/series/${id}/details`, details);

    expect((await submit(`/admin/series/${id}/details`, without)).status).toBe(303);
    expect((await stored(id)).publication).toBe(publication.trim());

    await submit(`/admin/series/${id}/details`, { ...details, publication: '' });
    expect((await stored(id)).publication).toBeNull();
  });

  it('make an address from the title when it is left empty', async () => {
    await submit(`/admin/series/${id}/details`, { ...details, slug: '' });

    expect((await stored(id)).slug).toBe('lila');
  });

  it.each([
    [{ title_es: '' }, 'Write the title'],
    [{ slug: 'Not an address' }, 'small letters'],
    [{ slug: 'taken' }, 'already has this address'],
    [{ category: 'other' }, 'Choose one'],
  ])('are refused for %o, keeping what was typed', async (change, message) => {
    await add('Taken');

    const response = await submit(`/admin/series/${id}/details`, { ...details, ...change });
    const body = await response.text();

    expect(response.status).toBe(422);
    expect(textOf(body)).toContain(message);
    expect(valuesOf(body, 'publication')).toEqual([details.publication]);
    expect(body).toContain('aria-invalid="true"');
    expect((await stored(id)).slug).toBe('lilac');
  });

  it('warn that a published address is linked to', async () => {
    const shown = await add('Shown', { published: true });

    expect(textOf(await page(`/admin/series/${shown}`))).toContain('old links will stop working');
    expect(textOf(await page(`/admin/series/${id}`))).not.toContain('old links');
  });

  it('escape what was typed', async () => {
    const response = await submit(`/admin/series/${id}/details`, {
      ...details,
      title_es: HOSTILE,
      publication: HOSTILE,
      slug: HOSTILE,
    });

    expect(unescaped(await response.text())).toBe(false);
  });
});

describe('the look', () => {
  const look = {
    layout: 'framed',
    direction: 'horizontal',
    colour0: '#112233',
    position0: '10',
    use1: 'on',
    colour1: '#445566',
    position1: '90',
    colour2: '#778899',
    position2: '',
    ink: '#FFFFFF',
    feather: '17',
  };
  let id: number;

  beforeEach(async () => {
    id = await add('Lilac');
  });

  const save = (changes: Record<string, string> = {}) =>
    submit(`/admin/series/${id}/look`, { ...look, ...changes });

  it('is saved, with only the colours in use', async () => {
    const response = await save();

    expect(response.headers.get('Location')).toBe(`/admin/series/${id}?saved=look#look`);
    expect(await stored(id)).toMatchObject({
      layout: 'framed',
      ink: '#ffffff',
      feather: 17,
      paper: {
        direction: 'horizontal',
        stops: [
          { colour: '#112233', position: 10 },
          { colour: '#445566', position: 90 },
        ],
      },
    });
  });

  it('spreads colours that have no position evenly', async () => {
    await save({ position0: '', position1: '', use2: 'on' });

    expect((await stored(id)).paper.stops.map(({ position }) => position)).toEqual([0, 50, 100]);
  });

  it('keeps every colour of a paper that has more than four', async () => {
    const colours = Array.from({ length: 6 }, (_, index): [string, string][] => [
      [`use${index}`, 'on'],
      [`colour${index}`, '#101010'],
      [`position${index}`, String(index * 10)],
    ]);
    await save(Object.fromEntries(colours.flat()));

    const body = await page(`/admin/series/${id}`);

    expect((await stored(id)).paper.stops).toHaveLength(6);
    expect(valuesOf(body, 'position5')).toEqual(['50']);
  });

  it.each([
    [{ layout: 'mosaic' }, 'Choose one'],
    [{ direction: 'up' }, 'Choose one'],
    [{ colour0: 'red' }, 'like #a3125f'],
    [{ position1: '5' }, 'from 0 to 100'],
    [{ position1: '101' }, 'from 0 to 100'],
    [{ position1: 'x' }, 'from 0 to 100'],
    [{ ink: 'javascript:alert(1)' }, 'like #a3125f'],
    [{ feather: '31' }, 'from 0 to 30'],
    [{ feather: '2.5' }, 'from 0 to 30'],
    [{ feather: '' }, 'from 0 to 30'],
  ])('is refused for %o, keeping what was typed', async (change, message) => {
    const response = await save(change);
    const body = await response.text();

    expect(response.status).toBe(422);
    expect(textOf(body)).toContain(message);
    expect(valuesOf(body, 'position0')).toEqual(['10']);
    expect((await stored(id)).layout).toBe('single');
  });

  it('folds away the colours that are not in use, under Add a colour', async () => {
    const folded = async () => {
      const body = await page(`/admin/series/${id}`);
      const [inside = ''] = /<details class="more-stops">[\s\S]*?<\/details>/.exec(body) ?? [];
      const stops = (part: string) =>
        [...part.matchAll(/data-stop="(\d)"/g)].map(([, row]) => Number(row));
      return { all: stops(body), folded: stops(inside), summary: textOf(inside) };
    };

    expect(await folded()).toMatchObject({ all: [0, 1, 2, 3], folded: [1, 2, 3] });
    expect((await folded()).summary).toContain('Add a colour');

    // Those in use stay out, wherever they stand.
    await save({ use1: '', use2: 'on' });
    expect((await folded()).folded).toEqual([3]);
  });

  it('says whether the ink can be read', async () => {
    expect(textOf(await page(`/admin/series/${id}`))).toMatch(/easy to read/i);

    await save({ ink: '#112233' });

    expect(textOf(await page(`/admin/series/${id}`))).toMatch(/hard to read/i);
  });
});

describe('credits', () => {
  let id: number;

  beforeEach(async () => {
    id = await add('Lilac');
    valueOf(await peopleRepository(env.DB).create(person('Ada Invented')));
  });

  /** A row of the form: the roles ticked, apart with spaces, and the name. */
  type Row = [roles: string, name: string];
  const save = (rows: Row[], action = 'save') =>
    submit(`/admin/series/${id}/credits`, {
      row: rows.map((_, at) => String(at)),
      name: rows.map(([, name]) => name),
      ...Object.fromEntries(
        rows.map(([roles], at) => [`roles-${at}`, roles.split(' ').filter(Boolean)]),
      ),
      action,
    });
  const credits = async () =>
    (await stored(id)).credits.map(({ role, person: who }) => `${role}:${who.name}`);
  const editor = async () => page(`/admin/series/${id}`);
  /** The roles ticked in each row of a page. */
  const ticked = (body: string) =>
    [...body.matchAll(/<li data-row[^>]*>([\s\S]*?)<\/li>/g)].map(([, row = '']) =>
      tags(row, 'input')
        .filter((tag) => attribute(tag, 'type') === 'checkbox' && / checked/.test(tag))
        .map((tag) => attribute(tag, 'value') ?? ''),
    );
  const names = (body: string) =>
    tags(body, 'input')
      .filter((tag) => attribute(tag, 'name') === 'name')
      .map((tag) => attribute(tag, 'value') ?? '');
  const rows: Row[] = [
    ['model', 'ada invented'],
    ['makeup hair', 'Bo Invented'],
    ['hair', ''],
  ];

  it('are saved by name, known people found and new ones made', async () => {
    const response = await save(rows);

    expect(response.headers.get('Location')).toBe(`/admin/series/${id}?saved=credits#credits`);
    expect(await credits()).toEqual([
      'model:Ada Invented',
      'makeup:Bo Invented',
      'hair:Bo Invented',
    ]);
    expect(await peopleRepository(env.DB).list()).toHaveLength(2);
  });

  it('load as one row for each person with all their roles, in the order kept', async () => {
    const bo = valueOf(await peopleRepository(env.DB).create(person('Bo Invented')));
    // As they were saved before a row could have several roles.
    valueOf(
      await all().setCredits(id, [
        { personId: bo, role: 'hair' },
        { personId: 1, role: 'model' },
        { personId: bo, role: 'makeup' },
      ]),
    );

    const body = await editor();

    expect(names(body)).toEqual(['Bo Invented', 'Ada Invented', '']);
    expect(ticked(body)).toEqual([['makeup', 'hair'], ['model'], []]);
  });

  /** The people of each role, in the order kept. */
  const byRole = async () => {
    const found = (await stored(id)).credits;
    return Object.fromEntries(
      ROLES.map((role) => [
        role,
        found.filter((one) => one.role === role).map((one) => one.person.name),
      ]),
    );
  };

  /** What the credits form of a page sends when it is saved untouched. */
  const fieldsOfForm = (body: string) => {
    const form = /<form[^>]*data-credits[^>]*>([\s\S]*?)<\/form>/.exec(body)?.[1] ?? '';
    const fields: Record<string, string[]> = {};
    for (const tag of tags(form, 'input')) {
      const name = attribute(tag, 'name') ?? '';
      if (attribute(tag, 'type') === 'checkbox' && !/ checked/.test(tag)) continue;
      (fields[name] ??= []).push(attribute(tag, 'value') ?? '');
    }
    return { ...fields, action: 'save' };
  };

  it('are not changed by saving the form as it loads, whatever order they were in', async () => {
    const people = [1];
    for (const name of ['Bea Invented', 'Cy Invented', 'Dee Invented']) {
      people.push(valueOf(await peopleRepository(env.DB).create(person(name))));
    }
    // A sequence that is the same every run.
    let seed = 7;
    const below = (limit: number) => (seed = (seed * 48271) % 2147483647) % limit;
    const all40 = people.flatMap((personId) =>
      ROLES.slice(0, 4).map((role) => ({ personId, role })),
    );

    for (let round = 0; round < 25; round++) {
      const left = [...all40];
      const credits = Array.from(
        { length: 2 + below(7) },
        () => left.splice(below(left.length), 1)[0] as (typeof all40)[number],
      );
      valueOf(await all().setCredits(id, credits));
      const before = await byRole();

      const response = await submit(`/admin/series/${id}/credits`, fieldsOfForm(await editor()));

      expect(response.status, JSON.stringify(credits)).toBe(303);
      expect(await byRole(), JSON.stringify(credits)).toEqual(before);
    }
  });

  it.each([
    ['up:1', ['makeup', 'hair', 'model']],
    ['down:0', ['makeup', 'hair', 'model']],
    ['remove:0', ['makeup', 'hair']],
  ])('move and go as asked: %s', async (action, roles) => {
    await save(rows, action);

    expect((await stored(id)).credits.map(({ role }) => role)).toEqual(roles);
  });

  it('are offered with the names known, and one empty row to add to', async () => {
    await save(rows);
    const body = await editor();

    expect(body).toContain('<datalist id="people">');
    const inputs = tags(body, 'input').filter((tag) => attribute(tag, 'name') === 'name');
    expect(inputs.map((tag) => attribute(tag, 'list'))).toEqual(['people', 'people', 'people']);
    expect(body).toContain('<option value="Bo Invented">');
    expect(names(body)).toEqual(['Ada Invented', 'Bo Invented', '']);
    // Nothing is chosen for a person who is not there yet.
    expect(ticked(body)).toEqual([['model'], ['makeup', 'hair'], []]);
    const said = textOf(body);
    for (const row of [1, 2, 3]) {
      expect(said).toContain(`Name of person ${row}`);
      expect(said).toContain(`Roles of person ${row}`);
    }
    expect(said).toContain('Model Agency Makeup Hair Styling Retouch');
  });

  it.each([
    [[['model', '???']], 'needs a letter or a number'],
    [
      [
        ['model', 'Bo'],
        ['model hair', 'bo'],
      ],
      'twice',
    ],
    [[['chef', 'Bo']], 'Tick at least one role'],
    [[['', 'Bo']], 'Tick at least one role'],
  ] as [Row[], string][])('are refused as a whole for %o', async (bad, message) => {
    await save([['retouch', 'Ada Invented']]);

    const response = await save([['hair styling', 'Cy Invented'], ...bad]);
    const body = await response.text();

    expect(response.status).toBe(422);
    expect(textOf(body)).toContain(message);
    expect(names(body)[0]).toBe('Cy Invented');
    expect(ticked(body)[0]).toEqual(['hair', 'styling']);
    expect(await credits()).toEqual(['retouch:Ada Invented']);
    expect(await peopleRepository(env.DB).list()).toHaveLength(1);
  });

  it('says what is missing beside the row that lacks it', async () => {
    const body = await (
      await save([
        ['model', 'Bo'],
        ['', 'Cy'],
      ])
    ).text();

    const [first = '', second = ''] = [...body.matchAll(/<li data-row[\s\S]*?<\/li>/g)].map(String);
    expect(first).not.toContain('class="error"');
    expect(second).toContain('Tick at least one role');
  });

  it('refuses the form of a page opened before this one, and keeps what is stored', async () => {
    await save([['retouch', 'Ada Invented']]);

    // That form sent a role and a name for each row, and nothing else.
    const response = await submit(`/admin/series/${id}/credits`, {
      role: ['model', 'makeup'],
      name: ['Ada Invented', ''],
      action: 'save',
    });

    expect(response.status).toBe(422);
    expect(await credits()).toEqual(['retouch:Ada Invented']);
  });

  it('can be saved twice at once with a new name, which makes one person', async () => {
    const answers = await Promise.all([
      save([['model', 'Cy Invented']]),
      save([['model', 'Cy Invented']]),
    ]);

    expect(answers.map(({ status }) => status)).toEqual([303, 303]);
    expect(await credits()).toEqual(['model:Cy Invented']);
    // Beside the one who was known before.
    expect((await peopleRepository(env.DB).list()).map(({ name }) => name)).toEqual([
      'Ada Invented',
      'Cy Invented',
    ]);
  });

  it('saves what was typed when another person is asked for, and gives a new row', async () => {
    const response = await save([['model', 'Cy Invented']], 'add');

    expect(response.headers.get('Location')).toBe(`/admin/series/${id}?saved=credits#credits`);
    expect(await credits()).toEqual(['model:Cy Invented']);
    const body = await editor();
    expect(textOf(body)).toContain('Add a person');
    expect(names(body)).toEqual(['Cy Invented', '']);
  });

  it('escape a name', async () => {
    await save([['model', `Zed ${HOSTILE}`]]);

    expect(unescaped(await editor())).toBe(false);
  });
});

describe('where a series was published', () => {
  it('is asked for as the magazine, with what that means', async () => {
    const id = await add('Lilac');

    const body = textOf(await page(`/admin/series/${id}`));

    expect(body).toContain(
      'Magazine Only if a magazine published it: its name, and the issue if you like.',
    );
    expect(body).toContain('It is shown in the credits.');
    expect(body).not.toContain('Publication (optional)');
  });
});

describe('publishing', () => {
  let id: number;

  beforeEach(async () => {
    id = await add('Lilac');
  });

  const published = async () => (await stored(id)).published;

  it('is refused for a series without photos', async () => {
    const response = await submit(`/admin/series/${id}/publish`);

    expect(response.status).toBe(422);
    expect(textOf(await response.text())).toContain('at least one photo');
    expect(await published()).toBe(false);
  });

  it('is never blocked by a warning, and can be undone', async () => {
    await addPhoto(id, 'one', { alt: { es: '', en: '' } });
    const body = textOf(await page(`/admin/series/${id}`));
    expect(body).toContain('without a description');
    expect(body).toContain('No credits');

    const response = await submit(`/admin/series/${id}/publish`);
    expect(response.headers.get('Location')).toBe(`/admin/series/${id}?saved=publish#publish`);
    expect(await published()).toBe(true);

    await submit(`/admin/series/${id}/unpublish`);
    expect(await published()).toBe(false);
  });

  const rack = async () => (await all().listRack()).map(({ slug }) => slug);
  const section = async () => {
    const body = await page(`/admin/series/${id}`);
    return body.slice(body.indexOf('<section id="publish"'), body.indexOf('<section id="delete"'));
  };
  const homeBox = async () =>
    tags(await section(), 'input').find((tag) => attribute(tag, 'name') === 'home');

  it('offers to put it on the home page too, ticked', async () => {
    await addPhoto(id, 'one');

    expect(await homeBox()).toMatch(/type="checkbox".* checked/);
    expect(textOf(await section())).toContain('Show it on the home page too');
    expect(textOf(await section())).not.toContain('Not on the home page');
  });

  it('places it last on the home page when asked', async () => {
    await addPhoto(id, 'one');
    await addPhoto(await add('First', { published: true, homePosition: 0 }), 'two');
    await add('Waiting', { homePosition: 4 });

    await submit(`/admin/series/${id}/publish`, { home: 'on' });

    expect(await published()).toBe(true);
    expect((await all().listAll()).map((one) => [one.slug, one.homePosition])).toEqual([
      ['lilac', 5],
      ['first', 0],
      ['waiting', 4],
    ]);
    expect(await rack()).toEqual(['first', 'lilac']);
  });

  it('leaves it off the home page when the box is cleared', async () => {
    await addPhoto(id, 'one');

    await submit(`/admin/series/${id}/publish`);

    expect(await rack()).toEqual([]);
    expect(await homeBox()).toBeUndefined();
    expect(textOf(await section())).toContain('Not on the home page');
  });

  it('says instead that it is there already, and keeps its place through it all', async () => {
    const other = await add('First', { published: true, homePosition: 1 });
    await all().update(id, series('Lilac', { homePosition: 0 }));
    await addPhoto(id, 'one');
    await addPhoto(other, 'two');

    expect(await homeBox()).toBeUndefined();
    expect(textOf(await section())).toContain('It is on the home page');

    const again = await submit(`/admin/series/${id}/publish`, { home: 'on' });
    expect(again.status).toBe(303);
    expect(await rack()).toEqual(['lilac', 'first']);
    await submit(`/admin/series/${id}/unpublish`);
    expect((await stored(id)).homePosition).toBe(0);
  });

  it('keeps the box as it was left when it refuses', async () => {
    const response = await submit(`/admin/series/${id}/publish`);
    const body = await response.text();

    const box = tags(body, 'input').find((tag) => attribute(tag, 'name') === 'home');
    expect(box).not.toContain('checked');
  });

  it('warns first that the colours are those of a new series, with the ways to change', async () => {
    await all().update(id, series('Lilac', NEUTRAL));
    await addPhoto(id, 'one');

    const body = await section();
    const first = body.slice(body.indexOf('<li>'), body.indexOf('</li>'));
    const [button = ''] = tags(first, 'button');

    expect(textOf(first)).toContain('still white');
    expect(textOf(first)).toContain('Use the colours of my photo');
    // It needs the script, which shows it.
    expect(button).toContain('hidden');
    expect(attribute(button, 'data-take-colours')).toBe(`/admin/series/${id}/look/colours`);
    expect(tags(first, 'a').map((tag) => attribute(tag, 'href'))).toEqual(['#look']);
  });

  it('links to the previews', async () => {
    const links = tags(await page(`/admin/series/${id}`), 'a').map((tag) => attribute(tag, 'href'));

    for (const path of ['home/lilac', 'series/lilac', 'en/home/lilac', 'en/series/lilac']) {
      expect(links).toContain(`/admin/preview/${path}`);
    }
  });
});

describe('deleting a series', () => {
  let id: number;

  beforeEach(async () => {
    id = await add('Lilac');
    await addPhoto(id, 'one');
    await env.PHOTOS.put('masters/one.jpg', 'bytes');
    await env.PHOTOS.put('sizes/one/480.webp', 'bytes');
  });

  it('is asked on a page of its own, which says what will be lost', async () => {
    const response = await get(`/admin/series/${id}/delete`);

    expect(textOf(await response.text())).toContain('1 photo');
    expect((await stored(id)).photos).toHaveLength(1);
  });

  it('removes the series and then its files', async () => {
    const response = await submit(`/admin/series/${id}/delete`);

    expect(response.headers.get('Location')).toBe('/admin?saved=deleted');
    expect(await titles()).toEqual([]);
    expect((await env.PHOTOS.list()).objects).toEqual([]);
  });
});
