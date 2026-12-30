import { describe, expect, it } from 'vitest';

import {
  afterPhoneTap,
  afterTap,
  openingNow,
  phoneNow,
  type SheetPhoto,
} from '../../src/client/admin/sheet-state';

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

describe('the photo of the sheet that phones open with', () => {
  const wide = (id: number): SheetPhoto => ({ ...upright(id), width: 900, height: 600 });
  const photos = [wide(1), upright(2), upright(3)];

  it('is the chosen one, or else the first vertical, before a horizontal opening', () => {
    expect(phoneNow('cover', photos, [], 'cover')).toBe(2);
    const chosen = photos.map((one) => ({ ...one, onPhone: one.id === 3 }));
    expect(phoneNow('cover', chosen, [], 'cover')).toBe(3);
  });

  it('is none where the series opens with a vertical one, by what was tapped', () => {
    expect(phoneNow('single', photos, [2], 'single')).toBeUndefined();
    expect(phoneNow('single', photos, [], 'single')).toBe(2);
  });

  it('follows the layout, which may open with other photos', () => {
    expect(phoneNow('pair', photos, [], 'cover')).toBeUndefined();
  });

  it('is chosen by a tap, and left to phones by a second one', () => {
    expect(afterPhoneTap(undefined, 3)).toBe(3);
    expect(afterPhoneTap(2, 3)).toBe(3);
    expect(afterPhoneTap(3, 3)).toBeUndefined();
  });
});
