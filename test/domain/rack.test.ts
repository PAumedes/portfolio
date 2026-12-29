import { describe, expect, it } from 'vitest';
import { rackWith } from '../../src/domain/rack';

const one = (id: number, homePosition: number | null, published = true, photos = 1) => ({
  id,
  homePosition,
  published,
  photos: Array.from({ length: photos }, () => null),
});
const idsWith = (all: ReturnType<typeof one>[], id: number) => {
  const found = all.find((series) => series.id === id);
  if (!found) throw new Error(`No series ${id}`);
  return rackWith(all, found).map((series) => series.id);
};

describe('the papers of the home page once a series is published', () => {
  it('leave off a draft that has no place, which the box beside it gives', () => {
    expect(idsWith([one(1, null, false), one(2, 1), one(3, 0)], 1)).toEqual([3, 2]);
  });

  it.each([true, false])(
    'have one that is among them in its place (published: %s)',
    (published) => {
      expect(idsWith([one(1, 1, published), one(2, 2), one(3, 0)], 1)).toEqual([3, 1, 2]);
    },
  );

  it('leave a published series off where the owner left it off', () => {
    expect(idsWith([one(1, null), one(2, 0)], 1)).toEqual([2]);
  });

  it('are those the site shows: no other draft, and none without a photo', () => {
    expect(idsWith([one(1, 2, false), one(2, 0, false), one(3, 1, true, 0)], 1)).toEqual([1]);
  });
});
