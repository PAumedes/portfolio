/**
 * The pixels of a share image: a vertical photo whole on its paper, a horizontal one filling it
 * around its focus point. The local binding takes no notice of a trim, so what is cropped is
 * looked at through a stand-in.
 */
import sharp from 'sharp';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { getPlatformProxy, type PlatformProxy } from 'wrangler';
import { parseColour } from '../../src/domain/colour';
import { fillCrop } from '../../src/domain/share';
import { photoStore } from '../../src/media/photo-store';
import { exif, join } from '../support/jpeg';
import { valueOf } from '../support/result';
import { flippingImages } from './flipping-images';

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

/** Takes a camera file through the store and gives back the share image that it fills. */
async function filled(file: Uint8Array, y: number, images: ImagesBinding = flippingImages) {
  const bucket = platform.env.PHOTOS;
  const store = photoStore({ bucket, images });
  const { key, width, height } = valueOf(await store.receive(file));
  const crop = fillCrop({ width, height, focus: { x: 50, y } });
  if (!crop) throw new Error('This photo does not fill a share image');

  valueOf(await store.makeShare(key, { crop }));

  const stored = await bucket.get(
    `sizes/${key}/share-${crop.left}-${crop.top}-${crop.width}-${crop.height}.jpg`,
  );
  return new Uint8Array((await stored?.arrayBuffer()) ?? new ArrayBuffer(0));
}

/** The shape of a picture, and the colour of each of these points of it. */
async function look(file: Uint8Array | Buffer, points: (readonly [number, number])[]) {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  const colours = points.map(([x, y]) => {
    const offset = (y * info.width + x) * info.channels;
    return [...data.subarray(offset, offset + 3)];
  });
  return { size: [info.width, info.height], colours };
}

const block = (width: number, height: number, background: string) => ({
  create: { width, height, channels: 3 as const, background },
});

/** 1500 by 1000, grey with a red band across its top and a blue one across its bottom. */
const banded = () =>
  sharp(block(1500, 1000, '#808080'))
    .composite([
      { input: block(1500, 90, '#ff0000'), left: 0, top: 0 },
      { input: block(1500, 90, '#0000ff'), left: 0, top: 910 },
    ])
    .jpeg({ quality: 95 })
    .toBuffer();

it.each([
  [0, 'red', 'grey'],
  [50, 'grey', 'grey'],
  [100, 'grey', 'blue'],
])('fills with a horizontal photo, the focus %i down', async (y, top, bottom) => {
  const colours: Record<string, number[]> = {
    red: [255, 0, 0],
    grey: [128, 128, 128],
    blue: [0, 0, 255],
  };

  const made = await look(await filled(await banded(), y), [
    [5, 5],
    [1194, 5],
    [5, 624],
    [1194, 624],
  ]);

  expect(made.size).toEqual([1200, 630]);
  for (const [index, colour] of made.colours.entries()) {
    const wanted = colours[index < 2 ? top : bottom] ?? [];
    colour.forEach((part, at) => {
      expect(Math.abs(part - (wanted[at] ?? 0))).toBeLessThanOrEqual(6);
    });
  }
});

/** Red grows to the right and green downwards, so that every pixel tells where it was. */
async function graded(width: number, height: number): Promise<Buffer> {
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      pixels.set([(x * 255) / width, (y * 255) / height, 64], (y * width + x) * 3);
    }
  }
  return sharp(pixels, { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 95 })
    .toBuffer();
}

it.each([1, 2, 3, 4, 5, 6, 7, 8])(
  'crops the photo as it is seen, stored with orientation %i',
  async (orientation) => {
    // Stored wide or tall, so that it is seen 1500 by 1000.
    const stored = orientation < 5 ? await graded(1500, 1000) : await graded(1000, 1500);
    const file = join(stored.subarray(0, 2), exif({ orientation }), stored.subarray(2));
    // libvips applies the EXIF orientation itself, which says what upright is. A quarter of
    // the way down the 212 rows left over is row 53, and 788 rows fill the picture.
    const upright = await sharp(file).autoOrient().png().toBuffer();
    const expected = await sharp(upright)
      .extract({ left: 0, top: 53, width: 1500, height: 788 })
      .resize(1200, 630)
      .png()
      .toBuffer();
    const points = [20, 600, 1180].flatMap((x) => [20, 315, 610].map((y) => [x, y] as const));

    const made = await look(await filled(file, 25), points);

    const wanted = await look(expected, points);
    expect(made.size).toEqual([1200, 630]);
    made.colours.forEach((colour, index) => {
      colour.forEach((part, at) => {
        expect(Math.abs(part - (wanted.colours[index]?.[at] ?? 0))).toBeLessThanOrEqual(4);
      });
    });
  },
);

// It does not trim, so it keeps the middle: what is left to see is that no paper shows.
it('leaves no band beside a horizontal photo, through the local binding', async () => {
  const bytes = await filled(await banded(), 50, platform.env.IMAGES);

  const made = await look(bytes, [
    [2, 315],
    [1197, 315],
  ]);

  expect(made.size).toEqual([1200, 630]);
  expect(made.colours.flat().every((part) => Math.abs(part - 128) <= 4)).toBe(true);
});
