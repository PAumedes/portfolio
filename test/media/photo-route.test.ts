import { env, exports } from 'cloudflare:workers';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
import { photoRoute, PUBLIC_CACHE } from '../../src/media/photo-route';
import { photo, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { valueOf } from '../support/result';

const BYTES = 'invented webp bytes';
const WEBP = { httpMetadata: { contentType: 'image/webp' } };

const fetchPhoto = (path: string, init?: RequestInit) =>
  exports.default.fetch(`https://example.com/photos/${path}`, init);

beforeEach(async () => {
  const db = await freshDatabase();
  const all = seriesRepository(db);
  const photos = photoRepository(db);
  const shown = valueOf(await all.create(series('Shown', { published: true })));
  const draft = valueOf(await all.create(series('Draft')));
  // 2000 px wide, so its widths are 480, 800, 1200, 1800 and 2000.
  valueOf(await photos.add(shown, photo('shown-one')));
  valueOf(await photos.add(shown, photo('missing-file')));
  valueOf(await photos.add(draft, photo('hidden')));
  for (const key of ['shown-one', 'hidden', 'orphan']) {
    await env.PHOTOS.put(`masters/${key}.jpg`, 'the master');
    await env.PHOTOS.put(`sizes/${key}/480.webp`, BYTES, WEBP);
  }
  // A file of a width the photo does not have, as an earlier list of widths could leave.
  await env.PHOTOS.put('sizes/shown-one/999.webp', BYTES, WEBP);
  await env.PHOTOS.put('sizes/shown-one/2000.webp', BYTES, WEBP);
});

describe('what is served', () => {
  it.each([
    ['a fixed width', 'shown-one/480.webp', 200],
    ['the own width of the photo', 'shown-one/2000.webp', 200],
    ['a width it does not have, though a file is there', 'shown-one/999.webp', 404],
    ['a width it has, with no file yet', 'shown-one/800.webp', 404],
    ['a width written another way', 'shown-one/0480.webp', 404],
    ['another extension', 'shown-one/480.jpg', 404],
    ['no width', 'shown-one', 404],
    ['the address of before', 'shown-one.jpg', 404],
    ['a key nobody has', 'nothing/480.webp', 404],
    ['a file without a photo', 'orphan/480.webp', 404],
    ['a photo without a file', 'missing-file/480.webp', 404],
    ['a photo of an unpublished series', 'hidden/480.webp', 404],
    ['the master', 'masters/shown-one.jpg', 404],
    ['the master as a size', 'masters/shown-one/480.webp', 404],
    ['the master by traversal', 'shown-one/%2e%2e%2f%2e%2e%2fmasters%2fshown-one.jpg', 404],
    ['an encoded traversal', 'shown-one/%2e%2e%2fhidden/480.webp', 404],
    ['an empty segment', 'shown-one//480.webp', 404],
    ['nothing at all', '', 404],
  ])('%s: %s', async (_name, path, status) => {
    const response = await fetchPhoto(path);

    expect(response.status).toBe(status);
    if (status === 404) {
      expect(response.headers.get('cache-control') ?? '').not.toContain('public');
      expect(await response.text()).not.toContain('the master');
    } else await response.arrayBuffer();
  });

  it('calls a file of no stated type a WebP', async () => {
    await env.PHOTOS.put('sizes/shown-one/800.webp', BYTES);

    const response = await fetchPhoto('shown-one/800.webp');

    expect(response.headers.get('content-type')).toBe('image/webp');
    await response.arrayBuffer();
  });
});

describe('HEAD', () => {
  it('reads no file from the bucket', async () => {
    const reads: string[] = [];
    const bucket = {
      head: () => Promise.resolve({ httpEtag: '"one"', size: 3 }),
      get: (key: string) => {
        reads.push(key);
        return Promise.resolve(null);
      },
    } as unknown as R2Bucket;
    const app = new Hono().get(
      '/photos/*',
      photoRoute({
        bucket: () => bucket,
        widthOf: () => Promise.resolve(2000),
        prefix: '/photos/',
        cache: PUBLIC_CACHE,
      }),
    );

    const response = await app.request('/photos/one/480.webp', { method: 'HEAD' });

    expect(response.status).toBe(200);
    expect(reads).toEqual([]);
  });
});

describe('a file deleted while it is being served', () => {
  it('is answered with 404, and nothing that lets it be kept', async () => {
    const bucket = {
      head: () => Promise.resolve({ httpEtag: '"one"', size: 3 }),
      get: () => Promise.resolve(null),
    } as unknown as R2Bucket;
    const app = new Hono().get(
      '/photos/*',
      photoRoute({
        bucket: () => bucket,
        widthOf: () => Promise.resolve(2000),
        prefix: '/photos/',
        cache: PUBLIC_CACHE,
      }),
    );

    const response = await app.request('/photos/one/480.webp');

    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBeNull();
    expect(response.headers.get('etag')).toBeNull();
  });
});

describe('GET /photos/:key/:width.webp', () => {
  it('streams the file with its type, an ETag and a cache of one day', async () => {
    const response = await fetchPhoto('shown-one/480.webp');

    expect(response.status).toBe(200);
    expect(new TextDecoder().decode(await response.arrayBuffer())).toBe(BYTES);
    expect(response.headers.get('content-type')).toBe('image/webp');
    expect(response.headers.get('content-length')).toBe(String(BYTES.length));
    expect(response.headers.get('cache-control')).toBe('public, max-age=86400');
    expect(response.headers.get('etag')).toMatch(/^"[0-9a-f]+"$/);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it.each([
    ['the same tag', (tag: string) => tag],
    ['a weak form of it', (tag: string) => `W/${tag}`],
    ['a list holding it', (tag: string) => `"other", ${tag}`],
    ['any tag', () => '*'],
  ])('answers 304 without a body to %s', async (_name, ask) => {
    const tag = (await fetchPhoto('shown-one/480.webp')).headers.get('etag') ?? '';

    const response = await fetchPhoto('shown-one/480.webp', {
      headers: { 'If-None-Match': ask(tag) },
    });

    expect(response.status).toBe(304);
    expect(await response.text()).toBe('');
    expect(response.headers.get('etag')).toBe(tag);
  });

  it('sends the file again when the tag differs', async () => {
    const response = await fetchPhoto('shown-one/480.webp', {
      headers: { 'If-None-Match': '"other"' },
    });

    expect(response.status).toBe(200);
  });

  it('answers HEAD with the headers alone', async () => {
    const response = await fetchPhoto('shown-one/480.webp', { method: 'HEAD' });

    expect(response.status).toBe(200);
    expect(response.headers.get('content-length')).toBe(String(BYTES.length));
    expect(await response.text()).toBe('');
  });
});

describe('the length of a key', () => {
  it.each([
    [200, 200],
    [201, 404],
  ])('of %i characters is answered with %i', async (length, status) => {
    const key = 'k'.repeat(length);
    const [shown] = await seriesRepository(env.DB).listPublished();
    valueOf(await photoRepository(env.DB).add(shown?.id ?? 0, photo(key)));
    await env.PHOTOS.put(`sizes/${key}/480.webp`, BYTES, WEBP);

    const response = await fetchPhoto(`${key}/480.webp`);

    expect(response.status).toBe(status);
    await response.arrayBuffer();
  });
});
