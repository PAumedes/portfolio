import { describe, expect, it } from 'vitest';
import { smokeTest } from '../../scripts/deploy/smoke.ts';

const SITE = 'https://patricioaumedes.ar';
const CSP = { 'content-security-policy': "default-src 'none'; script-src 'self'" };
const LOGIN = 'https://invented-team.cloudflareaccess.com/cdn-cgi/access/login/patricioaumedes.ar';

type Overrides = Record<string, () => Response>;

/** A site that answers as it should, but where told otherwise. */
function site(overrides: Overrides = {}) {
  const asked: string[] = [];
  const answer = (address: string): Response => {
    asked.push(address);
    const override = overrides[address];
    if (override) return override();
    const { protocol, host, pathname, search } = new URL(address);
    if (host !== 'patricioaumedes.ar' || protocol !== 'https:') {
      return new Response(null, {
        status: 301,
        headers: { location: `${SITE}${pathname}${search}` },
      });
    }
    if (pathname === '/health') return Response.json({ status: 'ok' });
    if (pathname === '/' || pathname === '/en/') return new Response('page', { headers: CSP });
    if (pathname === '/admin' || pathname === '/admin/series/new') {
      return new Response(null, { status: 302, headers: { location: LOGIN } });
    }
    return new Response('none', { status: 404 });
  };
  return { asked, get: (address: string) => Promise.resolve().then(() => answer(address)) };
}

/** A clock that only moves while waiting. */
function clock() {
  const time = { now: 0, waits: 0 };
  return {
    time,
    now: () => time.now,
    sleep: (ms: number) => {
      time.waits++;
      time.now += ms;
      return Promise.resolve();
    },
  };
}

const TEAM = 'https://invented-team.cloudflareaccess.com';
const OURS = { ...CSP, 'x-robots-tag': 'noindex' };
const ADMIN = ['/admin', '/admin/series/new'];

const look = (get: (address: string) => Promise<Response>, team: string | null = TEAM) =>
  smokeTest({ get, team, patience: 60_000, ...clock() });
const run = async (get: (address: string) => Promise<Response>) => (await look(get)).failures;

/** Each path of the admin answering alike. */
const admin = (answer: () => Response): Overrides =>
  Object.fromEntries(ADMIN.map((path) => [`${SITE}${path}`, answer]));
const redirect = (location: string) => () =>
  new Response(null, { status: 302, headers: { location } });

describe('the smoke test', () => {
  it('passes a site that answers as it should', async () => {
    const { get, asked } = site();

    expect(await run(get)).toEqual([]);
    expect(asked).toContain(`https://www.patricioaumedes.com.ar/work?from=smoke`);
    expect(asked).toContain('http://patricioaumedes.ar/work?from=smoke');
    expect(asked).toContain(`${SITE}/masters/x`);
  });

  it('passes an admin that is sent to the login of our team, with nothing to warn of', async () => {
    const { get, asked } = site();

    expect(await look(get)).toEqual({ failures: [], warnings: [] });
    expect(asked).toEqual(expect.arrayContaining(ADMIN.map((path) => `${SITE}${path}`)));
  });

  it('takes a refusal where no login is configured', async () => {
    const { get } = site(admin(() => new Response(null, { status: 403, headers: OURS })));

    expect(await look(get, null)).toEqual({ failures: [], warnings: [] });
  });

  it('takes any login of Access where the team is not known', async () => {
    const { get } = site();

    expect(await look(get, null)).toEqual({ failures: [], warnings: [] });
  });

  it('warns where the login is configured and the Worker itself refuses', async () => {
    const refused = () => new Response(null, { status: 403, headers: OURS });
    const { get } = site({ [`${SITE}/admin/series/new`]: refused });

    expect(await look(get)).toEqual({
      failures: [],
      warnings: [expect.stringMatching(/\/admin\/series\/new.*Access application/)],
    });
  });

  it.each([
    ['a 404', () => new Response(null, { status: 404 }), TEAM],
    ['a 404, with no login configured', () => new Response(null, { status: 404 }), null],
    ['a 401', () => new Response(null, { status: 401 }), TEAM],
    ['a 500', () => new Response(null, { status: 500 }), null],
    ['a refusal that is not ours', () => new Response(null, { status: 403 }), TEAM],
    ['a page', () => new Response('the admin', { headers: OURS }), TEAM],
    ['the login of another team', redirect(LOGIN.replace('invented', 'other')), TEAM],
    [
      'a host that only starts like it',
      redirect(`${TEAM}.evil.example/cdn-cgi/access/login`),
      TEAM,
    ],
    ['another such host', redirect(`${TEAM}.evil.example/cdn-cgi/access/login`), null],
    ['a path that only holds it', redirect(`${TEAM}/x/cdn-cgi/access/login`), TEAM],
    ['the path on our own host', redirect('/cdn-cgi/access/login'), null],
    ['nowhere', () => new Response(null, { status: 302 }), TEAM],
  ])('fails an admin that answers with %s', async (_, answer, team) => {
    const { get } = site(admin(answer));

    const { failures } = await look(get, team);

    expect(failures).toHaveLength(2);
    expect(failures.join()).not.toContain('-team');
  });

  it('fails a health check that is answered with something else than ok', async () => {
    const { get } = site({ [`${SITE}/health`]: () => Response.json({ status: 'unavailable' }) });

    expect(await run(get)).toEqual([expect.stringContaining('database')]);
  });

  it.each([
    ['/health', () => Response.json({ status: 'unavailable' }, { status: 503 }), 'got 503'],
    ['/', () => new Response('page'), 'no policy'],
    ['/en/', () => new Response(null, { status: 302, headers: { location: LOGIN } }), 'got 302'],
    ['/masters/x', () => new Response('a photo'), 'got 200'],
  ])('fails when %s is wrong', async (path, wrong, why) => {
    const { get } = site({ [`${SITE}${path}`]: wrong });

    expect(await run(get)).toEqual([expect.stringMatching(new RegExp(`${path}.*${why}`))]);
  });

  it('fails a redirect that leads elsewhere, without saying where', async () => {
    const { get } = site({
      'https://www.patricioaumedes.ar/work?from=smoke': () =>
        new Response(null, { status: 301, headers: { location: LOGIN } }),
    });

    const failures = await run(get);

    expect(failures).toEqual([expect.stringContaining('www.patricioaumedes.ar')]);
    expect(failures.join()).not.toContain('invented-team');
  });

  it('waits for a certificate that is not there yet', async () => {
    let tries = 0;
    const { get } = site({
      [`${SITE}/health`]: () => {
        if (++tries < 3) throw new TypeError('fetch failed', { cause: { code: 'ERR_SSL' } });
        return Response.json({ status: 'ok' });
      },
    });

    expect(await run(get)).toEqual([]);
    expect(tries).toBe(3);
  });

  it('gives up when its patience ends, and says what went wrong', async () => {
    const { get } = site({
      [`${SITE}/health`]: () => {
        throw new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } });
      },
    });
    const { time, now, sleep } = clock();

    const { failures } = await smokeTest({ get, team: TEAM, patience: 600_000, now, sleep });

    expect(failures).toEqual([expect.stringContaining('ENOTFOUND')]);
    expect(time.now).toBeGreaterThanOrEqual(600_000);
    expect(time.now).toBeLessThan(620_000);
  });
});
