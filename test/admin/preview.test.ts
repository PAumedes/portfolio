import { env, exports } from 'cloudflare:workers';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { peopleRepository } from '../../src/data/people';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
import { attribute, tags, textOf } from '../support/admin-client';
import { certsOf, issuer, type Issuer } from '../support/access';
import { person, photo, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { everything } from '../support/dump';
import { fieldsOfEditor, typedInto } from '../support/editor-form';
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
  const id = await add('Secret', { slug: 'secret', homePosition: 1 });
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
  ])('of the home page%s is open on the draft, put last', async (prefix, lang) => {
    const body = await signed(`/admin/preview${prefix}/home/secret`);
    const rolls = tags(body, 'a').filter((tag) => tag.includes('data-roll'));
    const current = tags(body, 'section').filter((tag) => /class="[^"]* current /.test(tag));

    expect(body).toContain(`<html lang="${lang}"`);
    expect(rolls.map((tag) => attribute(tag, 'data-roll'))).toEqual(['shown', 'secret']);
    expect(rolls.map((tag) => attribute(tag, 'aria-current'))).toEqual([undefined, 'true']);
    expect(current.map((tag) => attribute(tag, 'data-scene'))).toEqual(['secret']);
    expect(current[0]).not.toContain('inert');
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

  it('of the home page leaves off a published series that was left off', async () => {
    await add('Off', { published: true });

    const body = await signed('/admin/preview/home/off');
    const rolls = tags(body, 'a').filter((tag) => tag.includes('data-roll'));

    expect(rolls.map((tag) => attribute(tag, 'data-roll'))).toEqual(['shown']);
    expect(textOf(body)).toContain('Not on the home page');
  });

  it('of the home page leaves off a draft without a place, and says so', async () => {
    await add('Unplaced');

    const body = await signed('/admin/preview/home/unplaced');
    const rolls = tags(body, 'a').filter((tag) => tag.includes('data-roll'));

    expect(rolls.map((tag) => attribute(tag, 'data-roll'))).toEqual(['shown']);
    expect(textOf(body)).toContain('Not on the home page');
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

describe('the home page inside the editor', () => {
  const frames = async (path: string) => tags(await signed(path), 'iframe');

  it('is the real preview, with a title, fetched when near and out of the way', async () => {
    const [frame = '', ...others] = await frames('/admin/series/2');

    expect(others).toEqual([]);
    expect(attribute(frame, 'src')).toBe('/admin/preview/home/secret?framed');
    expect(attribute(frame, 'title')).toBe('The home page, open on Secret');
    expect(attribute(frame, 'loading')).toBe('lazy');
    expect(attribute(frame, 'tabindex')).toBe('-1');
  });

  const line = async (id: number) => {
    const body = await signed(`/admin/series/${id}`);
    const start = body.indexOf('<p class="place"');
    return textOf(body.slice(start, body.indexOf('</p>', start))).trim();
  };
  const ORDER = 'Change the order';

  it('says where among the papers the series will be, and leads to their order', async () => {
    expect(await line(2)).toBe(`Last of 2 papers; the home page opens with Shown. ${ORDER}`);
    const body = await signed('/admin/series/2');
    expect(links(body)).toContain('/admin/home');

    valueOf(await seriesRepository(env.DB).setRack([2, 1]));
    expect(await line(2)).toBe(`First of 2 papers; the home page opens with Secret. ${ORDER}`);

    await add('Third', { published: true });
    valueOf(await seriesRepository(env.DB).setRack([1, 2, 3]));
    expect(await line(2)).toBe(`Paper 2 of 3; the home page opens with Shown. ${ORDER}`);

    valueOf(await seriesRepository(env.DB).setRack([2]));
    expect(await line(2)).toBe(`The only paper on the home page. ${ORDER}`);
  });

  it('says that a published series left off is not there', async () => {
    const id = await add('Off', { published: true });

    expect(await line(id)).toBe(
      `Not among the papers of the home page, which opens with Shown. ${ORDER}`,
    );

    valueOf(await seriesRepository(env.DB).setRack([]));
    expect(await line(id)).toBe(`The home page has no papers. ${ORDER}`);
  });

  it('is not there for a series with no photo to show', async () => {
    valueOf(await seriesRepository(env.DB).create(series('Empty')));

    expect(await frames('/admin/series/3')).toEqual([]);
  });

  it('has no bar of its own there', async () => {
    const body = await signed('/admin/preview/home/secret?framed');

    expect(body).not.toContain('preview-bar');
    expect(body).not.toContain('previewing');
    expect(body).toContain('/admin/files/secret/480.webp');
  });

  it('is a picture there: nothing of it can be pressed, focused or read out', async () => {
    const [framed = ''] = tags(await signed('/admin/preview/home/secret?framed'), 'body');
    const [opened = ''] = tags(await signed('/admin/preview/home/secret'), 'body');

    expect(framed).toContain(' inert');
    expect(opened).not.toContain(' inert');
  });
});

describe('the preview of what the editor holds', () => {
  const draw = async (path: string, typed: Record<string, string | string[]> = {}) => {
    const form = fieldsOfEditor(await signed('/admin/series/2'));
    return post(path, typedInto(form, typed).toString());
  };
  const post = (path: string, body: string, headers: Record<string, string> = {}) =>
    exports.default.fetch(`https://example.com${path}`, {
      method: 'POST',
      headers: {
        'Cf-Access-Jwt-Assertion': token,
        Origin: 'https://example.com',
        'Content-Type': 'application/x-www-form-urlencoded',
        ...headers,
      },
      body,
    });

  it.each([
    ['/admin/preview/draft/2/home', 'es'],
    ['/admin/preview/draft/2/series', 'es'],
    ['/admin/preview/en/draft/2/home', 'en'],
    ['/admin/preview/en/draft/2/series', 'en'],
  ])('is drawn at %s from what was typed, as a picture, and saved nowhere', async (path, lang) => {
    const before = await everything();

    const response = await draw(path, {
      title_es: 'Sin guardar',
      own_en: '0',
      ink: '#123456',
      row: ['0'],
      name: ['Nobody Invented'],
      'roles-0': ['hair'],
    });
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'self'");
    expect(response.headers.get('X-Frame-Options')).toBe('SAMEORIGIN');
    expect(body).toContain(`<html lang="${lang}"`);
    expect(textOf(body)).toContain('Sin guardar');
    expect(body).toContain('#123456');
    expect(tags(body, 'body')[0]).toContain(' inert');
    expect(body).not.toContain('preview-bar');
    expect(await everything()).toEqual(before);
  });

  it('keeps what is stored where the form cannot be read', async () => {
    const response = await draw('/admin/preview/draft/2/series', {
      title_es: '',
      layout: 'mosaic',
      colour0: 'red',
      category: 'other',
      slug: 'Not an address',
      name: ['???'],
      row: ['0'],
    });

    expect(response.status).toBe(200);
    expect(textOf(await response.text())).toContain('Secret');
  });

  it('is drawn from a form with nothing in it', async () => {
    const before = await everything();

    expect((await post('/admin/preview/draft/2/home', '')).status).toBe(200);
    expect(await everything()).toEqual(before);
  });

  it('is of a series that exists, for someone signed in, from a page of this site', async () => {
    expect((await post('/admin/preview/draft/9/home', '')).status).toBe(404);
    expect(
      (await post('/admin/preview/draft/2/home', '', { Origin: 'https://elsewhere.example' }))
        .status,
    ).toBe(403);
    expect(
      (await post('/admin/preview/draft/2/home', '', { 'Cf-Access-Jwt-Assertion': 'no' })).status,
    ).toBe(403);
  });
});

describe('what may be framed', () => {
  const headers = async (path: string, isSigned = true) => {
    const response = await get(path, isSigned);
    return {
      status: response.status,
      policy: response.headers.get('Content-Security-Policy') ?? '',
      options: response.headers.get('X-Frame-Options'),
    };
  };

  it.each([
    '/admin/preview/home/secret',
    '/admin/preview/home/secret?framed',
    '/admin/preview/en/home/secret',
    '/admin/preview/series/secret',
  ])('is %s, by pages of this same origin alone', async (path) => {
    const { policy, options } = await headers(path);

    expect(policy).toContain("frame-ancestors 'self'");
    expect(policy).not.toContain('frame-src');
    expect(options).toBe('SAMEORIGIN');
  });

  it.each([
    ['/', false],
    ['/work', false],
    ['/admin', true],
    ['/admin/home', true],
    ['/admin/series/2', true],
    ['/admin/photos/2', true],
    ['/admin/preview/home/nothing', true],
    ['/admin/preview/home/secret', false],
    ['/admin/files/secret/480.webp', true],
  ])('is not %s', async (path, isSigned) => {
    const { policy, options } = await headers(path, isSigned);

    expect(policy).not.toContain("frame-ancestors 'self'");
    expect(options).toBe('DENY');
  });

  it.each([
    '/',
    '/admin',
    '/admin/home',
    '/admin/series/new',
    '/admin/photos/2',
    '/admin/preview/home/secret',
  ])('%s frames nothing', async (path) => {
    expect((await headers(path)).policy).not.toContain('frame-src');
  });

  it('is framed by the editor, also when it refuses a form', async () => {
    expect((await headers('/admin/series/2')).policy).toContain("frame-src 'self'");

    const refused = await exports.default.fetch('https://example.com/admin/series/2', {
      method: 'POST',
      headers: {
        'Cf-Access-Jwt-Assertion': token,
        Origin: 'https://example.com',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'title_es=',
    });

    expect(refused.status).toBe(422);
    expect(refused.headers.get('Content-Security-Policy')).toContain("frame-src 'self'");
  });
});
