import { describe, expect, it } from 'vitest';
import { seriesPageLayout } from '../../src/domain/series-page';

const tall = (name: string) => ({ name, width: 2, height: 3 });
const wide = (name: string) => ({ name, width: 3, height: 2 });

/** The layout as names, to read at a glance. */
function layoutOf(photos: { name: string; width: number; height: number }[]) {
  const { lead, rows } = seriesPageLayout(photos);
  return {
    lead: lead?.name ?? null,
    rows: rows.map(({ kind, photos: row }) => `${kind} ${row.map((p) => p.name).join('+')}`),
  };
}

describe('seriesPageLayout', () => {
  it('puts a first vertical beside the title, then pairs the verticals', () => {
    expect(layoutOf([tall('a'), tall('b'), tall('c'), wide('d')])).toEqual({
      lead: 'a',
      rows: ['pair b+c', 'wide d'],
    });
  });

  it('keeps a first landscape out of the title block', () => {
    expect(layoutOf([wide('a'), tall('b'), tall('c')])).toEqual({
      lead: null,
      rows: ['wide a', 'pair b+c'],
    });
  });

  it('shows a vertical without a partner alone, keeping the order', () => {
    expect(layoutOf([tall('a'), tall('b'), wide('c'), tall('d'), tall('e'), tall('f')])).toEqual({
      lead: 'a',
      rows: ['lone b', 'wide c', 'pair d+e', 'lone f'],
    });
  });

  it('treats a square as a vertical', () => {
    expect(layoutOf([{ name: 'a', width: 2, height: 2 }]).lead).toBe('a');
  });

  it('has nothing to show without photos', () => {
    expect(layoutOf([])).toEqual({ lead: null, rows: [] });
  });
});
