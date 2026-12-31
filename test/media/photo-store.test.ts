import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { photoStore } from '../../src/media/photo-store';
import { EOI, SOI, exif, frame, jpeg, join, scan, segment } from '../support/jpeg';
import { colour } from '../support/builders';
import { picture, streamOf } from '../support/picture';
import { errorOf, valueOf } from '../support/result';
import { reset } from 'cloudflare:test';

const store = () => photoStore({ bucket: env.PHOTOS, images: env.IMAGES });

const keys = async () => (await env.PHOTOS.list()).objects.map(({ key }) => key);

const bytesOf = async (key: string) => {
  const file = await env.PHOTOS.get(key);
  if (!file) throw new Error(`No file at ${key}`);
  return new Uint8Array(await file.arrayBuffer());
};

const sizeOf = async (key: string) => env.IMAGES.info(streamOf(await bytesOf(key)));

interface Asked {
  transform?: ImageTransform;
  /** Every one asked for, in the order Images applies them. */
  transforms: ImageTransform[];
  output?: ImageOutputOptions;
  calls: number;
}

/** An Images binding that records what it is asked, and answers with `outcome`. */
function fakeImages(outcome: () => Uint8Array = () => new Uint8Array([1, 2, 3])) {
  const asked: Asked = { calls: 0, transforms: [] };
  const images = {
    input: () => {
      asked.calls++;
      const transformer = {
        transform: (transform: ImageTransform) => {
          asked.transform = transform;
          asked.transforms.push(transform);
          return transformer;
        },
        output: (output: ImageOutputOptions) => {
          asked.output = output;
          return Promise.resolve().then(() => {
            const bytes = outcome();
            return { response: () => new Response(bytes) };
          });
        },
      };
      return transformer;
    },
  } as unknown as ImagesBinding;
  return { asked, store: photoStore({ bucket: env.PHOTOS, images }) };
}

const failing = (code: number) =>
  fakeImages(() => {
    throw Object.assign(new Error(`ERROR ${code}`), { code });
  }).store;

beforeEach(async () => {
  await reset();
});

describe('receive', () => {
  it('keeps the cleaned file as the master, under a new key', async () => {
    const file = join(
      SOI,
      segment(0xfe, 'SECRET'),
      exif({ orientation: 6 }),
      frame(3000, 2000),
      scan(),
      EOI,
      'TRAILING',
    );

    const received = valueOf(await store().receive(file));

    expect(received).toMatchObject({ width: 2000, height: 3000, warnings: [] });
    expect(received.key).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect(await keys()).toEqual([`masters/${received.key}.jpg`]);
    expect(await bytesOf(`masters/${received.key}.jpg`)).toEqual(
      join(SOI, frame(3000, 2000), scan(), EOI),
    );
    const head = await env.PHOTOS.head(`masters/${received.key}.jpg`);
    expect(head?.customMetadata).toEqual({ orientation: '6', width: '2000', height: '3000' });
    expect(head?.httpMetadata?.contentType).toBe('image/jpeg');
  });

  it('gives the same file another key the second time', async () => {
    const first = valueOf(await store().receive(jpeg()));
    const second = valueOf(await store().receive(jpeg()));

    expect(second.key).not.toBe(first.key);
  });

  it('stores nothing of a file it refuses', async () => {
    expect(errorOf(await store().receive(new TextEncoder().encode('a text')))).toBe(
      'Not a JPEG file',
    );
    expect(await keys()).toEqual([]);
  });
});

describe('makeSize', () => {
  it('makes a WebP of the width asked, upright', async () => {
    const received = valueOf(await store().receive(await picture(1000, 600)));

    valueOf(await store().makeSize(received.key, 480));

    const size = `sizes/${received.key}/480.webp`;
    expect(await sizeOf(size)).toMatchObject({ format: 'image/webp', width: 480, height: 288 });
    expect((await env.PHOTOS.head(size))?.httpMetadata?.contentType).toBe('image/webp');
  });

  it('asks for the turn of the stored orientation, the width and quality 88', async () => {
    const { asked, store: faked } = fakeImages();
    const file = jpeg(exif({ orientation: 5 }));
    const { key } = valueOf(await faked.receive(file));

    valueOf(await faked.makeSize(key, 800));

    expect(asked.transform).toEqual({ flip: 'h', rotate: 270, width: 800 });
    expect(asked.output).toEqual({ format: 'image/webp', quality: 88 });
  });

  it('spends no second transformation on a size it has', async () => {
    const { asked, store: faked } = fakeImages();
    const { key } = valueOf(await faked.receive(jpeg()));

    valueOf(await faked.makeSize(key, 480));
    valueOf(await faked.makeSize(key, 480));

    expect(asked.calls).toBe(1);
  });

  it.each([100, 481, 2999, 3000, 4000, 0, -480, 480.5])(
    'makes no size of %s px of a photo 3000 wide',
    async (width) => {
      const { asked, store: faked } = fakeImages();
      const { key } = valueOf(await faked.receive(jpeg()));

      expect(errorOf(await faked.makeSize(key, width))).toContain('480, 800, 1200, 1800, 2560');
      expect(asked.calls).toBe(0);
    },
  );

  it('fails for a key it does not have', async () => {
    expect(errorOf(await store().makeSize('nobody', 480))).toBe('There is no photo "nobody"');
  });

  it.each([
    [9422, 'monthly free transformations are used up'],
    [9412, 'cannot read this photo'],
    [9413, 'cannot read this photo'],
    [9520, 'cannot read this photo'],
  ])('says what error %i means, and leaves no file', async (code, message) => {
    const faked = failing(code);
    const { key } = valueOf(await faked.receive(jpeg()));

    expect(errorOf(await faked.makeSize(key, 480))).toContain(message);
    expect(await keys()).toEqual([`masters/${key}.jpg`]);
  });

  it('throws on any other error, and leaves no file', async () => {
    const faked = failing(9523);
    const { key } = valueOf(await faked.receive(jpeg()));

    await expect(faked.makeSize(key, 480)).rejects.toThrow('ERROR 9523');
    expect(await keys()).toEqual([`masters/${key}.jpg`]);
  });
});

