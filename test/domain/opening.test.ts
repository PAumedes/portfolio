import { describe, expect, it } from 'vitest';
import {
  openingOf,
  openingPhotos,
  placeInOpening,
  tapOpening,
  uprightPhoto,
  phonePhoto,
} from '../../src/domain/opening';
import { LAYOUTS } from '../../src/domain/series';

const tall = (name: string, homePosition: number | null = null) => ({
  name,
  homePosition,
  onPhone: false,
  width: 2,
  height: 3,
});
const wide = (name: string, homePosition: number | null = null) => ({
  name,
  homePosition,
  onPhone: false,
  width: 3,
  height: 2,
});

const names = (photos: readonly { name: string }[]) => photos.map(({ name }) => name);

describe('openingPhotos', () => {
  it.each(LAYOUTS)('shows the marked photos of a %s series in home order', (layout) => {
    const photos = [tall('a', 2), tall('b'), wide('c', 0)];

    expect(names(openingPhotos(layout, photos))).toEqual(['c', 'a']);
  });

  it.each(['cover', 'single'] as const)('opens an unmarked %s with its first photo', (layout) => {
    expect(names(openingPhotos(layout, [wide('a'), tall('b'), tall('c')]))).toEqual(['a']);
  });

  it('opens an unmarked pair with its first two verticals', () => {
    const photos = [wide('a'), tall('b'), wide('c'), tall('d'), tall('e')];

    expect(names(openingPhotos('pair', photos))).toEqual(['b', 'd']);
  });

  it('opens an unmarked pair without verticals with its first photo', () => {
    expect(names(openingPhotos('pair', [wide('a'), wide('b')]))).toEqual(['a']);
  });

  it('opens an unmarked framed series with its first two photos of any shape', () => {
    expect(names(openingPhotos('framed', [wide('a'), tall('b'), tall('c')]))).toEqual(['a', 'b']);
  });

  it.each(LAYOUTS)('has nothing to show for a %s series without photos', (layout) => {
    expect(openingPhotos(layout, [])).toEqual([]);
  });
});

describe('openingOf', () => {
  it('shows one photo of a cover or single series, however many are marked', () => {
    const marked = [tall('a', 0), tall('b', 1)];

    expect(names(openingOf('cover', marked)?.photos ?? [])).toEqual(['a']);
    expect(names(openingOf('single', marked)?.photos ?? [])).toEqual(['a']);
  });

  it('shows a lone pair photo as a single', () => {
    expect(openingOf('pair', [tall('a')])?.layout).toBe('single');
  });

  it('shows a single landscape as a cover, as it leaves no paper for a title', () => {
    expect(openingOf('single', [wide('a')])?.layout).toBe('cover');
    expect(openingOf('pair', [wide('a')])?.layout).toBe('cover');
  });

  it('is the photo chosen for phones, vertical or not, when the opening starts landscape', () => {
    const chosen = [wide('a'), tall('b'), tall('c')].map((one) => ({
      ...one,
      onPhone: one.name === 'c',
    }));
    const landscape = [wide('a'), tall('b'), { ...wide('c'), onPhone: true }];

    expect(uprightPhoto([wide('a')], chosen)?.name).toBe('c');
    expect(uprightPhoto([wide('a')], landscape)?.name).toBe('c');
  });

  it('pays no heed to the choice when the opening starts vertical', () => {
    const photos = [tall('a'), { ...tall('b'), onPhone: true }];

    expect(uprightPhoto([tall('a')], photos)?.name).toBe('a');
  });

  it('is nothing without photos', () => {
    expect(openingOf('framed', [])).toBeNull();
  });
});

describe('uprightPhoto', () => {
  it('is the first opening photo when it is vertical', () => {
    const photos = [tall('a'), tall('b')];

    expect(uprightPhoto([tall('b')], photos)?.name).toBe('b');
  });

  it('is else the first vertical of the series by position', () => {
    const photos = [wide('a'), wide('b'), tall('c'), tall('d')];

    expect(uprightPhoto([wide('a'), tall('d')], photos)?.name).toBe('c');
  });

  it('is else the landscape that opens the series', () => {
    expect(uprightPhoto([wide('b')], [wide('a'), wide('b')])?.name).toBe('b');
  });

  it('is nothing without photos', () => {
    expect(uprightPhoto<ReturnType<typeof tall>>([], [])).toBeUndefined();
  });
});

describe('phonePhoto', () => {
  it('is what phones show in place of an opening that starts landscape', () => {
    const photos = [wide('a'), tall('b'), { ...tall('c'), onPhone: true }];

    expect(phonePhoto([wide('a')], photos)?.name).toBe('c');
    expect(phonePhoto([wide('a')], [wide('a'), tall('b')])?.name).toBe('b');
    expect(phonePhoto([wide('a')], [wide('a')])?.name).toBe('a');
  });

  it('is nothing when the opening starts vertical, or without photos', () => {
    expect(phonePhoto([tall('b')], [tall('b')])).toBeUndefined();
    expect(phonePhoto<ReturnType<typeof tall>>([], [])).toBeUndefined();
  });
});

describe('placeInOpening', () => {
  const at = (id: number, homePosition: number | null) => ({ id, homePosition });

  it('takes the place from the photo that had it', () => {
    expect(placeInOpening([at(1, 0), at(2, null)], 2, 0)).toEqual([at(1, null)]);
  });

  it('gives that one the place the photo leaves', () => {
    expect(placeInOpening([at(1, 0), at(2, 1)], 2, 0)).toEqual([at(1, 1)]);
  });

  it.each([
    ['nobody had it', 1],
    ['it keeps its own', 0],
    ['it leaves the opening', null],
  ])('changes no other photo when %s', (_name, place) => {
    expect(placeInOpening([at(1, 0), at(2, null)], 1, place)).toEqual([]);
  });
});

describe('tapping a photo in the editor', () => {
  it.each(['cover', 'single'] as const)('opens a %s with it alone', (layout) => {
    expect(tapOpening(layout, [1], 2)).toEqual([2]);
  });

  it.each(['pair', 'framed'] as const)('adds it to a %s, letting go of the oldest', (layout) => {
    expect(tapOpening(layout, [1], 2)).toEqual([1, 2]);
    expect(tapOpening(layout, [1, 2], 3)).toEqual([2, 3]);
  });

  it('lets go of a marked one', () => {
    expect(tapOpening('pair', [1, 2], 1)).toEqual([2]);
    // Also of one more than the layout has room for, left from another layout.
    expect(tapOpening('single', [1, 2], 2)).toEqual([1]);
  });

  it('keeps the last one', () => {
    expect(tapOpening('single', [1], 1)).toEqual([1]);
    expect(tapOpening('pair', [2], 2)).toEqual([2]);
  });
});
