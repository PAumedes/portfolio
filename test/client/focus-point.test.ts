import { describe, expect, it } from 'vitest';
import { focusAt } from '../../src/client/admin/focus-point';

describe('the focus point under a finger', () => {
  const box = { left: 100, top: 50, width: 200, height: 400 };

  it.each([
    [[150, 350], { x: 25, y: 75 }],
    [[101, 51], { x: 1, y: 0 }],
    [[40, 900], { x: 0, y: 100 }],
  ] as const)('at %o is %o, in whole percent and inside the photo', ([x, y], focus) => {
    expect(focusAt({ x, y }, box)).toEqual(focus);
  });
});
