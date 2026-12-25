import type { Context } from 'hono';

export interface PhotoFiles {
  readonly bucket: () => R2Bucket;
  /** Whether the public may see the file under this key. */
  readonly isPublished: (key: string) => Promise<boolean>;
}

/** Words of letters, digits, `_` and `-`, joined by single slashes, with an optional `.jpg`. */
const STORAGE_KEY = /^[\w-]+(?:\/[\w-]+)*(?:\.jpg)?$/;
const MAXIMUM_KEY_LENGTH = 200;

/**
 * A day, then checked again by ETag: a photo that is unpublished or deleted, as a model may
 * ask, is gone from every cache within that.
 */
const CACHE = 'public, max-age=86400';

/** Serves `/photos/<storage key>` from the bucket. */
export function photoRoute({ bucket, isPublished }: PhotoFiles) {
  return async (c: Context): Promise<Response> => {
    const key = c.req.path.slice('/photos/'.length);
    if (key.length > MAXIMUM_KEY_LENGTH || !STORAGE_KEY.test(key)) return c.notFound();
    if (!(await isPublished(key))) return c.notFound();

    const file = await bucket().head(key);
    if (!file) return c.notFound();

    c.header('ETag', file.httpEtag);
    c.header('Cache-Control', CACHE);
    if (isCurrent(c.req.header('If-None-Match'), file.httpEtag)) return c.body(null, 304);

    c.header('Content-Type', file.httpMetadata?.contentType ?? 'image/jpeg');
    c.header('Content-Length', String(file.size));
    if (c.req.method === 'HEAD') return c.body(null);

    const stored = await bucket().get(key);
    if (!stored) throw new Error(`The file "${key}" vanished while being served`);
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
