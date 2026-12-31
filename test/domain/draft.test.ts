import { describe, expect, it } from 'vitest';
import { applyEdit, readDraft, type Editable } from '../../src/domain/draft';
import { NEUTRAL } from '../../src/domain/own-look';
import { colour, person, photo, series } from '../support/builders';

const ada = person('Ada Invented');

/** A stored series of three upright photos, with one person credited. */
function stored(overrides: Partial<Editable> = {}): Editable {
  return {
    ...series('Lila', { publication: 'Invented Magazine' }),
    photos: [1, 2, 3].map((id) => ({ ...photo(`photo-${id}`), id })),
    credits: [{ role: 'model', person: ada }],
    ...overrides,
  };
}

type Typed = Record<string, string | string[]>;

/** The fields of the editor as it loads for `stored()`, but for what is given. */
function form(changes: Typed = {}, without: string[] = []): URLSearchParams {
  const loaded: Typed = {
    title_es: 'Lila',
    own_en: '0',
    title_en: 'Lila',
    category: 'beauty',
    publication: 'Invented Magazine',
    slug: 'lila',
    home: '0',
    layout: 'single',
    direction: 'vertical',
    colour0: '#fde9fb',
    position0: '0',
    ink: '#a3125f',
    feather: '8',
    photo: ['1', '2', '3'],
    opens: '1',
    openingOrder: '',
    credits: '1',
    row: ['0', '1'],
    name: ['Ada Invented', ''],
    'roles-0': 'model',
    ...changes,
  };
  const values = new URLSearchParams();
  for (const [name, value] of Object.entries(loaded)) {
    if (without.includes(name)) continue;
    for (const one of [value].flat()) values.append(name, one);
  }
  return values;
}

const edit = (changes: Typed = {}, series = stored()) => readDraft(series, form(changes));
const nothing = { edit: { series: {} }, problems: [] };

describe('a draft of the form', () => {
  it('changes nothing when it is as it loaded', () => {
    expect(edit()).toEqual(nothing);
  });

  it('changes nothing that the form does not send', () => {
    expect(readDraft(stored(), new URLSearchParams())).toEqual(nothing);
    expect(readDraft(stored({ homePosition: 3 }), new URLSearchParams())).toEqual(nothing);
  });

  it('keeps the magazine of a series that is no editorial, and clears an empty one', () => {
    expect(readDraft(stored(), form({}, ['publication']))).toEqual(nothing);
    expect(edit({ publication: ' ' }).edit.series).toEqual({ publication: null });
  });

  it('changes what differs alone', () => {
    const changed = edit({
      title_es: ' Rojo ',
      category: 'test',
      ink: '#000000',
      feather: '12',
    });

    expect(changed.problems).toEqual([]);
    expect(changed.edit.series).toEqual({
      // Unticked, the English title is the Spanish one.
      title: { es: 'Rojo', en: 'Rojo' },
      category: 'test',
      ink: '#000000',
      feather: 12,
    });
  });

  it('takes another title in English where it is asked for', () => {
    expect(edit({ own_en: ['0', '1'], title_en: 'Lilac' }).edit.series).toEqual({
      title: { es: 'Lila', en: 'Lilac' },
    });
  });

  it('makes an address from the title when it is left empty', () => {
    expect(edit({ slug: '', title_es: 'Rojo' }).edit.series.slug).toBe('rojo');
  });

  it.each([
    [{ title_es: '' }, 'title_es', 'title'],
    [{ title_es: '???' }, 'title_es', 'unsluggable'],
    [{ own_en: ['0', '1'], title_en: ' ' }, 'title_en', 'title'],
    [{ title_es: 'a'.repeat(121) }, 'title_es', 'tooLong'],
    [{ publication: 'a'.repeat(201) }, 'publication', 'tooLong'],
    [{ slug: 'Not an address' }, 'slug', 'slug'],
    [{ category: 'other' }, 'category', 'choice'],
    [{ layout: 'mosaic' }, 'layout', 'choice'],
    [{ direction: 'up' }, 'direction', 'choice'],
    [{ colour0: 'red' }, 'colour0', 'colour'],
    [{ position0: '101' }, 'paper', 'positions'],
    [{ ink: 'ice' }, 'ink', 'colour'],
    [{ feather: '2.5' }, 'feather', 'feather'],
    [{ feather: '31' }, 'feather', 'feather'],
  ] as [Typed, string, string][])('cannot read %o, and leaves it', (typed, field, kind) => {
    const found = edit(typed);

    expect(found.problems.map((one) => [one.field, one.kind])).toContainEqual([field, kind]);
    expect(found.edit.series).not.toHaveProperty(field === 'paper' ? 'paper' : field);
  });

  it('never refuses what is as stored, whatever today’s limits say', () => {
    const long = 'a'.repeat(300);
    const found = readDraft(stored({ publication: long }), form({ publication: long }));

    expect(found).toEqual(nothing);
  });

  it('gives and takes the place on the home page', () => {
    expect(edit({ home: ['0', '1'] }).edit.onHome).toBe(true);
    expect(edit({}, stored({ homePosition: 4 })).edit.onHome).toBe(false);
    expect(edit({ home: ['0', '1'] }, stored({ homePosition: 4 }))).toEqual(nothing);
  });

  it('orders the photos, those it does not know keeping their place at the end', () => {
    expect(edit({ photo: ['3', '1', '2'] }).edit.order).toEqual([3, 1, 2]);
    // Added since the form was loaded, or deleted since.
    expect(edit({ photo: ['2', '1'] }).edit.order).toEqual([2, 1, 3]);
    expect(edit({ photo: ['9', '1', '2', '2'] }).edit.order).toBeUndefined();
  });
});

