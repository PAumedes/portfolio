import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { photoRepository } from '../src/data/photos';
import { seriesRepository } from '../src/data/series';
import { photo, series as builtSeries } from './support/builders';
import { freshDatabase } from './support/database';
import { valueOf } from './support/result';

describe('the Worker', () => {
  beforeEach(async () => {
    await freshDatabase();
  });

  it('answers /health from the real database binding', async () => {
    const response = await exports.default.fetch('https://example.com/health');

    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('lets a photo load nothing, and keeps the page policy for pages', async () => {
    const series = valueOf(
      await seriesRepository(env.DB).create(builtSeries('Lilac', { published: true })),
    );
    valueOf(await photoRepository(env.DB).add(series, photo('one')));
    await env.PHOTOS.put('sizes/one/480.webp', 'bytes');
    const at = (path: string, headers?: HeadersInit) =>
      exports.default.fetch(`https://example.com${path}`, { ...(headers && { headers }) });
    const policy = (response: Response) => response.headers.get('Content-Security-Policy');

    const file = await at('/photos/one/480.webp');
    expect(policy(file)).toBe("default-src 'none'");
    const again = await at('/photos/one/480.webp', {
      'If-None-Match': file.headers.get('ETag') ?? '',
    });
    expect(again.status).toBe(304);
    expect(policy(again)).toBe("default-src 'none'");
    expect(policy(await at('/photos/none/480.webp'))).toContain("style-src 'self' 'nonce-");
    expect(policy(await at('/about'))).toContain("style-src 'self' 'nonce-");
    await file.arrayBuffer();
  });
});
