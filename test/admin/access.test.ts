import { SignJWT } from 'jose';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { accessSettings, accessVerifier } from '../../src/admin/access';
import { AUDIENCE, certsOf, issuer, TEAM, type Issuer } from '../support/access';

const vars = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUDIENCE };
let owner: Issuer;

beforeAll(async () => {
  owner = await issuer();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the Access settings', () => {
  it.each([
    ['a team of Cloudflare', TEAM],
    ['a local issuer', 'http://127.0.0.1:8987'],
  ])('take %s', (_name, teamDomain) => {
    expect(accessSettings({ ...vars, ACCESS_TEAM_DOMAIN: teamDomain })).toEqual({
      teamDomain,
      audience: AUDIENCE,
    });
  });

  it.each([
    ['no team domain', { ACCESS_AUD: AUDIENCE }],
    ['no audience', { ACCESS_TEAM_DOMAIN: TEAM }],
    ['an empty team domain', { ...vars, ACCESS_TEAM_DOMAIN: '' }],
    ['an empty audience', { ...vars, ACCESS_AUD: '' }],
    ['an audience that is not a tag', { ...vars, ACCESS_AUD: 'portfolio' }],
    ['a value that is not text', { ...vars, ACCESS_AUD: 7 }],
    ['another host', { ...vars, ACCESS_TEAM_DOMAIN: 'https://example.com' }],
    ['a look-alike host', { ...vars, ACCESS_TEAM_DOMAIN: `${TEAM}.example.com` }],
    ['no https', { ...vars, ACCESS_TEAM_DOMAIN: 'http://team.cloudflareaccess.com' }],
    ['a trailing slash', { ...vars, ACCESS_TEAM_DOMAIN: `${TEAM}/` }],
    ['a path', { ...vars, ACCESS_TEAM_DOMAIN: `${TEAM}/x` }],
    ['localhost by name', { ...vars, ACCESS_TEAM_DOMAIN: 'http://localhost:8987' }],
    ['a local issuer with a user', { ...vars, ACCESS_TEAM_DOMAIN: 'http://127.0.0.1:1@evil.test' }],
  ])('are refused with %s', (_name, given) => {
    expect(accessSettings(given)).toBeNull();
  });
});

const verifier = (certs = certsOf(owner), given: Record<string, unknown> = vars) =>
  accessVerifier(() => given, certs);

describe('a token', () => {
  it('is taken when Access signed it for this application', async () => {
    expect(await verifier()(await owner.token())).toBe(true);
  });

  const forged: [string, () => Promise<string | undefined>][] = [
    ['missing', () => Promise.resolve(undefined)],
    ['empty', () => Promise.resolve('')],
    ['garbage', () => Promise.resolve('not.a.token')],
    ['for another audience', () => owner.token({ audience: 'b2'.repeat(32) })],
    ['of another issuer', () => owner.token({ issuer: 'https://other.cloudflareaccess.com' })],
    ['expired', () => owner.token({ expires: -60 })],
    ['not yet valid', () => owner.token({ notBefore: 600 })],
    ['without an expiry', () => owner.token({ expires: null })],
    ['without a start', () => owner.token({ notBefore: null })],
    ['unsigned, with alg none', () => Promise.resolve(unsigned())],
    ['signed with HS256 by the public key', () => hmac(owner.publicPem)],
    ['signed with another key under the same name', async () => (await issuer()).token()],
    ['signed with an unknown key', async () => (await issuer('second')).token()],
  ];

  it.each(forged)('is refused when %s', async (_name, token) => {
    expect(await verifier()(await token())).toBe(false);
  });

  it('is refused when the certs cannot be reached', async () => {
    const unreachable = () => Promise.reject(new TypeError('no network'));

    expect(await verifier(unreachable)(await owner.token())).toBe(false);
  });

  it('is refused when the certs are not what they should be', async () => {
    const broken = () => Promise.resolve(new Response('<html>', { status: 200 }));

    expect(await verifier(broken)(await owner.token())).toBe(false);
  });

  it('is refused without settings, and the certs are not asked for', async () => {
    const certs = vi.fn(certsOf(owner));

    expect(await verifier(certs, {})(await owner.token())).toBe(false);
    expect(certs).not.toHaveBeenCalled();
  });

  it('is taken after the key changes, and the certs are kept until then', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const next = await issuer('second');
    let published = certsOf(owner);
    const certs = vi.fn(() => published());
    const verify = verifier(certs);

    expect(await verify(await owner.token())).toBe(true);
    expect(await verify(await owner.token())).toBe(true);
    expect(certs).toHaveBeenCalledTimes(1);

    published = certsOf(next);
    vi.advanceTimersByTime(60_000);

    expect(await verify(await next.token())).toBe(true);
    expect(certs).toHaveBeenCalledTimes(2);
  });
});

const encode = (value: object) =>
  btoa(JSON.stringify(value)).replaceAll('=', '').replaceAll('+', '-').replaceAll('/', '_');

const claims = () => {
  const now = Math.floor(Date.now() / 1000);
  return { iss: TEAM, aud: AUDIENCE, exp: now + 300, nbf: now - 5 };
};

const unsigned = () => `${encode({ alg: 'none', kid: 'first' })}.${encode(claims())}.`;

const hmac = (secret: string) =>
  new SignJWT(claims())
    .setProtectedHeader({ alg: 'HS256', kid: 'first' })
    .sign(new TextEncoder().encode(secret));
