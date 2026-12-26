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
    if (pathname === '/admin') {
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

const run = (get: (address: string) => Promise<Response>, patience = 60_000) =>
  smokeTest({ get, patience, ...clock() });

describe('the smoke test', () => {
  it('passes a site that answers as it should', async () => {
    const { get, asked } = site();

    expect(await run(get)).toEqual([]);
    expect(asked).toContain(`https://www.patricioaumedes.com.ar/work?from=smoke`);
    expect(asked).toContain('http://patricioaumedes.ar/work?from=smoke');
    expect(asked).toContain(`${SITE}/masters/x`);
  });

  it.each([403, 401])('takes an admin that answers %i for closed', async (status) => {
    const { get } = site({ [`${SITE}/admin`]: () => new Response(null, { status }) });

    expect(await run(get)).toEqual([]);
  });

  it.each([
    ['/health', () => Response.json({ status: 'unavailable' }, { status: 503 }), 'got 503'],
    ['/', () => new Response('page'), 'no policy'],
    ['/en/', () => new Response(null, { status: 302, headers: { location: LOGIN } }), 'got 302'],
    ['/admin', () => new Response('the admin', { headers: CSP }), 'got 200'],
    [
      '/admin',
      () => new Response(null, { status: 302, headers: { location: `${SITE}/` } }),
      'got 302',
    ],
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

    const failures = await smokeTest({ get, patience: 600_000, now, sleep });

    expect(failures).toEqual([expect.stringContaining('ENOTFOUND')]);
    expect(time.now).toBeGreaterThanOrEqual(600_000);
    expect(time.now).toBeLessThan(620_000);
  });
});
