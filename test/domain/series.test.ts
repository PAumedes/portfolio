import { describe, expect, it } from 'vitest';
import { createSeries, followingSeries } from '../../src/domain/series';
import { seriesInput } from '../support/builders';
import { errorOf, valueOf } from '../support/result';

describe('createSeries', () => {
  it('makes an unpublished series, outside the rack, with a slug from the Spanish title', () => {
    const series = valueOf(
      createSeries(seriesInput({ title: { es: ' Sastrería ', en: 'Tailoring' } })),
    );

    expect(series).toMatchObject({
      slug: 'sastreria',
      title: { es: 'Sastrería', en: 'Tailoring' },
      publication: null,
      homePosition: null,
      published: false,
    });
  });

  it('keeps a given slug, so renaming does not break links', () => {
    const input = seriesInput({ slug: 'first-name', title: { es: 'Otro', en: 'Other' } });

    expect(valueOf(createSeries(input)).slug).toBe('first-name');
  });

  it('treats a blank publication as none', () => {
    expect(valueOf(createSeries(seriesInput({ publication: '  ' }))).publication).toBeNull();
    expect(valueOf(createSeries(seriesInput({ publication: ' Revista ' }))).publication).toBe(
      'Revista',
    );
  });

  it.each([
    ['a blank Spanish title', { title: { es: ' ', en: 'Lilac' } }, 'title'],
    ['a blank English title', { title: { es: 'Lila', en: '' } }, 'title'],
    ['an unknown category', { category: 'wedding' }, 'category'],
    ['an unknown layout', { layout: 'grid' }, 'layout'],
    ['a negative home position', { homePosition: -1 }, 'home position'],
    ['a fractional home position', { homePosition: 1.5 }, 'home position'],
    ['a home position too large to store', { homePosition: 1e300 }, 'home position'],
    ['an invalid slug', { slug: 'No Good' }, 'slug'],
  ])('rejects %s', (_, overrides, message) => {
    expect(errorOf(createSeries(seriesInput(overrides)))).toContain(message);
  });
});

describe('followingSeries', () => {
  const list = [{ slug: 'a' }, { slug: 'b' }, { slug: 'c' }];

  it('is the next one, and the first after the last', () => {
    expect(followingSeries(list, 'a')).toEqual({ slug: 'b' });
    expect(followingSeries(list, 'c')).toEqual({ slug: 'a' });
  });

  it('is nothing when there is no other', () => {
    expect(followingSeries([{ slug: 'a' }], 'a')).toBeNull();
  });
});

describe('the feather of a series', () => {
  it('is 8 percent unless chosen', () => {
    expect(valueOf(createSeries(seriesInput())).feather).toBe(8);
  });

  it.each([0, 17, 30])('can be %i percent', (feather) => {
    expect(valueOf(createSeries(seriesInput({ feather }))).feather).toBe(feather);
  });

  it.each([-1, 31, 2.5, Number.NaN])('cannot be %s', (feather) => {
    expect(errorOf(createSeries(seriesInput({ feather })))).toContain('feather');
  });
});
