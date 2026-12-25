/**
 * Uploads that were given up, and files that a delete could not remove, would stay in the bucket
 * for ever. Once a day they are looked for, a bounded number of files at a time.
 */
import { keyOfFile } from './keys';

/** Long enough that no upload is still under way. */
const KEPT_HOURS = 24;

/** Five thousand files a run, with three requests for each page of them. */
const LIMITS = { pageSize: 500, pages: 10 };

/** Where a run that did not reach the end left off. */
const CURSOR = 'sweep/cursor';

export interface Leftovers {
  readonly bucket: R2Bucket;
  /** Those of `keys` that a photo has. It throws when it cannot tell. */
  readonly usedKeys: (keys: readonly string[]) => Promise<ReadonlySet<string>>;
  readonly now: Date;
  readonly limits?: { readonly pageSize: number; readonly pages: number };
}

/**
 * Deletes the files older than a day whose photo key no photo has. A size is made after its
 * master, so a master is always as old as its sizes, and sizes whose master is gone go too.
 */
export async function sweepLeftovers(leftovers: Leftovers): Promise<void> {
  const { bucket, usedKeys, now, limits = LIMITS } = leftovers;
  const before = now.getTime() - KEPT_HOURS * 3_600_000;
  const saved = await bucket.get(CURSOR);
  let after = saved ? await saved.text() : undefined;

  for (let page = 0; page < limits.pages; page++) {
    const { objects, truncated } = await bucket.list({
      limit: limits.pageSize,
      ...(after !== undefined && { startAfter: after }),
    });
    const old = objects.flatMap(({ key: file, uploaded }) => {
      const key = keyOfFile(file);
      return key !== null && uploaded.getTime() < before ? [{ file, key }] : [];
    });
    if (old.length > 0) {
      // Asked before anything of the page is deleted.
      const used = await usedKeys([...new Set(old.map(({ key }) => key))]);
      const unused = old.filter(({ key }) => !used.has(key)).map(({ file }) => file);
      if (unused.length > 0) await bucket.delete(unused);
    }
    if (!truncated) {
      if (saved) await bucket.delete(CURSOR);
      return;
    }
    after = objects.at(-1)?.key;
  }
  if (after !== undefined) await bucket.put(CURSOR, after);
}
