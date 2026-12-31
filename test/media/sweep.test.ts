import { env } from 'cloudflare:workers';
import { reset } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
import worker from '../../src/index';
import { sweepLeftovers, type Leftovers } from '../../src/media/sweep';
import { photo, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { valueOf } from '../support/result';

const HOUR = 3_600_000;
const later = (hours: number) => new Date(Date.now() + hours * HOUR);

const put = (...keys: string[]) => Promise.all(keys.map((key) => env.PHOTOS.put(key, 'bytes')));
const files = async () => (await env.PHOTOS.list()).objects.map(({ key }) => key).sort();
const usedKeys = (keys: readonly string[]) => photoRepository(env.DB).usedKeys(keys);
const hasPhotos = () => photoRepository(env.DB).any();
const sweep = (hours: number, overrides: Partial<Leftovers> = {}) =>
  sweepLeftovers({ bucket: env.PHOTOS, usedKeys, hasPhotos, now: later(hours), ...overrides });
const cursor = async () => (await env.PHOTOS.get('sweep/cursor'))?.text() ?? null;
/** The files of this many photos that no series has. */
const abandoned = (count: number) =>
  put(...Array.from({ length: count }, (_, number) => `masters/gone-${number}.jpg`));

afterEach(() => {
  vi.restoreAllMocks();
});

beforeEach(async () => {
  await reset();
  await freshDatabase();
  const id = valueOf(await seriesRepository(env.DB).create(series('Lilac')));
  valueOf(await photoRepository(env.DB).add(id, photo('used')));
});

const USED = ['masters/used.jpg', 'sizes/used/480.webp'];
const LEFT = ['masters/left.jpg', 'sizes/left/480.webp', 'sizes/left/800.webp'];
/** Sizes whose master is gone, as a delete that failed halfway leaves them. */
const ORPHANED = ['sizes/orphan/480.webp'];

describe('the daily sweep', () => {
  beforeEach(() => put(...USED, ...LEFT, ...ORPHANED));

  it('keeps every file for a day', async () => {
    await sweep(23);

    expect(await files()).toEqual([...LEFT, ...ORPHANED, ...USED].sort());
  });

  it('then deletes those that no photo has', async () => {
    await sweep(25);

    expect(await files()).toEqual(USED);
  });

  it('knows the share images, and deletes them with their photo', async () => {
    const used = ['sizes/used/share-fde9fb.jpg', 'sizes/used/share-0-213-3000-1575.jpg'];
    await put(...used, 'sizes/left/share-fde9fb.jpg', 'sizes/left/share-0-213-3000-1575.jpg');

    await sweep(25);

    expect(await files()).toEqual([...USED, ...used].sort());
  });

  it('leaves alone what it does not know', async () => {
    await put('notes/read-me', 'sizes/odd', 'masters/odd.png');

    await sweep(25);

    expect(await files()).toEqual(
      ['masters/odd.png', ...USED, 'notes/read-me', 'sizes/odd'].sort(),
    );
  });

  it('deletes nothing when the database cannot be read', async () => {
    const broken = () => Promise.reject(new Error('D1 is down'));

    await expect(sweep(25, { usedKeys: broken })).rejects.toThrow('D1 is down');
    expect(await files()).toHaveLength(6);
  });

  it('does a bounded amount at a time, and goes on from there the next time', async () => {
    const limits = { pageSize: 2, pages: 1 };
    const asked = vi.fn(usedKeys);

    await sweep(25, { usedKeys: asked, limits });

    // One page of two files, so at most the photos of those two are asked about.
    expect(asked.mock.calls[0]?.[0].length).toBeLessThanOrEqual(2);
    expect((await files()).length).toBeGreaterThanOrEqual(4);

    for (let day = 0; day < 4; day++) await sweep(25, { limits });

    expect((await files()).filter((key) => key !== 'sweep/cursor')).toEqual(USED);
  });

  it('deletes nothing when the database has no photo at all, and says so', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await env.DB.prepare('DELETE FROM photo').run();

    await sweep(25);

    expect(await files()).toHaveLength(6);
    // Those of used, left and orphan: nine tenths of a lost database look like this.
    expect(log).toHaveBeenCalledExactlyOnceWith(
      'The sweep deleted nothing: the database has no photo, yet 3 photos have files',
    );
  });

  it('asks about each photo again just before deleting its files', async () => {
    // `left` joins a series after the page was asked about.
    const joining = async (keys: readonly string[]) => {
      const used = await usedKeys(keys);
      return keys.length === 1 && keys[0] === 'left' ? new Set(['left']) : used;
    };

    await sweep(25, { usedKeys: joining });

    expect(await files()).toEqual([...LEFT, ...USED].sort());
  });

  it('runs from the schedule of the Worker', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: later(25) });

    await worker.scheduled();

    expect(await files()).toEqual(USED);
    vi.useRealTimers();
  });
});

