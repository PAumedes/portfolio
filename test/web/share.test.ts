import { changeSeries } from '../support/change-series';
import { env, exports } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { peopleRepository } from '../../src/data/people';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
import { flatPaper } from '../../src/domain/paper';
import type { SeriesInput } from '../../src/domain/series';
import { photoStore } from '../../src/media/photo-store';
import { shareRoute } from '../../src/media/share-route';
import { Hono } from 'hono';
import { colour, person, photo, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { picture } from '../support/picture';
import { valueOf } from '../support/result';

const ORIGIN = 'https://patricioaumedes.ar';

const get = (path: string, init?: RequestInit) =>
  exports.default.fetch(`https://example.com${path}`, init);
const files = async () => (await env.PHOTOS.list()).objects.map(({ key }) => key).sort();

/** A published series with one real photo in the bucket. */
async function addSeries(
  name: string,
  input: Partial<SeriesInput> = {},
  { width, height } = { width: 600, height: 900 },
) {
  const store = photoStore({ bucket: env.PHOTOS, images: env.IMAGES });
  const { key } = valueOf(await store.receive(await picture(width, height)));
  const all = seriesRepository(env.DB);
  const id = valueOf(await all.create(series(name, { published: true, ...input })));
  const photoId = valueOf(await photoRepository(env.DB).add(id, photo(key, { width, height })));
  return { id, key, photoId, store };
}

beforeEach(async () => {
  await freshDatabase();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /share/<series>.jpg', () => {
  it('makes a JPEG of 1200 by 630 once, keeps it beside the sizes, and serves it', async () => {
    const { key } = await addSeries('Lilac');

    const first = await get('/share/lilac.jpg?v=anything');
    const bytes = await first.arrayBuffer();

    expect(first.status).toBe(200);
    expect(first.headers.get('Content-Type')).toBe('image/jpeg');
    expect(first.headers.get('Cache-Control')).toBe('public, max-age=86400');
    expect(first.headers.get('Content-Security-Policy')).toBe("default-src 'none'");
    // Read by other sites, which is what it is for.
    expect(first.headers.get('Cross-Origin-Resource-Policy')).toBe('cross-origin');
    const info = await env.IMAGES.info(new Response(bytes).body as ReadableStream<Uint8Array>);
    expect(info).toMatchObject({ format: 'image/jpeg', width: 1200, height: 630 });
    expect(await files()).toEqual([`masters/${key}.jpg`, `sizes/${key}/share-fde9fb.jpg`]);

    const again = await get('/share/lilac.jpg', {
      headers: { 'If-None-Match': first.headers.get('ETag') ?? '' },
    });
    expect(again.status).toBe(304);
  });

  it('makes another for a new colour, whatever the address asks', async () => {
    const { id, key } = await addSeries('Lilac');
    await (await get('/share/lilac.jpg')).arrayBuffer();
    await changeSeries(
      id,
      series('Lilac', { published: true, paper: flatPaper(colour('#000000')) }),
    );

    await (await get('/share/lilac.jpg?v=old')).arrayBuffer();

    expect(await files()).toContain(`sizes/${key}/share-000000.jpg`);
  });

  it('makes another for a horizontal photo when its focus point moves', async () => {
    const size = { width: 900, height: 600 };
    const { key, photoId } = await addSeries('Lilac', {}, size);
    await (await get('/share/lilac.jpg')).arrayBuffer();
    valueOf(
      await photoRepository(env.DB).update(
        photoId,
        photo(key, { ...size, focus: { x: 50, y: 0 } }),
      ),
    );

    const moved = await get('/share/lilac.jpg?v=old');

    expect(moved.status).toBe(200);
    await moved.arrayBuffer();
    expect(await files()).toEqual([
      `masters/${key}.jpg`,
      `sizes/${key}/share-0-0-900-473.jpg`,
      `sizes/${key}/share-0-64-900-473.jpg`,
    ]);
  });

  it.each(['/share/draft.jpg', '/share/none.jpg', '/share/lilac.png', '/share/lilac', '/share/'])(
    'is not there at %s',
    async (path) => {
      await addSeries('Lilac');
      await addSeries('Draft', { published: false });

      expect((await get(path)).status).toBe(404);
      expect((await files()).filter((file) => file.includes('share'))).toEqual([]);
    },
  );

  it('is not there, and breaks nothing, when it cannot be made', async () => {
    const site = new Hono().get(
      '/share/*',
      shareRoute({
        bucket: () => env.PHOTOS,
        store: () => ({ makeShare: () => Promise.resolve({ ok: false, error: 'No more' }) }),
        shotOf: () => Promise.resolve({ key: 'one', frame: { colour: colour('#000000') } }),
        prefix: '/share/',
        cache: 'public',
      }),
    );
    const log = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect((await site.request('/share/lilac.jpg')).status).toBe(404);
    expect(log).toHaveBeenCalledWith('No share image: No more');
  });
});

/** The content of each meta tag of the head, by its name or property. */
async function metaOf(path: string) {
  const body = await (await get(path)).text();
  return Object.fromEntries(
    [...body.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]*)"\/>/g)].map(
      ([, name = '', content = '']) => [name, content],
    ),
  );
}