describe('the opening photos of a draft', () => {
  const marked = (places: (number | null)[]) =>
    stored({
      photos: places.map((homePosition, at) => ({
        ...photo(`photo-${at + 1}`, { homePosition }),
        id: at + 1,
      })),
    });

  it('store nothing while they are not touched', () => {
    expect(edit({ opens: '1' })).toEqual(nothing);
    // As the layout being chosen would pick others by itself.
    expect(edit({ layout: 'pair', opens: '1' }).edit.openings).toBeUndefined();
    // Marks left from a layout with more room are kept.
    expect(readDraft(marked([1, 0]), form({ photo: ['1', '2'], opens: ['1', '2'] })).edit).toEqual({
      series: {},
    });
  });

  it('are those tapped, in the order tapped', () => {
    const tapped = edit({ layout: 'pair', opens: ['2', '3'], openingOrder: '3,2' });

    expect(tapped.edit.openings).toEqual([3, 2]);
  });

  it('are those ticked, without the script, the newest keeping their place', () => {
    expect(edit({ opens: ['1', '3'] }).edit.openings).toEqual([3]);
    expect(edit({ layout: 'pair', opens: ['1', '3'] }).edit.openings).toEqual([1, 3]);
    expect(
      readDraft(marked([0, 1, null]), form({ layout: 'pair', opens: ['1', '3'] })).edit.openings,
    ).toEqual([1, 3]);
  });

  it('never let go of the last one', () => {
    expect(readDraft(stored(), form({}, ['opens'])).edit.openings).toBeUndefined();
  });

  it('do not count a photo the form does not know', () => {
    // A second vertical arrived since: a pair would now open with it too.
    const series = stored({ layout: 'pair' });

    expect(readDraft(series, form({ layout: 'pair', photo: '1' })).edit).toEqual({ series: {} });
  });
});

describe('boxes that follow what opens by itself', () => {
  it('store nothing under the layout that was chosen', () => {
    const chosen = edit({ layout: 'pair', opens: ['1', '2'] });

    expect(chosen.edit.openings).toBeUndefined();
  });

  it('store nothing under the order that was chosen', () => {
    expect(edit({ photo: ['2', '1', '3'], opens: '2' }).edit.openings).toBeUndefined();
  });

  it('are stored once a tap says so', () => {
    const tapped = edit({ photo: ['2', '1', '3'], opens: '2', openingOrder: '2' });

    expect(tapped.edit.openings).toEqual([2]);
  });
});

describe('the look of a form loaded before the series took one', () => {
  const taken = stored({ layout: 'pair', paper: series('x').paper, ink: colour('#a3125f') });
  const untouched = {
    look_new: '1',
    layout: 'single',
    colour0: String(NEUTRAL.paper.stops[0]?.colour),
    ink: NEUTRAL.ink,
    feather: '8',
  };

  it('keeps what was taken meanwhile, where nothing was chosen', () => {
    expect(edit(untouched, taken).edit.series).toEqual({});
  });

  it('writes what was chosen, and keeps the rest', () => {
    expect(edit({ ...untouched, ink: '#000000' }, taken).edit.series).toEqual({ ink: '#000000' });
  });

  it('writes it all from a form that does not say so', () => {
    const chosen = Object.fromEntries(
      Object.entries(untouched).filter(([name]) => name !== 'look_new'),
    );

    expect(Object.keys(edit(chosen, taken).edit.series)).toEqual(['layout', 'paper', 'ink']);
  });
});

describe('the credits of a draft', () => {
  it('are left while the rows are as they loaded', () => {
    expect(edit({ name: [' Ada Invented ', ''] }).edit.rows).toBeUndefined();
  });

  it('are the rows typed', () => {
    const changed = edit({ name: ['Ada Invented', 'Bo'], 'roles-1': ['hair', 'makeup'] });

    expect(changed.edit.rows).toEqual([
      { name: 'Ada Invented', roles: ['model'] },
      { name: 'Bo', roles: ['hair', 'makeup'] },
    ]);
  });

  it('can all be taken out', () => {
    expect(edit({ name: [''], row: ['0'] }).edit.rows).toEqual([{ name: '', roles: ['model'] }]);
  });

  it('are refused beside the row that is wrong', () => {
    const found = edit({ name: ['Ada Invented', 'Bo'] });

    expect(found.problems).toEqual([{ field: 'credit:1', kind: 'credit', credit: 'role' }]);
    expect(found.edit.rows).toBeUndefined();
  });
});