describe('a sweep that would delete the files of many photos', () => {
  beforeEach(() => put(...USED));

  it('deletes up to fifty', async () => {
    await abandoned(50);

    await sweep(25);

    expect(await files()).toEqual(USED);
  });

  it('deletes none above fifty, and says so', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await abandoned(51);

    await sweep(25);

    expect(await files()).toHaveLength(53);
    expect(log).toHaveBeenCalledExactlyOnceWith(
      'The sweep deleted nothing: 51 photos have files that no series has, above the 50 of one run',
    );
  });

  it('counts them over all the pages of a run', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await abandoned(51);

    await sweep(25, { limits: { pageSize: 10, pages: 10 } });

    expect(await files()).toHaveLength(53);
  });
});

describe('where a sweep goes on from', () => {
  const limits = { pageSize: 2, pages: 1 };
  beforeEach(() => put(...USED, ...LEFT));

  it('is after the last file it saw', async () => {
    await env.PHOTOS.put('sweep/cursor', 'sizes/left/480.webp');

    await sweep(25);

    // What lies before is for the next time.
    expect(await files()).toEqual(['masters/left.jpg', 'sizes/left/480.webp', ...USED].sort());
  });

  it('is the start again once it has reached the end', async () => {
    await sweep(25, { limits });
    expect(await cursor()).toBe('masters/used.jpg');

    for (let day = 0; day < 3; day++) await sweep(25, { limits });

    expect(await cursor()).toBeNull();
  });

  it('is saved before anything can stop the run, so that no page stops it for ever', async () => {
    const broken = () => Promise.reject(new Error('Out of time'));

    await expect(sweep(25, { usedKeys: broken, limits })).rejects.toThrow('Out of time');

    expect(await cursor()).toBe('masters/used.jpg');
  });

  it('never starts a listing after more than a key can be', async () => {
    await env.PHOTOS.put('sweep/cursor', 'x'.repeat(1025));
    // As R2 itself would, which the local one does not.
    const strict = {
      get: (key: string) => env.PHOTOS.get(key),
      put: (key: string, value: string) => env.PHOTOS.put(key, value),
      delete: (keys: string | string[]) => env.PHOTOS.delete(keys),
      list: (options: R2ListOptions) => {
        if ((options.startAfter?.length ?? 0) > 1024) throw new Error('A key is too long');
        return env.PHOTOS.list(options);
      },
    } as unknown as R2Bucket;

    await sweep(25, { bucket: strict });

    expect(await files()).toEqual(USED);
  });

  it.each([
    ['beyond every file', 'zzzz'],
    ['longer than any key', 'x'.repeat(5000)],
    ['empty', ''],
  ])('gets over a damaged cursor, %s', async (_damage, saved) => {
    await env.PHOTOS.put('sweep/cursor', saved);

    await sweep(25);
    await sweep(25);

    expect(await files()).toEqual(USED);
    expect(await cursor()).toBeNull();
  });
});
