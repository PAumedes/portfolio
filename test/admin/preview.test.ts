import { env, exports } from 'cloudflare:workers';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { peopleRepository } from '../../src/data/people';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
import { attribute, tags, textOf } from '../support/admin-client';
import { certsOf, issuer, type Issuer } from '../support/access';
import { person, photo, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { valueOf } from '../support/result';

/** The whole Worker, as the preview puts the admin, the site and the files together. */
let owner: Issuer;
let token: string;

beforeAll(async () => {
  owner = await issuer();
  token = await owner.token();
});

const add = async (name: string, overrides = {}) => {
  const all = seriesRepository(env.DB);
  const id = valueOf(await all.create(series(name, overrides)));
  const key = name.toLowerCase();
  valueOf(await photoRepository(env.DB).add(id, photo(key)));
  await env.PHOTOS.put(`masters/${key}.jpg`, 'the master');
  await env.PHOTOS.put(`sizes/${key}/480.webp`, `${name} bytes`);
  return id;
};

beforeEach(async () => {
  await freshDatabase();
  vi.spyOn(globalThis, 'fetch').mockImplementation(certsOf(owner));
  await add('Shown', { published: true, homePosition: 0 });
  const id = await add('Secret', { slug: 'secret' });
  const who = valueOf(await peopleRepository(env.DB).create(person('Hidden Invented')));
  valueOf(await seriesRepository(env.DB).setCredits(id, [{ personId: who, role: 'model' }]));
});

afterEach(() => {
  vi.restoreAllMocks();
});

const get = (path: string, signed = false) =>
  exports.default.fetch(`https://example.com${path}`, {
    ...(signed && { headers: { 'Cf-Access-Jwt-Assertion': token } }),
  });
const signed = async (path: string) => (await get(path, true)).text();
const links = (body: string) => tags(body, 'a').map((tag) => attribute(tag, 'href'));

describe('a draft', () => {
  it.each(['/', '/en/', '/work', '/en/work', '/about', '/series/shown'])(
    'is nowhere on %s, not even in the source',
    async (path) => {
      expect(await (await get(path)).text()).not.toMatch(/secret|hidden invented/i);
    },
  );

  it.each([
    '/series/secret',
    '/en/series/secret',
    '/people/hidden-invented',
    '/photos/secret/480.webp',
  ])('has no public %s', async (path) => {
    expect((await get(path)).status).toBe(404);
  });
});

describe('the files of the admin', () => {
  it('include those of a draft, kept by no cache, loading nothing', async () => {
    const response = await get('/admin/files/secret/480.webp', true);

    expect(new TextDecoder().decode(await response.arrayBuffer())).toBe('Secret bytes');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.headers.get('Content-Security-Policy')).toBe("default-src 'none'");
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex');
  });

  it.each(['masters/secret.jpg', 'secret/999.webp', 'nothing/480.webp'])(
    'are sizes of photos alone: not %s',
    async (path) => {
      expect((await get(`/admin/files/${path}`, true)).status).toBe(404);
    },
  );
});

describe('the preview', () => {
  it.each([
    ['', 'es'],
    ['/en', 'en'],
  ])('of the home page%s opens with the draft, on files of the admin', async (prefix, lang) => {
    const body = await signed(`/admin/preview${prefix}/home/secret`);
    const rolls = tags(body, 'a').filter((tag) => tag.includes('data-roll'));

    expect(body).toContain(`<html lang="${lang}"`);
    expect(rolls.map((tag) => attribute(tag, 'data-roll'))).toEqual(['secret', 'shown']);
    expect(body).toContain('/admin/files/secret/480.webp');
    expect(body).not.toContain('"/photos/');
    expect(links(body)).toContain(`/admin/preview${prefix}/series/secret`);
    expect(links(body)).not.toContain(`${prefix}/series/secret`);
  });

  it('of the series page shows the draft, and leads to the next series in the preview', async () => {
    const body = await signed('/admin/preview/series/secret');

    expect(body).toContain('/admin/files/secret/480.webp');
    expect(textOf(body)).toContain('Hidden Invented');
    expect(links(body)).toContain('/admin/preview/series/shown');
    // The other language stays in the preview.
    expect(links(body)).toContain('/admin/preview/en/series/secret');
  });

  it('of the series page does not lead to another draft', async () => {
    await add('Third');

    const body = await signed('/admin/preview/series/secret');

    expect(links(body)).toContain('/admin/preview/series/shown');
    expect(links(body)).not.toContain('/admin/preview/series/third');
  });

  it('says that it is one, with the way back', async () => {
    for (const page of ['home', 'series']) {
      const response = await get(`/admin/preview/${page}/secret`, true);
      const body = await response.text();

      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(textOf(body)).toContain('Preview');
      expect(links(body)).toContain('/admin/series/2');
    }
  });

  it('is of a series that exists', async () => {
    expect((await get('/admin/preview/home/nothing', true)).status).toBe(404);
    expect((await get('/admin/preview/series/nothing', true)).status).toBe(404);
  });

  it('is closed to visitors', async () => {
    expect((await get('/admin/preview/series/secret')).status).toBe(403);
    expect((await get('/admin/files/secret/480.webp')).status).toBe(403);
  });
});
