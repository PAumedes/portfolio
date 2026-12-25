import { describe, expect, it } from 'vitest';
import { BUILT_IN } from '../../scripts/sample/built-in';
import { openingWith, parseManifest } from '../../scripts/sample/manifest';
import { isLandscape } from '../../src/domain/photo';
import { CATEGORIES, LAYOUTS } from '../../src/domain/series';
import { errorOf, valueOf } from '../support/result';

const photo = { file: 'a.jpg', alt: { es: 'a', en: 'a' } };
const one = {
  title: { es: 'Lila', en: 'Lilac' },
  category: 'beauty',
  paper: '#fde9fb',
  ink: '#a3125f',
  layout: 'single',
  photos: [photo],
};
const manifest = (changes: object = {}) => ({ series: [{ ...one, ...changes }] });

describe('parseManifest', () => {
  it('takes a series with the least it needs: published, in the rack, without credits', () => {
    const [series] = valueOf(parseManifest(manifest())).series;

    expect(series?.series).toMatchObject({ slug: 'lila', published: true, homePosition: 0 });
    expect(series?.credits).toEqual([]);
    expect(series?.photos.map(({ file }) => file)).toEqual(['a.jpg']);
  });

  it('takes the people from the credits, with an address when listed', () => {
    const parsed = valueOf(
      parseManifest({
        people: [{ name: 'Ada Invented', url: 'https://example.com' }],
        ...manifest({
          credits: [
            { person: 'Ada Invented', role: 'model' },
            { person: 'Bea Invented', role: 'hair' },
          ],
        }),
      }),
    );

    expect(parsed.people.map(({ name, url }) => [name, url])).toEqual([
      ['Ada Invented', 'https://example.com'],
      ['Bea Invented', null],
    ]);
  });

  it.each([
    ['no series', {}],
    ['an unknown layout', manifest({ layout: 'grid' })],
    ['a colour that is not one', manifest({ ink: 'red' })],
    ['a file outside the folder', manifest({ photos: [{ ...photo, file: '../a.jpg' }] })],
    ['a photo without a file', manifest({ photos: [{ alt: photo.alt }] })],
    ['an unknown role', manifest({ credits: [{ person: 'Ada', role: 'catering' }] })],
  ])('refuses %s, saying where', (_name, data) => {
    expect(errorOf(parseManifest(data))).toMatch(/series|manifest/);
  });
});

describe('the rack of a sample', () => {
  const titled = (name: string, changes: object = {}) => ({
    ...one,
    title: { es: name, en: name },
    ...changes,
  });
  const given = {
    series: [titled('a'), titled('draft', { published: false }), titled('b'), titled('c')],
  };
  const places = (sample: ReturnType<typeof parseManifest>) =>
    valueOf(sample).series.map(({ series }) => [series.slug, series.homePosition]);

  it('gives drafts no place, and skips none for them', () => {
    expect(places(parseManifest(given))).toEqual([
      ['a', 0],
      ['draft', null],
      ['b', 1],
      ['c', 2],
    ]);
  });

  it('can open with a chosen series, the others following in order', () => {
    expect(places(openingWith(valueOf(parseManifest(given)), 'c'))).toEqual([
      ['a', 1],
      ['draft', null],
      ['b', 2],
      ['c', 0],
    ]);
  });

  it.each(['draft', 'nothing'])('cannot open with "%s", which is not in it', (slug) => {
    expect(errorOf(openingWith(valueOf(parseManifest(given)), slug))).toContain(slug);
  });
});

describe('parseManifest, on what the database would refuse halfway through loading', () => {
  const credit = (person: string) => ({ person, role: 'model' });
  const marked = (home: number) => ({ ...photo, home });

  it.each([
    ['two series at one address', { series: [one, one] }],
    [
      'two people at one address',
      manifest({ credits: [credit('Ada Invented'), credit('ada invented')] }),
    ],
    ['a credit given twice', manifest({ credits: [credit('Ada'), credit(' Ada ')] })],
    ['two photos in one opening place', manifest({ photos: [marked(0), marked(0)] })],
  ])('refuses %s', (_name, data) => {
    expect(errorOf(parseManifest(data))).toMatch(/twice|same/);
  });
});

describe('the built-in sample', () => {
  const { series, settings } = valueOf(parseManifest(BUILT_IN));
  const published = series.filter((one) => one.series.published);
  const photos = series.flatMap((one) => one.photos);
  const figures = BUILT_IN.series.flatMap((one) => one.photos);
  /** Whether the figure drawn for a file is a landscape. */
  const isWide = (file: string) => {
    const figure = figures.find((one) => one.file === file);
    return figure !== undefined && isLandscape(figure);
  };

  it('covers every layout and category, with a draft and three landscapes', () => {
    expect(published).toHaveLength(7);
    expect(series).toHaveLength(8);
    expect(new Set(published.map((one) => one.series.layout))).toEqual(new Set(LAYOUTS));
    expect(new Set(published.map((one) => one.series.category))).toEqual(new Set(CATEGORIES));
    expect(photos).toHaveLength(20);
    expect(photos.filter(({ file }) => isWide(file))).toHaveLength(3);
  });

  it('has a cover with verticals, and dark hair at the very top of a pair photo', () => {
    const cover = published.find((one) => one.series.layout === 'cover');
    const shapes = cover?.photos.map(({ file }) => isWide(file));
    const paired = published
      .filter((one) => one.series.layout === 'pair')
      .flatMap((one) => one.photos.map((p) => p.file));
    const tight = BUILT_IN.series
      .flatMap((one) => one.photos)
      .filter((p) => paired.includes(p.file) && p.figure.pose === 'tight');

    expect(shapes).toContain(true);
    expect(shapes).toContain(false);
    expect(tight.length).toBeGreaterThan(0);
  });

  it('has credits on some series only, and leaves the settings empty', () => {
    expect(published.some((one) => one.credits.length > 0)).toBe(true);
    expect(published.some((one) => one.credits.length === 0)).toBe(true);
    expect(settings).toEqual({});
  });
});
