/** The pixels of a share image: the whole photo, upright, on its paper. */
import sharp from 'sharp';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { getPlatformProxy, type PlatformProxy } from 'wrangler';
import { parseColour } from '../../src/domain/colour';
import { photoStore } from '../../src/media/photo-store';
import { exif, join } from '../support/jpeg';
import { valueOf } from '../support/result';

type Bindings = { PHOTOS: R2Bucket; IMAGES: ImagesBinding };
let platform: PlatformProxy<Bindings>;

beforeAll(async () => {
  platform = await getPlatformProxy<Bindings>({ persist: false, remoteBindings: false });
});

afterAll(async () => {
  await platform.dispose();
});

it('pads a photo taken sideways to 1200 by 630 with the colour of its paper', async () => {
  const { PHOTOS: bucket, IMAGES: images } = platform.env;
  // Stored wide, seen upright: a dark picture of 600 by 900.
  const wide = await sharp({
    create: { width: 900, height: 600, channels: 3, background: '#101010' },
  })
    .jpeg()
    .toBuffer();
  const store = photoStore({ bucket, images });
  const file = join(wide.subarray(0, 2), exif({ orientation: 6 }), wide.subarray(2));
  const { key } = valueOf(await store.receive(file));

  valueOf(await store.makeShare(key, { colour: valueOf(parseColour('#3080c0')) }));

  const stored = await bucket.get(`sizes/${key}/share-3080c0.jpg`);
  const made = new Uint8Array((await stored?.arrayBuffer()) ?? new ArrayBuffer(0));
  const { data, info } = await sharp(made).raw().toBuffer({ resolveWithObject: true });
  expect([info.width, info.height]).toEqual([1200, 630]);
  const at = (x: number, y: number) => {
    const offset = (y * info.width + x) * info.channels;
    return [...data.subarray(offset, offset + 3)];
  };
  const near = (colour: number[], wanted: number[]) =>
    colour.every((part, index) => Math.abs(part - (wanted[index] ?? 0)) <= 4);
  const paper = [0x30, 0x80, 0xc0];
  const photo = [0x10, 0x10, 0x10];
  // 420 by 630 in the middle: paper to the sides, and the photo from top to bottom.
  expect(near(at(5, 5), paper)).toBe(true);
  expect(near(at(1194, 624), paper)).toBe(true);
  expect(near(at(380, 315), paper)).toBe(true);
  expect(near(at(400, 315), photo)).toBe(true);
  expect(near(at(600, 3), photo)).toBe(true);
  expect(near(at(600, 626), photo)).toBe(true);
});
