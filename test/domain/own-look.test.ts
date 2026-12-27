import { describe, expect, it } from 'vitest';
import { flatPaper } from '../../src/domain/paper';
import {
  hasNeutralColours,
  inkFor,
  isUntouchedLook,
  layoutFor,
  NEUTRAL,
} from '../../src/domain/own-look';
import { colour, series } from '../support/builders';

const tall = { width: 2, height: 3 };
const wide = { width: 3, height: 2 };

describe('the layout a series takes from its photos', () => {
  it.each([
    ['framed', 'busy edges, whatever the photos', [tall, tall], true],
    ['framed', 'busy edges and a landscape', [wide], true],
    ['cover', 'a landscape first', [wide, tall, tall], false],
    ['pair', 'two verticals first', [tall, tall], false],
    ['pair', 'more verticals first', [tall, tall, tall, wide], false],
    ['single', 'one vertical', [tall], false],
    ['single', 'one vertical before a landscape', [tall, wide, tall], false],
  ] as const)('is %s for %s', (layout, _why, photos, busy) => {
    expect(layoutFor(photos, busy)).toBe(layout);
  });
});

describe('the ink a series takes', () => {
  it('is the first suggested', () => {
    expect(inkFor([colour('#a3125f'), colour('#000000')], flatPaper(colour('#ffffff')))).toBe(
      '#a3125f',
    );
  });

  it.each([
    ['#888888', '#14110f'],
    ['#6a6a6a', '#ffffff'],
  ])('is on %s the better of near black and white where none was', (paper, ink) => {
    expect(inkFor([], flatPaper(colour(paper)))).toBe(ink);
  });
});

describe('a look nobody has chosen', () => {
  const fresh = series('Fresh', NEUTRAL);

  it('is the neutral one of a new series', () => {
    expect(isUntouchedLook(fresh)).toBe(true);
    expect(hasNeutralColours(fresh)).toBe(true);
  });

  it.each([
    ['another paper', { paper: flatPaper(colour('#fde9fb')) }],
    ['another ink', { ink: colour('#000000') }],
  ])('is not one with %s', (_what, change) => {
    expect(hasNeutralColours({ ...fresh, ...change })).toBe(false);
    expect(isUntouchedLook({ ...fresh, ...change })).toBe(false);
  });

  it.each([
    ['another layout', { layout: 'pair' as const }],
    ['another feather', { feather: 12 }],
  ])('is not one saved with %s, though its colours are neutral', (_what, change) => {
    expect(hasNeutralColours({ ...fresh, ...change })).toBe(true);
    expect(isUntouchedLook({ ...fresh, ...change })).toBe(false);
  });
});
