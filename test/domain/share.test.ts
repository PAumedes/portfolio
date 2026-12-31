import { describe, expect, it } from 'vitest';
import { createPaper, flatPaper } from '../../src/domain/paper';
import { fillCrop, firstInRack, frameName, shareShot } from '../../src/domain/share';
import { colour, photo, series } from '../support/builders';
import { valueOf } from '../support/result';

const graded = valueOf(
  createPaper('vertical', [
    { colour: colour('#111111'), position: 0 },
    { colour: colour('#222222'), position: 40 },
    { colour: colour('#333333'), position: 70 },
    { colour: colour('#444444'), position: 100 },
  ]),
);

describe('the picture of a link to a series', () => {
  it('is the photo that opens it, on its paper', () => {
    const photos = [photo('one'), photo('two', { homePosition: 0 })];

    expect(shareShot({ ...series('Lilac'), photos })).toEqual({
      photo: photos[1],
      frame: { colour: '#fde9fb' },
    });
  });

  it('takes the colour nearest the middle of a paper that changes', () => {
    const shot = shareShot({ ...series('Grey', { paper: graded }), photos: [photo('one')] });

    expect(shot?.frame).toEqual({ colour: '#222222' });
  });

  it('takes the paper of the photo where it has its own', () => {
    const photos = [photo('one', { paper: flatPaper(colour('#abcdef')) })];

    expect(shareShot({ ...series('Lilac'), photos })?.frame).toEqual({ colour: '#abcdef' });
  });

  it('is none for a series without photos', () => {
    expect(shareShot({ ...series('Lilac'), photos: [] })).toBeNull();
  });
});

/** Of a photo of this size, what a share image that it fills keeps. */
const cropOf = (width: number, height: number, x = 50, y = 50) =>
  fillCrop({ width, height, focus: { x, y } });

describe('the part of a photo that fills a share image', () => {
  it.each([
    [3000, 2000, { left: 0, top: 213, width: 3000, height: 1575 }],
    // Exactly 30% is taken away.
    [4000, 3000, { left: 0, top: 450, width: 4000, height: 2100 }],
    [1920, 1080, { left: 0, top: 36, width: 1920, height: 1008 }],
    [2400, 1000, { left: 248, top: 0, width: 1905, height: 1000 }],
    [2720, 1000, { left: 408, top: 0, width: 1905, height: 1000 }],
    [1200, 630, { left: 0, top: 0, width: 1200, height: 630 }],
  ])('of %i by %i is as wide or as tall as the photo', (width, height, crop) => {
    expect(cropOf(width, height)).toEqual(crop);
  });

  it.each([
    [2000, 3000],
    [3000, 3000],
    // Each would lose more than 30%.
    [1250, 1000],
    [3999, 3000],
    [2722, 1000],
    [6000, 1000],
  ])('is none for %i by %i, which is shown whole', (width, height) => {
    expect(cropOf(width, height)).toBeNull();
  });

  // As `object-position` does: this much of what is left over is before the crop.
  it.each([
    [0, 0],
    [25, 106],
    [100, 425],
  ])('with the focus at %i down, starts %i from the top', (y, top) => {
    expect(cropOf(3000, 2000, 80, y)).toMatchObject({ left: 0, top });
  });

  it.each([
    [0, 0],
    [20, 99],
    [100, 495],
  ])('with the focus at %i across, starts %i from the left', (x, left) => {
    expect(cropOf(2400, 1000, x, 80)).toMatchObject({ left, top: 0 });
  });
});

describe('the frame of a share image', () => {
  it('is the crop of a photo that fills it, around its focus point', () => {
    const wide = photo('one', { width: 3000, height: 2000, focus: { x: 50, y: 0 } });

    const shot = shareShot({ ...series('Lilac'), photos: [wide] });

    expect(shot?.frame).toEqual({ crop: { left: 0, top: 0, width: 3000, height: 1575 } });
  });

  it('is named by the colour, or by the crop', () => {
    expect(frameName({ colour: colour('#fde9fb') })).toBe('fde9fb');
    expect(frameName({ crop: { left: 0, top: 213, width: 3000, height: 1575 } })).toBe(
      '0-213-3000-1575',
    );
  });
});

describe('the first series of the rack', () => {
  it('is the one at the first place, whatever the order of the list', () => {
    const list = [
      series('Outside'),
      series('Second', { homePosition: 1 }),
      series('First', { homePosition: 0 }),
    ];

    expect(firstInRack(list)?.slug).toBe('first');
    expect(firstInRack([series('Outside')])).toBeUndefined();
  });
});
