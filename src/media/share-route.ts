import type { Context } from 'hono';
import type { Colour } from '../domain/colour';
import { shareKey } from './keys';
import { serveFile } from './photo-route';
import type { PhotoStore } from './photo-store';

export interface ShareImages {
  readonly bucket: () => R2Bucket;
  readonly store: () => Pick<PhotoStore, 'makeShare'>;
  /** The photo and paper that stand for the series at this address; null unless published. */
  readonly shotOf: (slug: string) => Promise<{ key: string; colour: Colour } | null>;
  /** What the addresses start with, before `<slug>.jpg`. */
  readonly prefix: string;
  readonly cache: string;
}

const ADDRESS = /^([a-z0-9-]{1,200})\.jpg$/;

/**
 * Serves `<prefix><slug>.jpg`, made the first time it is asked for. Only the current photo and
 * colour of a published series can be asked for, whatever the query says, so nobody can run up
 * transformations.
 */
export function shareRoute({ bucket, store, shotOf, prefix, cache }: ShareImages) {
  return async (c: Context): Promise<Response> => {
    const [, slug] = ADDRESS.exec(c.req.path.slice(prefix.length)) ?? [];
    const shot = slug === undefined ? null : await shotOf(slug);
    if (!shot) return c.notFound();

    const made = await store().makeShare(shot.key, shot.colour);
    if (!made.ok) {
      console.warn(`No share image: ${made.error}`);
      return c.notFound();
    }
    return serveFile(c, bucket(), shareKey(shot.key, shot.colour), cache);
  };
}