describe('a series with a draft applied, in memory', () => {
  const applied = (changes: Typed, series = stored()) =>
    applyEdit(series, readDraft(series, form(changes)).edit, [ada]);

  it('has everything chosen', () => {
    const made = applied({
      title_es: 'Rojo',
      photo: ['2', '3', '1'],
      opens: '3',
      openingOrder: '3',
      name: ['Ada Invented', 'Bo Invented'],
      'roles-1': 'hair',
    });

    expect(made.title).toEqual({ es: 'Rojo', en: 'Rojo' });
    expect(made.photos.map((one) => [one.id, one.homePosition])).toEqual([
      [2, null],
      [3, 0],
      [1, null],
    ]);
    expect(made.credits.map((one) => [one.role, one.person.name])).toEqual([
      ['model', 'Ada Invented'],
      ['hair', 'Bo Invented'],
    ]);
  });

  it('leaves out a name with no role, and keeps the others', () => {
    // Read as typed, although a save would refuse it.
    const series = stored();
    const rows = [
      { name: 'Ada Invented', roles: ['model'] },
      { name: 'No Role', roles: [] },
      { name: 'Bo Invented', roles: ['hair'] },
    ];

    const made = applyEdit(series, { series: {}, rows }, [ada]);

    expect(made.credits.map((one) => one.person.name)).toEqual(['Ada Invented', 'Bo Invented']);
  });

  it('puts a series given a place last among the papers', () => {
    expect(applied({ home: ['0', '1'] }).homePosition).toBe(Number.MAX_SAFE_INTEGER);
    expect(applied({}, stored({ homePosition: 2 })).homePosition).toBeNull();
  });
});

describe('the room of a layout that opens with one', () => {
  const pair = () =>
    stored({
      layout: 'pair',
      photos: [1, 2, 3].map((id) => ({
        ...photo(`photo-${id}`, { homePosition: id < 3 ? id - 1 : null }),
        id,
      })),
    });

  it.each(['single', 'cover'])('keeps the first of a changed opening: %s', (layout) => {
    const tapped = readDraft(pair(), form({ layout, opens: ['2', '3'], openingOrder: '2,3' }));
    const ticked = readDraft(pair(), form({ layout, opens: ['1', '2'] }));
    const scripted = readDraft(pair(), form({ layout, opens: '1' }));

    expect(tapped.edit.openings).toEqual([2]);
    expect(ticked.edit.openings).toEqual([1]);
    expect(scripted.edit.openings).toEqual([1]);
  });

  it('leaves alone what is stored over it, while neither it nor the layout changes', () => {
    const over = { ...pair(), layout: 'single' as const };

    expect(readDraft(over, form({ opens: ['1', '2'] })).edit.openings).toBeUndefined();
    expect(readDraft(over, form({ layout: 'cover', opens: ['1', '2'] })).edit.openings).toEqual([
      1,
    ]);
  });
});

describe('the boxes beside a script that tells of every tap', () => {
  it('say nothing while there was no tap, whatever they show', () => {
    const pair = stored({ layout: 'pair' });

    const sent = readDraft(pair, form({ layout: 'pair', opens: '1', tapsTold: '1' }));

    expect(sent.edit.openings).toBeUndefined();
  });

  it('are still read once there was one', () => {
    expect(edit({ opens: '2', openingOrder: '2', tapsTold: '1' }).edit.openings).toEqual([2]);
  });

  it('are read where no script says so', () => {
    expect(edit({ opens: '2', tapsTold: '' }).edit.openings).toEqual([2]);
  });
});

describe('the photo phones open with, in a draft', () => {
  const chosen = (id: number | null) =>
    stored({
      photos: [1, 2, 3].map((one) => ({
        ...photo(`photo-${one}`, { onPhone: one === id }),
        id: one,
      })),
    });
  const onPhone = (series: Editable) =>
    series.photos.filter((one) => one.onPhone).map(({ id }) => id);

  it('is the one the form sends, where that differs', () => {
    expect(edit({ onPhone: '2' }).edit.onPhone).toBe(2);
    expect(edit({ onPhone: '3' }, chosen(2)).edit.onPhone).toBe(3);
    expect(edit({ onPhone: '' }, chosen(2)).edit.onPhone).toBeNull();
  });

  it('changes nothing when it is as stored', () => {
    expect(edit({ onPhone: '' })).toEqual(nothing);
    expect(edit({ onPhone: '2' }, chosen(2))).toEqual(nothing);
  });

  it('is neither chosen nor let go of by a form that does not send it', () => {
    expect(edit({}, chosen(2))).toEqual(nothing);
  });

  it('stays as stored for a photo the series has not', () => {
    expect(edit({ onPhone: '9' }, chosen(2))).toEqual(nothing);
    expect(edit({ onPhone: 'x' })).toEqual(nothing);
  });

  it('shows as it would be saved', () => {
    const as = (typed: string, series: Editable) =>
      onPhone(applyEdit(series, edit({ onPhone: typed }, series).edit, [ada]));

    expect(as('3', chosen(2))).toEqual([3]);
    expect(as('', chosen(2))).toEqual([]);
    expect(as('2', chosen(2))).toEqual([2]);
  });
});
