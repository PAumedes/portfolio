import { env, exports } from 'cloudflare:workers';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUDIENCE, certsOf, issuer, TEAM, type Issuer } from '../support/access';
import { freshDatabase } from '../support/database';

let owner: Issuer;

beforeAll(async () => {
  owner = await issuer();
});

beforeEach(async () => {
  await freshDatabase();
  vi.spyOn(globalThis, 'fetch').mockImplementation(certsOf(owner));
});

afterEach(() => {
  vi.restoreAllMocks();
});

const get = (path: string, token?: string) =>
  exports.default.fetch(`https://example.com${path}`, {
    redirect: 'manual',
    ...(token && { headers: { 'Cf-Access-Jwt-Assertion': token } }),
  });

describe('the admin of the Worker', () => {
  it('is set up by the two Access variables', () => {
    expect([Reflect.get(env, 'ACCESS_TEAM_DOMAIN'), Reflect.get(env, 'ACCESS_AUD')]).toEqual([
      TEAM,
      AUDIENCE,
    ]);
  });

  it('opens to a token of Access', async () => {
    expect((await get('/admin', await owner.token())).status).toBe(200);
  });

  it.each([
    '/admin',
    '/admin/',
    '/%61dmin',
    '/%61%64%6d%69%6e',
    '/admin/%2e%2e/admin',
    '/a/../admin',
    '/admin?x=1',
    '/admin\\x',
  ])('is closed at %s', async (path) => {
    expect((await get(path)).status).toBe(403);
  });

  it.each(['/Admin', '/ADMIN', '//admin', '/%2fadmin', '/en/admin', '/admin%2f', '/administrator'])(
    'is not at %s, even with a token',
    async (path) => {
      const response = await get(path, await owner.token());

      expect(response.status).toBe(404);
      expect(await response.text()).not.toContain('logout');
    },
  );

  it('is not linked to by the public pages', async () => {
    for (const path of ['/', '/en/', '/work', '/about']) {
      expect(await (await get(path)).text()).not.toContain('/admin');
    }
  });
});
