/**
 * The pipeline from a camera file to the sizes served, looking at the pixels. It runs in Node,
 * where sharp can draw the files and read what comes out, against the local R2.
 */
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getPlatformProxy, type PlatformProxy } from 'wrangler';
import { photoStore } from '../../src/media/photo-store';
import { exif, join, segment } from '../support/jpeg';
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

/** A wide picture, grey but for a red top left corner and a green top right one. */
async function marked(): Promise<Buffer> {
  const square = (colour: string) => ({
    create: { width: 150, height: 150, channels: 3 as const, background: colour },
  });
  return sharp({ create: { width: 900, height: 600, channels: 3, background: '#808080' } })
    .composite([
      { input: square('#ff0000'), left: 0, top: 0 },
      { input: square('#00ff00'), left: 750, top: 0 },
    ])
    .jpeg({ quality: 95 })
    .toBuffer();
}

/** The same file with these segments after its start, and anything after its end. */
const withExtras = (file: Uint8Array, segments: Uint8Array[], after = '') =>
  join(file.subarray(0, 2), ...segments, file.subarray(2), after);

/** The shape of a picture and the colour near each of its corners, as a name. */
async function corners(file: Uint8Array | Buffer) {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number) => {
    const offset = (y * info.width + x) * info.channels;
    const [red = 0, green = 0] = data.subarray(offset, offset + 3);
    if (red > 180 && green < 90) return 'red';
    return green > 180 && red < 90 ? 'green' : 'grey';
  };
  const inset = Math.round(Math.min(info.width, info.height) / 12);
  const [right, bottom] = [info.width - inset, info.height - inset];
  return {
    landscape: info.width > info.height,
    topLeft: at(inset, inset),
    topRight: at(right, inset),
    bottomLeft: at(inset, bottom),
    bottomRight: at(right, bottom),
  };
}

/** Takes a camera file through the store and gives back the size made of it. */
async function served(file: Uint8Array, images: ImagesBinding) {
  const bucket = platform.env.PHOTOS;
  const store = photoStore({ bucket, images });
  const { key, width } = valueOf(await store.receive(file));
  valueOf(await store.makeSize(key, Math.min(480, width)));
  const read = async (path: string) => {
    const stored = await bucket.get(path);
    if (!stored) throw new Error(`No file at ${path}`);
    return new Uint8Array(await stored.arrayBuffer());
  };
  return {
    master: await read(`masters/${key}.jpg`),
    size: await read(`sizes/${key}/480.webp`),
  };
}

describe('a photo of each orientation ends upright', () => {
  // The local binding does not flip, so the mirrored orientations go to a stand-in that does.
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('orientation %i, through a stand-in', async (orientation) => {
    const file = withExtras(await marked(), [exif({ orientation })]);
    // libvips applies the EXIF orientation itself, which says what upright is.
    const upright = await corners(await sharp(file).autoOrient().png().toBuffer());

    const { size } = await served(file, flippingImages);

    expect(await corners(size)).toEqual(upright);
  });

  it.each([1, 3, 6, 8])('orientation %i, through the local binding', async (orientation) => {
    const file = withExtras(await marked(), [exif({ orientation })]);
    const upright = await corners(await sharp(file).autoOrient().png().toBuffer());

    const { size } = await served(file, platform.env.IMAGES);

    expect(await corners(size)).toEqual(upright);
  });
});

describe('metadata', () => {
  const secrets = [
    'GPS-SECRET',
    'XMP-SECRET',
    'IPTC-SECRET',
    'COMMENT-SECRET',
    'THUMBNAIL-SECRET',
    'TRAILING-SECRET',
  ];

  it('is in neither the master nor any size', async () => {
    const file = withExtras(
      await marked(),
      [
        exif({ orientation: 6 }),
        segment(0xe1, 'Exif\0\0', 'MM', [0, 42, 0, 0, 0, 8, 0, 0], 'GPS-SECRET THUMBNAIL-SECRET'),
        segment(0xe1, 'http://ns.adobe.com/xap/1.0/\0', 'XMP-SECRET'),
        segment(0xed, 'Photoshop 3.0\0', 'IPTC-SECRET'),
        segment(0xfe, 'COMMENT-SECRET'),
      ],
      'TRAILING-SECRET',
    );
    const found = (bytes: Uint8Array) => {
      const text = Buffer.from(bytes).toString('latin1');
      return [...secrets, 'Exif'].filter((secret) => text.includes(secret));
    };
    expect(found(file)).toEqual([...secrets, 'Exif']);

    for (const images of [platform.env.IMAGES, flippingImages]) {
      const { master, size } = await served(file, images);

      expect(found(master)).toEqual([]);
      expect(found(size)).toEqual([]);
      expect((await sharp(size).metadata()).exif).toBeUndefined();
    }
  });
});
