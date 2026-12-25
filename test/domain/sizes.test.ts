import { describe, expect, it } from 'vitest';
import { widthsFor } from '../../src/domain/sizes';

describe('widthsFor', () => {
  it.each([
    ['a photo larger than all', 6000, [480, 800, 1200, 1800, 2560]],
    ['one of exactly the largest width', 2560, [480, 800, 1200, 1800, 2560]],
    ['one between two widths, adding its own', 2400, [480, 800, 1200, 1800, 2400]],
    ['one barely above a width, which its own replaces', 1900, [480, 800, 1200, 1900]],
    ['one of exactly a width', 1200, [480, 800, 1200]],
    ['one barely below the largest width', 2500, [480, 800, 1200, 1800, 2500]],
    ['a small one', 300, [300]],
  ])('for %s', (_name, width, expected) => {
    expect(widthsFor(width)).toEqual(expected);
  });

  it('never goes above the width of the photo', () => {
    for (let width = 1; width <= 3000; width += 7) {
      const widths = widthsFor(width);
      expect(Math.max(...widths)).toBeLessThanOrEqual(width);
      expect(widths.length).toBeGreaterThan(0);
    }
  });
});
