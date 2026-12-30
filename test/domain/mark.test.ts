import { describe, expect, it } from 'vitest';
import type { Editable } from '../../src/domain/draft';
import { markOf, movedSince } from '../../src/domain/mark';
import { NEUTRAL } from '../../src/domain/own-look';
import { person, photo, series } from '../support/builders';

const photos = (...places: (number | null)[]) =>
  places.map((homePosition, at) => ({
    ...photo(`photo-${at + 1}`, { homePosition }),
    id: at + 1,
  }));

function stored(overrides: Partial<Editable> = {}): Editable {
  return {
    ...series('Lila'),
    photos: photos(0, null),
    credits: [{ role: 'model', person: person('Ada Invented') }],
    ...overrides,
  };
}

const mark = markOf(stored());
const changed = (overrides: Partial<Editable>) => movedSince(mark, stored(overrides));

describe('the mark of what a form was loaded with', () => {
  it('holds while nothing the form writes has changed', () => {
    expect(changed({})).toBe(false);
    // Published or not is no part of what a save writes; nor is the place among the papers.
    expect(changed({ published: true })).toBe(false);
    expect(movedSince(markOf(stored({ homePosition: 1 })), stored({ homePosition: 5 }))).toBe(
      false,
    );
  });

  it.each([
    ['the title', { title: { es: 'Otra', en: 'Lila' } }],
    ['the address', { slug: series('otra').slug }],
    ['the category', { category: 'test' as const }],
    ['the magazine', { publication: 'Invented' }],
    ['the layout', { layout: 'pair' as const }],
    ['the paper', { paper: NEUTRAL.paper }],
    ['the ink', { ink: NEUTRAL.ink }],
    ['the feather', { feather: 3 }],
    ['the place on the home page', { homePosition: 0 }],
    ['the credits', { credits: [] }],
    ['a name credited', { credits: [{ role: 'model' as const, person: person('Bea') }] }],
    ['the order', { photos: photos(0, null).toReversed() }],
    ['the opening', { photos: photos(null, 0) }],
    ['a photo deleted', { photos: photos(0) }],
  ])('does not hold once %s has changed', (_what, overrides) => {
    expect(changed(overrides)).toBe(true);
  });

  const onPhone = (id: number, list = photos(0, null)) =>
    list.map((one) => ({ ...one, onPhone: one.id === id }));

  it('does not hold once a photo is chosen for phones, or another, or none', () => {
    expect(changed({ photos: onPhone(2) })).toBe(true);
    const loadedWith = markOf(stored({ photos: onPhone(2) }));
    expect(movedSince(loadedWith, stored({ photos: onPhone(2) }))).toBe(false);
    expect(movedSince(loadedWith, stored({ photos: onPhone(1) }))).toBe(true);
    expect(movedSince(loadedWith, stored())).toBe(true);
  });

  it('does not hold once a photo added since is chosen for phones', () => {
    expect(changed({ photos: onPhone(3, photos(0, null, null)) })).toBe(true);
  });

  it('holds across the deploy that brought the choice, while none is made', () => {
    // The mark this series had before there was one.
    expect(mark).toBe('v1.1-2.c.1sqks72ep4z');
  });

  it('holds when photos are added', () => {
    expect(changed({ photos: photos(0, null, null, null) })).toBe(false);
  });

  it('does not count photos apart from their place: a description, a focus point', () => {
    const described = photos(0, null).map((one) => ({ ...one, alt: { es: 'x', en: 'y' } }));

    expect(changed({ photos: described })).toBe(false);
  });

  it('holds through the look a series takes by itself, when loaded before it had one', () => {
    const empty = stored({ ...NEUTRAL, layout: 'single', feather: 8, photos: [] });
    const loaded = markOf(empty);
    const taken = { ...empty, ink: series('x').ink, layout: 'pair' as const };

    expect(movedSince(loaded, { ...taken, photos: photos(null, null) })).toBe(false);
    expect(movedSince(loaded, { ...taken, category: 'test' })).toBe(true);
    // A series with photos takes none, so any change of its look is someone's.
    expect(movedSince(markOf({ ...empty, photos: photos(null) }), taken)).toBe(true);
  });

  it.each(['', 'nonsense', 'v1..c.0'])('does not hold when it is %o', (bad) => {
    expect(movedSince(bad, stored())).toBe(true);
  });
});

describe('what a save writes, against what the mark leaves out', () => {
  const untouched = { ...NEUTRAL, layout: 'single' as const, feather: 8 };
  const loaded = markOf(stored({ ...untouched, photos: [] }));
  const ink = series('x').ink;

  it('does not hold when the look is written over one taken or chosen since', () => {
    const now = stored({ ...untouched, ink, photos: photos(null) });

    expect(movedSince(loaded, now)).toBe(false);
    expect(movedSince(loaded, now, { look: true })).toBe(true);
    expect(movedSince(loaded, stored({ ...untouched, photos: [] }), { look: true })).toBe(false);
  });

  it('does not hold when the order is written over one that moved photos added since', () => {
    const mark = markOf(stored());
    const all = photos(0, null, null, null);
    const reordered = stored({ photos: [...all.slice(0, 2), ...all.slice(2).toReversed()] });

    expect(movedSince(mark, stored({ photos: photos(0, null, null, null) }), { order: true })).toBe(
      false,
    );
    expect(movedSince(mark, reordered, { order: true })).toBe(true);
    expect(movedSince(mark, reordered)).toBe(false);
  });
});
