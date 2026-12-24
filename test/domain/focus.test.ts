import { describe, expect, it } from 'vitest';
import { CENTRE, createFocus } from '../../src/domain/focus';
import { errorOf, valueOf } from '../support/result';

describe('focus', () => {
  it('is the centre by default', () => {
    expect(CENTRE).toEqual({ x: 50, y: 50 });
  });

  it('takes whole percentages from 0 to 100', () => {
    expect(valueOf(createFocus(0, 100))).toEqual({ x: 0, y: 100 });
  });

  it.each([
    [-1, 50],
    [101, 50],
    [50, -1],
    [50, 101],
    [50.5, 50],
    [50, Number.NaN],
  ])('rejects %d, %d', (x, y) => {
    expect(errorOf(createFocus(x, y))).toContain('focus');
  });
});
