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

/**
 * More than this looks like a database that is not the one the files belong to, or a fault, and
 * a photo deleted by mistake is gone for good. Each one is also a query of its own.
 */
const MOST_PHOTOS = 50;

/** The longest a key in R2 can be. */
const LONGEST_KEY = 1024;

export interface Leftovers {
  readonly bucket: R2Bucket;
  /** Those of `keys` that a photo has. It throws when it cannot tell. */
  readonly usedKeys: (keys: readonly string[]) => Promise<ReadonlySet<string>>;
  /** Whether there is any photo at all. It throws when it cannot tell. */
  readonly hasPhotos: () => Promise<boolean>;
  readonly now: Date;
  readonly limits?: { readonly pageSize: number; readonly pages: number };
}

/**
 * Deletes the files older than a day whose photo key no photo has. A size is made after its
 * master, so a master is always as old as its sizes, and sizes whose master is gone go too.
 * Data lost is the worst that could happen: in doubt, nothing is deleted.
 */
export async function sweepLeftovers(leftovers: Leftovers): Promise<void> {
  const { bucket, usedKeys, hasPhotos } = leftovers;
  const old = await oldFiles(leftovers);
  if (old.size === 0) return;
  const used = await usedKeys([...old.keys()]);
  const unused = [...old].filter(([key]) => !used.has(key));
  if (unused.length === 0) return;

  const refuse = (why: string) => {
    console.error(`The sweep deleted nothing: ${why}`);
  };
  if (!(await hasPhotos())) {
    refuse(`the database has no photo, yet ${unused.length} photos have files`);
    return;
  }
  if (unused.length > MOST_PHOTOS) {
    refuse(
      `${unused.length} photos have files that no series has, above the ${MOST_PHOTOS} of one run`,
    );
    return;
  }
  for (const [key, files] of unused) {
    // Asked once more at the last moment, as an upload may just have added it.
    if (!(await usedKeys([key])).has(key)) await bucket.delete(files);
  }
}

/**
 * The files older than a day of the pages of one run, by the photo key they belong to. Where to
 * go on from is saved after each page, so that a run that is cut off does not come back to the
 * same place every day.
 */
async function oldFiles(leftovers: Leftovers): Promise<Map<string, string[]>> {
  const { bucket, now, limits = LIMITS } = leftovers;
  const before = now.getTime() - KEPT_HOURS * 3_600_000;
  const saved = await bucket.get(CURSOR);
  const text = saved ? await saved.text() : '';
  let after = text && text.length <= LONGEST_KEY ? text : undefined;
  const found = new Map<string, string[]>();

  for (let page = 0; page < limits.pages; page++) {
    const { objects, truncated } = await bucket.list({
      limit: limits.pageSize,
      ...(after !== undefined && { startAfter: after }),
    });
    for (const { key: file, uploaded } of objects) {
      const key = keyOfFile(file);
      if (key === null || uploaded.getTime() >= before) continue;
      const files = found.get(key);
      if (files) files.push(file);
      else found.set(key, [file]);
    }
    after = truncated ? objects.at(-1)?.key : undefined;
    if (after === undefined) {
      await bucket.delete(CURSOR);
      break;
    }
    await bucket.put(CURSOR, after);
  }
  return found;
}
