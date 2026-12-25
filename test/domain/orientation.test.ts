import { describe, expect, it } from 'vitest';
import { uprightTurn, type Turn } from '../../src/domain/orientation';

type Picture = readonly (readonly string[])[];

const UPRIGHT: Picture = [
  ['a', 'b', 'c'],
  ['d', 'e', 'f'],
];

/** How a camera stores the upright picture under each orientation, as EXIF defines them. */
const STORED: Record<number, Picture> = {
  1: UPRIGHT,
  2: [
    ['c', 'b', 'a'],
    ['f', 'e', 'd'],
  ],
  3: [
    ['f', 'e', 'd'],
    ['c', 'b', 'a'],
  ],
  4: [
    ['d', 'e', 'f'],
    ['a', 'b', 'c'],
  ],
  5: [
    ['a', 'd'],
    ['b', 'e'],
    ['c', 'f'],
  ],
  6: [
    ['c', 'f'],
    ['b', 'e'],
    ['a', 'd'],
  ],
  7: [
    ['f', 'c'],
    ['e', 'b'],
    ['d', 'a'],
  ],
  8: [
    ['d', 'a'],
    ['e', 'b'],
    ['f', 'c'],
  ],
};

const mirrored = (picture: Picture): Picture => picture.map((row) => row.toReversed());
const upsideDown = (picture: Picture): Picture => picture.toReversed();
const quarterClockwise = (picture: Picture): Picture =>
  (picture[0] ?? []).map((_, column) => picture.toReversed().map((row) => row[column] ?? ''));

/** As Cloudflare Images does it: the flip first, then the turn. */
function apply(picture: Picture, { flip, rotate }: Turn): Picture {
  let turned = flip === 'h' ? mirrored(picture) : picture;
  if (flip === 'v') turned = upsideDown(turned);
  for (let degrees = 0; degrees < (rotate ?? 0); degrees += 90) turned = quarterClockwise(turned);
  return turned;
}

describe('uprightTurn', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('brings orientation %i upright', (orientation) => {
    expect(apply(STORED[orientation] ?? [], uprightTurn(orientation))).toEqual(UPRIGHT);
  });

  it('leaves alone what needs no turn', () => {
    expect(uprightTurn(1)).toEqual({});
    expect(uprightTurn(99)).toEqual({});
  });
});
