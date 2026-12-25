import type { Context } from 'hono';
import { widthsFor } from '../domain/sizes';
import { sizeKey } from './keys';

export interface PhotoFiles {
  readonly bucket: () => R2Bucket;
  /** The width of the photo under this key; null unless the public may see it. */
  readonly publishedWidth: (key: string) => Promise<number | null>;
}

/** A storage key and a width, as `<key>/<width>.webp`. */
const SIZE = /^([\w-]+)\/([1-9]\d{0,4})\.webp$/;
const MAXIMUM_KEY_LENGTH = 200;

/**
 * A day, then checked again by ETag: a photo that is unpublished or deleted, as a model may
 * ask, is gone from every cache within that.
 */
const CACHE = 'public, max-age=86400';

/**
 * Serves `/photos/<storage key>/<width>.webp`, for the widths of the photo alone. The address
 * can only name a size, so the master is out of reach.
 */
export function photoRoute({ bucket, publishedWidth }: PhotoFiles) {
  return async (c: Context): Promise<Response> => {
    const [, key, wanted] = SIZE.exec(c.req.path.slice('/photos/'.length)) ?? [];
    if (key === undefined || key.length > MAXIMUM_KEY_LENGTH) return c.notFound();
    const width = Number(wanted);
    const whole = await publishedWidth(key);
    if (whole === null || !widthsFor(whole).includes(width)) return c.notFound();

    const path = sizeKey(key, width);
    const file = await bucket().head(path);
    if (!file) return c.notFound();

    c.header('ETag', file.httpEtag);
    c.header('Cache-Control', CACHE);
    if (isCurrent(c.req.header('If-None-Match'), file.httpEtag)) return c.body(null, 304);

    c.header('Content-Type', file.httpMetadata?.contentType ?? 'image/webp');
    c.header('Content-Length', String(file.size));
    if (c.req.method === 'HEAD') return c.body(null);

    const stored = await bucket().get(path);
    if (!stored) throw new Error(`The file "${path}" vanished while being served`);
    return c.body(stored.body);
  };
}

/** `If-None-Match` compares weakly (RFC 9110, 13.1.2). */
function isCurrent(asked: string | undefined, etag: string): boolean {
  if (!asked) return false;
  return asked
    .split(',')
    .map((tag) => tag.trim().replace(/^W\//, ''))
    .some((tag) => tag === etag || tag === '*');
}
