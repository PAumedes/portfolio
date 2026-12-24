import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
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

describe('GET /photos/:key', () => {
  it('streams the file with its type, an ETag and a cache that never expires', async () => {
    const response = await fetchPhoto('shown/one.jpg');

    expect(response.status).toBe(200);
    expect(new TextDecoder().decode(await response.arrayBuffer())).toBe(BYTES);
    expect(response.headers.get('content-type')).toBe('image/jpeg');
    expect(response.headers.get('content-length')).toBe(String(BYTES.length));
    expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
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
    expect(response.headers.get('cache-control') ?? '').not.toContain('immutable');
  });
});
