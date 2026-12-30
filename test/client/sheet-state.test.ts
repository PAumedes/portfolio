import { describe, expect, it } from 'vitest';

import { afterTap, openingNow, type SheetPhoto } from '../../src/client/admin/sheet-state';

const upright = (id: number, homePosition: number | null = null): SheetPhoto => ({
  id,
  width: 600,
  height: 900,
  homePosition,
  onPhone: false,
});
const sheet = [upright(1), upright(2), upright(3)];

describe('the photos a series opens with, as the sheet shows them', () => {
  it('are those the site picks by itself while nothing was tapped', () => {
    expect(openingNow('pair', sheet, [])).toEqual([1, 2]);
    expect(openingNow('single', [upright(3), upright(1)], [])).toEqual([3]);
  });

  it('are those tapped, without any that left the sheet', () => {
    expect(openingNow('pair', sheet, [3, 9, 1])).toEqual([3, 1]);
  });

  it('take a tapped one in, letting go of the oldest', () => {
    expect(afterTap('pair', sheet, [], 3)).toEqual([2, 3]);
    expect(afterTap('single', sheet, [2], 3)).toEqual([3]);
  });

  it('never let go of the last', () => {
    expect(afterTap('single', sheet, [2], 2)).toEqual([2]);
  });

  it('are said by no tap once they are what opens by itself again', () => {
    expect(afterTap('single', sheet, [2], 1)).toEqual([]);
    const stored = [upright(1), upright(2, 0), upright(3)];
    expect(afterTap('single', stored, [3], 2)).toEqual([]);
  });
});

describe('the room of the layout chosen', () => {
  const marked = [upright(1, 0), upright(2, 1), upright(3)];

  it('shows the first alone of two tapped or stored, and both again on going back', () => {
    expect(openingNow('cover', sheet, [2, 3], 'pair')).toEqual([2]);
    expect(openingNow('cover', marked, [], 'pair')).toEqual([1]);
    expect(openingNow('pair', sheet, [2, 3], 'pair')).toEqual([2, 3]);
    expect(openingNow('pair', marked, [], 'pair')).toEqual([1, 2]);
  });

  it('shows what is stored over it as it is', () => {
    expect(openingNow('single', marked, [], 'single')).toEqual([1, 2]);
  });
});
