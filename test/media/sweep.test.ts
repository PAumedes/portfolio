import { env } from 'cloudflare:workers';
import { reset } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
import worker from '../../src/index';
import { sweepLeftovers } from '../../src/media/sweep';
import { photo, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { valueOf } from '../support/result';

const HOUR = 3_600_000;
const later = (hours: number) => new Date(Date.now() + hours * HOUR);

const put = (...keys: string[]) => Promise.all(keys.map((key) => env.PHOTOS.put(key, 'bytes')));
const files = async () => (await env.PHOTOS.list()).objects.map(({ key }) => key).sort();
const usedKeys = (keys: readonly string[]) => photoRepository(env.DB).usedKeys(keys);
const sweep = (hours: number, limits?: { pageSize: number; pages: number }) =>
  sweepLeftovers({ bucket: env.PHOTOS, usedKeys, now: later(hours), ...(limits && { limits }) });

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

  it('leaves alone what it does not know', async () => {
    await put('notes/read-me', 'sizes/odd', 'masters/odd.png');

    await sweep(25);

    expect(await files()).toEqual(
      ['masters/odd.png', ...USED, 'notes/read-me', 'sizes/odd'].sort(),
    );
  });

  it('deletes nothing when the database cannot be read', async () => {
    const broken = () => Promise.reject(new Error('D1 is down'));

    await expect(
      sweepLeftovers({ bucket: env.PHOTOS, usedKeys: broken, now: later(25) }),
    ).rejects.toThrow('D1 is down');
    expect(await files()).toHaveLength(6);
  });

  it('does a bounded amount at a time, and goes on from there the next time', async () => {
    const limits = { pageSize: 2, pages: 1 };
    const asked = vi.fn(usedKeys);

    await sweepLeftovers({ bucket: env.PHOTOS, usedKeys: asked, now: later(25), limits });

    expect(asked).toHaveBeenCalledTimes(1);
    expect((await files()).length).toBeGreaterThanOrEqual(4);

    for (let day = 0; day < 4; day++) await sweep(25, limits);

    expect((await files()).filter((key) => key !== 'sweep/cursor')).toEqual(USED);
  });

  it('runs from the schedule of the Worker', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: later(25) });

    await worker.scheduled();

    expect(await files()).toEqual(USED);
    vi.useRealTimers();
  });
});
