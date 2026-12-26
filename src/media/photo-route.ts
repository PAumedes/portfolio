import type { Context } from 'hono';
import { widthsFor } from '../domain/sizes';
import { sizeKey } from './keys';

export interface PhotoFiles {
  readonly bucket: () => R2Bucket;
  /** The width of the photo under this key; null unless it may be seen here. */
  readonly widthOf: (key: string) => Promise<number | null>;
  /** What the addresses start with, before `<storage key>/<width>.webp`. */
  readonly prefix: string;
  readonly cache: string;
}

/** A storage key and a width, as `<key>/<width>.webp`. */
const SIZE = /^([\w-]+)\/([1-9]\d{0,4})\.webp$/;
const MAXIMUM_KEY_LENGTH = 200;

/**
 * For the public: a day, then checked again by ETag. A photo that is unpublished or deleted, as
 * a model may ask, is gone from every cache within that.
 */
export const PUBLIC_CACHE = 'public, max-age=86400';

/**
 * Serves `<prefix><storage key>/<width>.webp`, for the widths of the photo alone. The address
 * can only name a size, so the master is out of reach.
 */
export function photoRoute({ bucket, widthOf, prefix, cache }: PhotoFiles) {
  return async (c: Context): Promise<Response> => {
    const [, key, wanted] = SIZE.exec(c.req.path.slice(prefix.length)) ?? [];
    if (key === undefined || key.length > MAXIMUM_KEY_LENGTH) return c.notFound();
    const width = Number(wanted);
    const whole = await widthOf(key);
    if (whole === null || !widthsFor(whole).includes(width)) return c.notFound();

    return serveFile(c, bucket(), sizeKey(key, width), cache);
  };
}

/** A file of the bucket, or the page that says there is none. */
export async function serveFile(
  c: Context,
  bucket: R2Bucket,
  path: string,
  cache: string,
): Promise<Response> {
  const file = await bucket.head(path);
  if (!file) return c.notFound();

  const unchanged = isCurrent(c.req.header('If-None-Match'), file.httpEtag);
  const bodiless = unchanged || c.req.method === 'HEAD';
  const stored = bodiless ? null : await bucket.get(path);
  // Deleted since it was looked up. Said before any header that would let it be kept.
  if (!bodiless && !stored) return c.notFound();

  c.header('ETag', file.httpEtag);
  c.header('Cache-Control', cache);
  if (unchanged) return c.body(null, 304);

  c.header('Content-Type', file.httpMetadata?.contentType ?? 'image/webp');
  c.header('Content-Length', String(file.size));
  return stored ? c.body(stored.body) : c.body(null);
}

/** `If-None-Match` compares weakly (RFC 9110, 13.1.2). */
function isCurrent(asked: string | undefined, etag: string): boolean {
  if (!asked) return false;
  return asked
    .split(',')
    .map((tag) => tag.trim().replace(/^W\//, ''))
    .some((tag) => tag === etag || tag === '*');
}
