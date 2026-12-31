import { describe, expect, it } from 'vitest';
import { createPaper, flatPaper } from '../../src/domain/paper';
import { firstInRack, shareShot } from '../../src/domain/share';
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

    expect(shot?.frame.colour).toBe('#222222');
  });

  it('takes the paper of the photo where it has its own', () => {
    const photos = [photo('one', { paper: flatPaper(colour('#abcdef')) })];

    expect(shareShot({ ...series('Lilac'), photos })?.frame.colour).toBe('#abcdef');
  });

  it('is none for a series without photos', () => {
    expect(shareShot({ ...series('Lilac'), photos: [] })).toBeNull();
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
