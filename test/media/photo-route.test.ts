import { env, exports } from 'cloudflare:workers';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
import { photoRoute } from '../../src/media/photo-route';
import { photo, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { valueOf } from '../support/result';

const BYTES = 'invented jpeg bytes';
const JPEG = { httpMetadata: { contentType: 'image/jpeg' } };

const fetchPhoto = (path: string, init?: RequestInit) =>
  exports.default.fetch(`https://example.com/photos/${path}`, init);

beforeEach(async () => {
  const db = await freshDatabase();
  const all = seriesRepository(db);
  const photos = photoRepository(db);
  const shown = valueOf(await all.create(series('Shown', { published: true })));
  const draft = valueOf(await all.create(series('Draft')));
  valueOf(await photos.add(shown, photo('shown/one.jpg')));
  valueOf(await photos.add(shown, photo('missing-file')));
  valueOf(await photos.add(draft, photo('hidden')));
  await env.PHOTOS.put('shown/one.jpg', BYTES, JPEG);
  await env.PHOTOS.put('hidden', BYTES, JPEG);
  await env.PHOTOS.put('orphan', BYTES, JPEG);
});

/** Publishes a photo under `key`, with its file. */
async function publish(key: string, metadata?: R2PutOptions) {
  const [shown] = await seriesRepository(env.DB).listPublished();
  valueOf(await photoRepository(env.DB).add(shown?.id ?? 0, photo(key)));
  await env.PHOTOS.put(key, BYTES, metadata);
}

describe('the keys that are served', () => {
  it.each([
    ['letters, digits, _ and - in folders, with .jpg', 'a_1/b-2/C3.jpg', 200],
    ['200 characters', 'k'.repeat(200), 200],
    ['201 characters', 'k'.repeat(201), 404],
    ['another extension', 'one.png', 404],
    ['a dot inside', 'one.two/three', 404],
    ['a leading dot', '.hidden', 404],
    ['a space', 'one%20two', 404],
  ])('%s: %s', async (_name, path, status) => {
    await publish(decodeURIComponent(path), JPEG);

    const response = await fetchPhoto(path);

    expect(response.status).toBe(status);
    await response.arrayBuffer();
  });

  it('calls a file of no stated type a JPEG', async () => {
    await publish('untyped');

    const response = await fetchPhoto('untyped');

    expect(response.headers.get('content-type')).toBe('image/jpeg');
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
      photoRoute({ bucket: () => bucket, isPublished: () => Promise.resolve(true) }),
    );

    const response = await app.request('/photos/one', { method: 'HEAD' });

    expect(response.status).toBe(200);
    expect(reads).toEqual([]);
  });
});

describe('GET /photos/:key', () => {
  it('streams the file with its type, an ETag and a cache of one day', async () => {
    const response = await fetchPhoto('shown/one.jpg');

    expect(response.status).toBe(200);
    expect(new TextDecoder().decode(await response.arrayBuffer())).toBe(BYTES);
    expect(response.headers.get('content-type')).toBe('image/jpeg');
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
    const tag = (await fetchPhoto('shown/one.jpg')).headers.get('etag') ?? '';

    const response = await fetchPhoto('shown/one.jpg', {
      headers: { 'If-None-Match': ask(tag) },
    });

    expect(response.status).toBe(304);
    expect(await response.text()).toBe('');
    expect(response.headers.get('etag')).toBe(tag);
  });

  it('sends the file again when the tag differs', async () => {
    const response = await fetchPhoto('shown/one.jpg', {
      headers: { 'If-None-Match': '"other"' },
    });

    expect(response.status).toBe(200);
  });

  it('answers HEAD with the headers alone', async () => {
    const response = await fetchPhoto('shown/one.jpg', { method: 'HEAD' });

    expect(response.status).toBe(200);
    expect(response.headers.get('content-length')).toBe(String(BYTES.length));
    expect(await response.text()).toBe('');
  });

  it.each([
    ['a key nobody has', 'nothing'],
    ['a file without a photo', 'orphan'],
    ['a photo without a file', 'missing-file'],
    ['a photo of an unpublished series', 'hidden'],
    ['an encoded traversal', 'shown/%2e%2e%2fhidden'],
    ['an empty segment', 'shown//one.jpg'],
    ['no key', ''],
  ])('answers 404 for %s', async (_name, path) => {
    const response = await fetchPhoto(path);

    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control') ?? '').not.toContain('public');
  });
});
