import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { load, openWith } from '../../scripts/sample/load';
import { parseManifest } from '../../scripts/sample/manifest';
import { seriesRepository } from '../../src/data/series';
import { settingsRepository } from '../../src/data/settings';
import { freshDatabase } from '../support/database';
import { valueOf } from '../support/result';
import { exif, join } from '../support/jpeg';
import { picture } from '../support/picture';

const image = () => picture(600, 900);
const bindings = () => ({ bucket: env.PHOTOS, images: env.IMAGES });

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

const fill = (data: object) => load(env.DB, bindings(), valueOf(parseManifest(data)), image);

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
    // A master and the two widths of each of the three photos.
    expect(stored.objects).toHaveLength(9);
  });

  it('empties a bucket that lists its files a few at a time', async () => {
    await Promise.all(['a', 'b', 'c', 'd', 'e'].map((key) => env.PHOTOS.put(`old/${key}`, 'x')));
    const paged = {
      list: () => env.PHOTOS.list({ limit: 2 }),
      delete: (keys: string[]) => env.PHOTOS.delete(keys),
      put: (...args: Parameters<R2Bucket['put']>) => env.PHOTOS.put(...args),
      get: (key: string) => env.PHOTOS.get(key),
      head: (key: string) => env.PHOTOS.head(key),
    } as unknown as R2Bucket;

    const data = valueOf(parseManifest({ series: [sample('One')] }));
    await load(env.DB, { ...bindings(), bucket: paged }, data, image);

    const { objects } = await env.PHOTOS.list();
    expect(objects.map(({ key }) => key.split('/')[0])).toEqual(['masters', 'sizes', 'sizes']);
  });

  it('takes each photo through the store, which makes every width of it', async () => {
    await fill({ series: [sample('One')] });

    const [series] = await seriesRepository(env.DB).listPublished();
    const photo = series?.photos[0];
    const { objects } = await env.PHOTOS.list();

    expect(photo).toMatchObject({ width: 600, height: 900 });
    expect(objects.map(({ key }) => key)).toEqual([
      `masters/${photo?.storageKey}.jpg`,
      `sizes/${photo?.storageKey}/480.webp`,
      `sizes/${photo?.storageKey}/600.webp`,
    ]);
  });

  it('gives back what the store warns about, by file', async () => {
    const adobe = async () => {
      const file = await picture(20, 30);
      return join(file.subarray(0, 2), exif({ colourSpace: 2 }), file.subarray(2));
    };
    const data = valueOf(parseManifest({ series: [sample('One')] }));

    const warnings = await load(env.DB, bindings(), data, adobe);

    expect(warnings).toEqual([expect.stringMatching(/^a\.jpg: .*Adobe RGB/)]);
  });
});

describe('openWith', () => {
  const rack = async () => (await seriesRepository(env.DB).listRack()).map(({ slug }) => slug);
  const series = [sample('One'), sample('Two'), sample('Off', { rack: false }), sample('Three')];

  it('puts a series first in a loaded rack, and leaves the rest as they were', async () => {
    await fill({ series });

    await openWith(env.DB, 'three');

    expect(await rack()).toEqual(['three', 'one', 'two']);
  });

  it.each(['off', 'none'])('refuses "%s", which is not in the rack', async (slug) => {
    await fill({ series });

    await expect(openWith(env.DB, slug)).rejects.toThrow(slug);
    expect(await rack()).toEqual(['one', 'two', 'three']);
  });
});