describe('a link to a page', () => {
  it.each([
    ['/', 'first'],
    ['/en/work', 'first'],
    ['/about', 'first'],
    ['/series/second', 'second'],
    ['/people/ada', 'second'],
  ])('to %s shows the series %s', async (path, shown) => {
    const first = await addSeries('First', { homePosition: 0 });
    const second = await addSeries('Second', { homePosition: 1 });
    const ada = valueOf(await peopleRepository(env.DB).create(person('Ada')));
    valueOf(
      await seriesRepository(env.DB).setCredits(second.id, [{ personId: ada, role: 'model' }]),
    );
    const keys = { first: first.key, second: second.key };

    const meta = await metaOf(path);

    const alt = path.startsWith('/en/') ? 'Invented portrait' : 'Retrato inventado';
    const address = `${ORIGIN}/share/${shown}.jpg?v=${keys[shown as 'first' | 'second']}-fde9fb`;
    expect(meta).toMatchObject({
      'og:image': address,
      'og:image:type': 'image/jpeg',
      'og:image:width': '1200',
      'og:image:height': '630',
      'og:image:alt': alt,
      'twitter:card': 'summary_large_image',
      'twitter:image': address,
      'twitter:image:alt': alt,
      'twitter:title': meta['og:title'],
      'twitter:description': meta['og:description'],
    });
  });

  it.each(['/', '/en/work', '/about', '/series/wide', '/people/ada'])(
    'to %s names the crop of a horizontal photo, which moves with its focus point',
    async (path) => {
      const size = { width: 900, height: 600 };
      const wide = await addSeries('Wide', { homePosition: 0 }, size);
      const ada = valueOf(await peopleRepository(env.DB).create(person('Ada')));
      valueOf(
        await seriesRepository(env.DB).setCredits(wide.id, [{ personId: ada, role: 'model' }]),
      );
      const address = (crop: string) => `${ORIGIN}/share/wide.jpg?v=${wide.key}-${crop}`;
      expect((await metaOf(path))['og:image']).toBe(address('0-64-900-473'));

      valueOf(
        await photoRepository(env.DB).update(
          wide.photoId,
          photo(wide.key, { ...size, homePosition: null, focus: { x: 50, y: 100 } }),
        ),
      );

      expect((await metaOf(path))['og:image']).toBe(address('0-127-900-473'));
    },
  );

  it('says a little without a picture when the rack is empty', async () => {
    const meta = await metaOf('/about');

    expect(meta['twitter:card']).toBe('summary');
    expect(meta['og:image']).toBeUndefined();
  });
});
