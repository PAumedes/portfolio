import { describe, expect, it } from 'vitest';
import { gesture } from '../../src/client/admin/drag-gesture';

describe('what a press on a list is', () => {
  it.each([
    // A mouse drags as soon as it has moved past a shaky click.
    ['mouse', 2, 0, 'wait'],
    ['mouse', 7, 0, 'drag'],
    ['pen', 7, 0, 'drag'],
    // A finger that moves at once is scrolling; one that rests first is dragging.
    ['touch', 0, 100, 'wait'],
    ['touch', 12, 100, 'scroll'],
    ['touch', 4, 400, 'drag'],
    ['touch', 40, 400, 'drag'],
  ] as const)('%s moved %d px after %d ms: %s', (pointer, moved, held, meant) => {
    expect(gesture(pointer, moved, held)).toBe(meant);
  });
});