describe('makeShare', () => {
  it('asks for the whole photo, upright, on the colour, and only once', async () => {
    const { asked, store: faked } = fakeImages();
    const { key } = valueOf(await faked.receive(jpeg(exif({ orientation: 6 }))));

    valueOf(await faked.makeShare(key, { colour: colour('#fde9fb') }));
    valueOf(await faked.makeShare(key, { colour: colour('#fde9fb') }));

    expect(asked).toMatchObject({
      calls: 1,
      // One step, so that pictures made before are made the same.
      transforms: [{ rotate: 90, width: 1200, height: 630, fit: 'pad', background: '#fde9fb' }],
      output: { format: 'image/jpeg', quality: 85 },
    });
    expect(await keys()).toContain(`sizes/${key}/share-fde9fb.jpg`);
  });

  // Images trims before it turns, so the crop of the upright photo waits for a second step.
  it('crops after turning the photo upright, then fills the picture', async () => {
    const { asked, store: faked } = fakeImages();
    const { key } = valueOf(await faked.receive(jpeg(exif({ orientation: 6 }))));
    const crop = { left: 0, top: 213, width: 3000, height: 1575 };

    valueOf(await faked.makeShare(key, { crop }));

    expect(asked.transforms).toEqual([
      { rotate: 90 },
      { trim: crop, width: 1200, height: 630, fit: 'cover' },
    ]);
    expect(await keys()).toContain(`sizes/${key}/share-0-213-3000-1575.jpg`);
  });

  it('crops an upright photo in one step', async () => {
    const { asked, store: faked } = fakeImages();
    const { key } = valueOf(await faked.receive(jpeg()));
    const crop = { left: 0, top: 0, width: 3000, height: 1575 };

    valueOf(await faked.makeShare(key, { crop }));

    expect(asked.transforms).toEqual([{ trim: crop, width: 1200, height: 630, fit: 'cover' }]);
  });

  it('says why when the free transformations are used up', async () => {
    const faked = failing(9422);
    const { key } = valueOf(await faked.receive(jpeg()));

    expect(errorOf(await faked.makeShare(key, { colour: colour('#000000') }))).toContain('used up');
  });

  it('goes with the photo', async () => {
    const faked = fakeImages().store;
    const { key } = valueOf(await faked.receive(jpeg()));
    valueOf(await faked.makeShare(key, { colour: colour('#000000') }));

    await faked.delete(key);

    expect(await keys()).toEqual([]);
  });
});

describe('delete', () => {
  it('removes the master and every size of one photo alone', async () => {
    const faked = fakeImages().store;
    const gone = valueOf(await faked.receive(jpeg()));
    const kept = valueOf(await faked.receive(jpeg()));
    for (const width of [480, 800]) valueOf(await faked.makeSize(gone.key, width));
    valueOf(await faked.makeSize(kept.key, 480));

    await faked.delete(gone.key);

    expect(await keys()).toEqual([`masters/${kept.key}.jpg`, `sizes/${kept.key}/480.webp`]);
  });
});

describe('delete with more sizes than one listing gives', () => {
  it('goes on until none are left', async () => {
    const faked = fakeImages().store;
    const { key } = valueOf(await faked.receive(jpeg()));
    for (const width of [480, 800, 1200]) valueOf(await faked.makeSize(key, width));
    // R2 may give fewer than it could, and say that there are more.
    const bucket = {
      list: (options: R2ListOptions) => env.PHOTOS.list({ ...options, limit: 1 }),
      delete: (which: string | string[]) => env.PHOTOS.delete(which),
    } as unknown as R2Bucket;

    await photoStore({ bucket, images: env.IMAGES }).delete(key);

    expect(await keys()).toEqual([]);
  });
});

describe('delete while a size is being made', () => {
  it('leaves no size behind, and makeSize fails', async () => {
    let answer = () => {};
    let asked = () => {};
    const reached = new Promise<void>((resolve) => (asked = resolve));
    const held = new Promise<void>((resolve) => (answer = resolve));
    const images = {
      input: () => {
        const transformer = {
          transform: () => transformer,
          output: async () => {
            asked();
            await held;
            return { response: () => new Response('a size') };
          },
        };
        return transformer;
      },
    } as unknown as ImagesBinding;
    const slow = photoStore({ bucket: env.PHOTOS, images });
    const { key } = valueOf(await slow.receive(jpeg()));

    const making = slow.makeSize(key, 480);
    await reached;
    await slow.delete(key);
    answer();

    expect(errorOf(await making)).toBe(`There is no photo "${key}"`);
    expect(await keys()).toEqual([]);
  });
});

describe('inspect', () => {
  it('tells the upright size of a stored master and which sizes are missing', async () => {
    const real = photoStore({ bucket: env.PHOTOS, images: env.IMAGES });
    const { key } = valueOf(await real.receive(await picture(900, 1200)));

    expect(await real.inspect(key)).toEqual({ width: 900, height: 1200, missing: [480, 800, 900] });

    valueOf(await real.makeSize(key, 800));

    expect((await real.inspect(key))?.missing).toEqual([480, 900]);
  });

  it('knows nothing of a key without a master', async () => {
    await env.PHOTOS.put('sizes/gone/480.webp', 'bytes');

    expect(await photoStore({ bucket: env.PHOTOS, images: env.IMAGES }).inspect('gone')).toBeNull();
  });
});
