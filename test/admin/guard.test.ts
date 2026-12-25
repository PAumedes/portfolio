import { beforeEach, describe, expect, it } from 'vitest';
import { accessVerifier } from '../../src/admin/access';
import { createAdmin } from '../../src/admin/app';
import { adminServices, OPEN, ORIGIN, routesOf, SIGNED } from '../support/admin';
import { AUDIENCE, certsOf, issuer, TEAM } from '../support/access';
import { freshDatabase } from '../support/database';

const admin = createAdmin(adminServices());

/** Every route there is, and a few there are not, so that a new route cannot be forgotten. */
const ADDRESSES = [
  ...routesOf(admin),
  { method: 'GET', path: '/admin' },
  { method: 'GET', path: '/admin/nothing' },
  { method: 'PUT', path: '/admin' },
  { method: 'DELETE', path: '/admin/series/1' },
  { method: 'OPTIONS', path: '/admin' },
  { method: 'HEAD', path: '/admin' },
];

const ask = (app: typeof admin, method: string, path: string, headers: Record<string, string>) =>
  app.request(`${ORIGIN}${path}`, { method, headers });

it('guards with middleware alone, so every other entry of the router is a route', () => {
  const middleware = admin.routes.filter(({ method }) => method === 'ALL');

  expect(middleware.map(({ path }) => path)).toEqual(middleware.map(() => '/*'));
  expect(middleware.length).toBeGreaterThan(0);
});

describe('every address of the admin', () => {
  it('is closed to every kind of bad token', async () => {
    const owner = await issuer();
    const vars = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUDIENCE };
    const real = accessVerifier(() => vars, certsOf(owner));
    const closed: [string, typeof real, string | undefined][] = [
      ['no token', real, undefined],
      ['garbage', real, 'garbage'],
      ['the wrong audience', real, await owner.token({ audience: 'b2'.repeat(32) })],
      ['the wrong issuer', real, await owner.token({ issuer: 'https://x.cloudflareaccess.com' })],
      ['expired', real, await owner.token({ expires: -60 })],
      ['not yet valid', real, await owner.token({ notBefore: 600 })],
      ['another key', real, await (await issuer()).token()],
      ['no settings', accessVerifier(() => ({}), certsOf(owner)), await owner.token()],
      [
        'no certs',
        accessVerifier(
          () => vars,
          () => Promise.reject(new TypeError('no network')),
        ),
        await owner.token(),
      ],
    ];

    for (const [why, verify, token] of closed) {
      const guarded = createAdmin(adminServices({ verify }));
      const headers = { Origin: ORIGIN, ...(token && { 'Cf-Access-Jwt-Assertion': token }) };
      for (const { method, path } of ADDRESSES) {
        const response = await ask(guarded, method, path, headers);

        expect(response.status, `${why}: ${method} ${path}`).toBe(403);
        expect(response.headers.get('Cache-Control')).toBe('no-store');
      }
    }
  });

  it('takes the token from the header alone, never from the cookie', async () => {
    const response = await ask(admin, 'GET', '/admin', { Cookie: `CF_Authorization=${OPEN}` });

    expect(response.status).toBe(403);
  });

  it('keeps out caches and robots, whether or not it lets in', async () => {
    for (const headers of [{}, SIGNED]) {
      const response = await ask(admin, 'GET', '/admin', headers);

      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(response.headers.get('X-Robots-Tag')).toBe('noindex');
      expect(response.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
      expect(response.headers.get('Content-Security-Policy')).toContain("style-src 'self' 'nonce-");
    }
  });
});

describe('a change', () => {
  const writes = () => ADDRESSES.filter(({ method }) => !['GET', 'HEAD'].includes(method));

  it.each([
    ['no origin', undefined],
    ['another site', 'https://evil.example'],
    ['the same host without https', 'http://example.com'],
    ['a host that starts the same', 'https://example.com.evil.example'],
    ['the origin a sandboxed page sends', 'null'],
    ['nothing', ''],
  ])('is refused on every route with %s', async (_name, origin) => {
    for (const { method, path } of writes()) {
      const headers = {
        'Cf-Access-Jwt-Assertion': OPEN,
        ...(origin !== undefined && { Origin: origin }),
      };
      const response = await ask(admin, method, path, headers);

      expect(response.status, `${method} ${path}`).toBe(403);
    }
  });
});

describe('a signed in visitor', () => {
  beforeEach(async () => {
    await freshDatabase();
  });

  it('gets the admin, with a way out', async () => {
    const response = await ask(admin, 'GET', '/admin', SIGNED);

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('href="/cdn-cgi/access/logout"');
  });

  it('is told of an address that does not exist', async () => {
    expect((await ask(admin, 'GET', '/admin/nothing', SIGNED)).status).toBe(404);
  });

  it('is moved off a trailing slash', async () => {
    const response = await ask(admin, 'GET', '/admin/', SIGNED);

    expect(response.status).toBe(301);
    expect(response.headers.get('Location')).toBe('/admin');
  });
});
