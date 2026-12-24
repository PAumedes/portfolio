import { describe, expect, it } from 'vitest';
import { contrastRatio, parseColour, relativeLuminance } from '../../src/domain/colour';
import { errorOf, valueOf } from '../support/result';

const colour = (hex: string) => valueOf(parseColour(hex));

describe('parseColour', () => {
  it('accepts a 6-digit hex colour and lowercases it', () => {
    expect(colour('#FDE9Fb')).toBe('#fde9fb');
  });

  it.each(['', 'fde9fb', '#fff', '#fde9fb00', '#gggggg', 'red', ' #fde9fb', '#fde9fb;'])(
    'rejects %j',
    (input) => {
      expect(errorOf(parseColour(input))).toContain('6-digit hex');
    },
  );
});

describe('relativeLuminance', () => {
  it('is 0 for black and 1 for white', () => {
    expect(relativeLuminance(colour('#000000'))).toBe(0);
    expect(relativeLuminance(colour('#ffffff'))).toBeCloseTo(1, 10);
  });

  it('weighs green more than red and red more than blue (WCAG)', () => {
    expect(relativeLuminance(colour('#ff0000'))).toBeCloseTo(0.2126, 4);
    expect(relativeLuminance(colour('#00ff00'))).toBeCloseTo(0.7152, 4);
    expect(relativeLuminance(colour('#0000ff'))).toBeCloseTo(0.0722, 4);
  });

  it('uses the linear segment for very dark channels', () => {
    expect(relativeLuminance(colour('#0a0a0a'))).toBeCloseTo(10 / 255 / 12.92, 8);
  });
});

describe('contrastRatio', () => {
  it('is 21 between black and white, in either order', () => {
    expect(contrastRatio(colour('#000000'), colour('#ffffff'))).toBeCloseTo(21, 5);
    expect(contrastRatio(colour('#ffffff'), colour('#000000'))).toBeCloseTo(21, 5);
  });

  it('is 1 between a colour and itself', () => {
    expect(contrastRatio(colour('#a3125f'), colour('#a3125f'))).toBe(1);
  });

  it('matches a known mid-grey value', () => {
    expect(contrastRatio(colour('#767676'), colour('#ffffff'))).toBeCloseTo(4.54, 2);
  });
});
