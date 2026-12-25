import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { load } from '../../scripts/sample/load';
import { parseManifest } from '../../scripts/sample/manifest';
import { seriesRepository } from '../../src/data/series';
import { settingsRepository } from '../../src/data/settings';
import { freshDatabase } from '../support/database';
import { valueOf } from '../support/result';

const image = () =>
  Promise.resolve({ bytes: new TextEncoder().encode('invented'), width: 20, height: 30 });

const sample = (title: string, changes: object = {}) => ({
  title: { es: title, en: title },
  category: 'beauty',
  paper: '#fde9fb',
  ink: '#a3125f',
  layout: 'single',
  credits: [{ person: 'Ada Invented', role: 'model' }],
  photos: [{ file: 'a.jpg', alt: { es: 'a', en: 'a' } }],
  ...changes,
});

const fill = (data: object) => load(env.DB, env.PHOTOS, valueOf(parseManifest(data)), image);

beforeEach(async () => {
  await freshDatabase();
});

describe('load', () => {
  it('replaces whatever was there, files included', async () => {
    await fill({ series: [sample('Old')], settings: { email: 'old@example.com' } });
    await fill({ series: [sample('One'), sample('Two'), sample('Draft', { published: false })] });

    const rack = await seriesRepository(env.DB).listRack();
    expect(rack.map(({ slug }) => slug)).toEqual(['one', 'two']);
    expect(rack[0]?.credits.map(({ person }) => person.name)).toEqual(['Ada Invented']);
    expect((await settingsRepository(env.DB).read()).email).toBe('');
    const stored = await env.PHOTOS.list();
    expect(stored.objects).toHaveLength(3);
  });

  it('empties a bucket that lists its files a few at a time', async () => {
    await Promise.all(['a', 'b', 'c', 'd', 'e'].map((key) => env.PHOTOS.put(`old/${key}`, 'x')));
    const paged = {
      list: () => env.PHOTOS.list({ limit: 2 }),
      delete: (keys: string[]) => env.PHOTOS.delete(keys),
      put: (...args: Parameters<R2Bucket['put']>) => env.PHOTOS.put(...args),
    } as unknown as R2Bucket;

    await load(env.DB, paged, valueOf(parseManifest({ series: [sample('One')] })), image);

    const { objects } = await env.PHOTOS.list();
    expect(objects.map(({ key }) => key)).toEqual([expect.stringMatching(/^sample\//)]);
  });

  it('stores each photo under its key with its type', async () => {
    await fill({ series: [sample('One')] });

    const [series] = await seriesRepository(env.DB).listPublished();
    const photo = series?.photos[0];
    const file = await env.PHOTOS.head(photo?.storageKey ?? '');

    expect(photo).toMatchObject({ width: 20, height: 30 });
    expect(file?.httpMetadata?.contentType).toBe('image/jpeg');
  });
});
