/** The files of a photo in R2: the master that was uploaded, and the sizes made from it. */
import { readJpeg } from '../domain/jpeg';
import { uprightTurn } from '../domain/orientation';
import { fail, ok, type Result } from '../domain/result';
import { SHARE_SIZE, type Frame } from '../domain/share';
import { widthsFor } from '../domain/sizes';
import { masterKey, shareKey, sizeKey, sizesPrefix } from './keys';

/** High enough that smooth studio backdrops do not band beside the paper of the page. */
const WEBP_QUALITY = 88;

/** One photo, filling or on a flat colour: small enough for any app that shows links. */
const SHARE_QUALITY = 85;

const QUOTA_USED = 9422;
/** Not an image, too many pixels, or a format it does not take. */
const UNREADABLE: readonly number[] = [9412, 9413, 9520];

export interface Received {
  /** The storage key of the photo. */
  readonly key: string;
  /** As the photo is seen, upright. */
  readonly width: number;
  readonly height: number;
  readonly warnings: readonly string[];
}

export interface Stored {
  readonly width: number;
  readonly height: number;
  readonly missing: readonly number[];
}

export interface PhotoStore {
  /** Checks an uploaded file and keeps it, without its metadata, under a new key. */
  receive(bytes: Uint8Array): Promise<Result<Received>>;
  /** Makes the size of one of the widths of a photo, unless it is there already. */
  makeSize(key: string, width: number): Promise<Result<null>>;
  /** Makes the share image of a photo in this frame, unless it is there already. */
  makeShare(key: string, frame: Frame): Promise<Result<null>>;
  /** A stored photo as it is seen, and the widths still to make; null without a master. */
  inspect(key: string): Promise<Stored | null>;
  /** Removes the master and every size. */
  delete(key: string): Promise<void>;
}

export function photoStore(bindings: { bucket: R2Bucket; images: ImagesBinding }): PhotoStore {
  const { bucket, images } = bindings;

  /** Stores as `path` what Images makes of the master, turned upright, unless it is there. */
  const transformed = async (
    key: string,
    master: R2Object,
    path: string,
    wanted: ImageTransform,
    output: ImageOutputOptions & { format: 'image/webp' | 'image/jpeg' },
  ): Promise<Result<null>> => {
    // Each transformation counts against the month, so none is made twice.
    if (await bucket.head(path)) return ok(null);

    const file = await bucket.get(masterKey(key));
    if (!file) return fail(`There is no photo "${key}"`);
    const turn = uprightTurn(Number(master.customMetadata?.orientation));
    // Within one transform Images trims before it turns, and a trim is of the upright photo.
    const apart = wanted.trim !== undefined && Object.keys(turn).length > 0;
    try {
      // R2 types its stream loosely; it is of bytes.
      const source = images.input(file.body as ReadableStream<Uint8Array>);
      const made = await (apart ? source.transform(turn) : source)
        .transform(apart ? wanted : { ...turn, ...wanted })
        .output(output);
      // Its length is not known until it has all arrived, and R2 asks for it. Read whole, it
      // is also stored whole or not at all.
      const bytes = await made.response().arrayBuffer();
      await bucket.put(path, bytes, { httpMetadata: { contentType: output.format } });
    } catch (error) {
      const reason = expectedFailure(error);
      if (reason === null) throw error;
      return fail(reason);
    }
    // A delete while it was being made did not see it.
    if (!(await bucket.head(masterKey(key)))) {
      await bucket.delete(path);
      return fail(`There is no photo "${key}"`);
    }
    return ok(null);
  };

  return {
    async receive(bytes) {
      const read = readJpeg(bytes);
      if (!read.ok) return read;
      const { width, height, orientation, warnings, pieces } = read.value;
      const key = crypto.randomUUID();
      // A blob has a known length, which R2 asks of what it stores.
      await bucket.put(masterKey(key), new Blob([...pieces]), {
        httpMetadata: { contentType: 'image/jpeg' },
        customMetadata: {
          orientation: String(orientation),
          width: String(width),
          height: String(height),
        },
      });
      return ok({ key, width, height, warnings });
    },

    async makeSize(key, width) {
      const master = await bucket.head(masterKey(key));
      if (!master) return fail(`There is no photo "${key}"`);
      const widths = widthsFor(Number(master.customMetadata?.width));
      if (!widths.includes(width)) {
        return fail(`This photo has the widths ${widths.join(', ')}, not ${width}`);
      }
      return transformed(
        key,
        master,
        sizeKey(key, width),
        { width },
        {
          format: 'image/webp',
          quality: WEBP_QUALITY,
        },
      );
    },

    async makeShare(key, frame) {
      const master = await bucket.head(masterKey(key));
      if (!master) return fail(`There is no photo "${key}"`);
      // Filled by the part of the photo that was chosen here, not one that Images would choose;
      // or the whole photo, with the colour of its paper where it does not reach.
      const wanted: ImageTransform =
        'crop' in frame
          ? { trim: frame.crop, ...SHARE_SIZE, fit: 'cover' }
          : { ...SHARE_SIZE, fit: 'pad', background: frame.colour };
      return transformed(key, master, shareKey(key, frame), wanted, {
        format: 'image/jpeg',
        quality: SHARE_QUALITY,
      });
    },

    async inspect(key) {
      const master = await bucket.head(masterKey(key));
      if (!master) return null;
      const width = Number(master.customMetadata?.width);
      const height = Number(master.customMetadata?.height);
      const { objects } = await bucket.list({ prefix: sizesPrefix(key) });
      const made = new Set(objects.map((object) => object.key));
      const missing = widthsFor(width).filter((size) => !made.has(sizeKey(key, size)));
      return { width, height, missing };
    },

    async delete(key) {
      await bucket.delete(masterKey(key));
      for (let more = true; more;) {
        const { objects, truncated } = await bucket.list({ prefix: sizesPrefix(key) });
        if (objects.length > 0) await bucket.delete(objects.map((object) => object.key));
        more = truncated;
      }
    },
  };
}

/** What to tell of an error that can be expected of Images, or null for any other. */
function expectedFailure(error: unknown): string | null {
  const code = error instanceof Error && 'code' in error ? error.code : null;
  if (code === QUOTA_USED) {
    return 'The monthly free transformations are used up. Try again next month.';
  }
  return typeof code === 'number' && UNREADABLE.includes(code)
    ? 'Cloudflare Images cannot read this photo. Export it again as a JPEG.'
    : null;
}
