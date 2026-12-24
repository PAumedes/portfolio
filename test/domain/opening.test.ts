import { describe, expect, it } from 'vitest';
import { openingPhotos } from '../../src/domain/opening';

describe('openingPhotos', () => {
  const shot = (name: string, homePosition: number | null) => ({ name, homePosition });
  const names = (photos: readonly { name: string }[]) => photos.map(({ name }) => name);

  it('shows the marked photos, in home order rather than page order', () => {
    const photos = [shot('a', 2), shot('b', null), shot('c', 0)];

    expect(names(openingPhotos(photos))).toEqual(['c', 'a']);
  });

  it('falls back to the first photo of the series page', () => {
    expect(names(openingPhotos([shot('a', null), shot('b', null)]))).toEqual(['a']);
  });

  it('has nothing to show for a series without photos', () => {
    expect(openingPhotos([])).toEqual([]);
  });
});
