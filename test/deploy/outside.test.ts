import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  attachedDomains,
  bucketNamed,
  queryDatabase,
  records,
  siteIsLive,
  tipOfMain,
  withSecretsFile,
  workerAt,
} from '../../scripts/deploy/outside.ts';

const CREDENTIALS = { token: 'invented-token', accountId: 'invented-account' };

/** Answers each request with what `body` makes of its address, and keeps what was asked. */
function fetching(body: (url: URL) => unknown, status = 200) {
  const asked: { url: string; headers: Headers }[] = [];
  const get = (address: string | URL | Request, init?: RequestInit) => {
    const url = new URL(address instanceof Request ? address.url : address);
    asked.push({ url: url.href, headers: new Headers(init?.headers) });
    return Promise.resolve(Response.json(body(url), { status }));
  };
  return { asked, get };
}

describe('the domains that Workers answer on', () => {
  it('are asked of the account with the token', async () => {
    const domains = [{ hostname: 'a.invented.ar', service: 'portfolio' }];
    const { asked, get } = fetching(() => ({ success: true, result: domains }));

    expect(await attachedDomains(CREDENTIALS, get)).toEqual(domains);
    expect(asked[0]?.url).toBe(
      'https://api.cloudflare.com/client/v4/accounts/invented-account/workers/domains',
    );
    expect(asked[0]?.headers.get('Authorization')).toBe('Bearer invented-token');
  });

  it('stop the deploy when they cannot be read', async () => {
    const { get } = fetching(() => ({ success: false, errors: [] }), 403);

    await expect(attachedDomains(CREDENTIALS, get)).rejects.toThrow('403');
  });
});

describe('the Worker of our name', () => {
  const settings = (bindings: unknown[]) => () => ({ success: true, result: { bindings } });

  it('is asked for by name, and tells which database it uses', async () => {
    const d1 = { type: 'd1', name: 'DB', id: 'its-database' };
    const { asked, get } = fetching(settings([{ type: 'r2_bucket', name: 'PHOTOS' }, d1]));

    expect(await workerAt(CREDENTIALS, 'invented-worker', get)).toEqual({
      databaseId: 'its-database',
    });
    expect(asked[0]?.url).toBe(
      'https://api.cloudflare.com/client/v4/accounts/invented-account/workers/scripts/invented-worker/settings',
    );
    expect(asked[0]?.headers.get('Authorization')).toBe('Bearer invented-token');
  });

  it('may use no database at all', async () => {
    const { get } = fetching(settings([{ type: 'd1', name: 'OTHER', id: 'x' }]));

    expect(await workerAt(CREDENTIALS, 'invented-worker', get)).toEqual({ databaseId: null });
  });

  it.each([10007, 10090])('is not there when the API says so (%i)', async (code) => {
    const { get } = fetching(() => ({ success: false, errors: [{ code }] }), 404);

    expect(await workerAt(CREDENTIALS, 'invented-worker', get)).toBeNull();
  });

  it.each([
    ['refused', () => ({ success: false, errors: [{ code: 10000 }] }), 403],
    ['another 404', () => ({ success: false, errors: [{ code: 7003 }] }), 404],
    ['broken', () => ({ success: false }), 500],
    ['without bindings', () => ({ success: true, result: {} }), 200],
  ])('stops the deploy when its settings cannot be read: %s', async (_, body, status) => {
    const { get } = fetching(body, status);

    await expect(workerAt(CREDENTIALS, 'invented-worker', get)).rejects.toThrow(
      'Nothing was changed',
    );
  });
});

describe('a question to the database', () => {
  it('is sent with the token, and answers with its rows', async () => {
    const result = [{ results: [{ name: 'series' }], success: true }];
    const { asked, get } = fetching(() => ({ success: true, result }));

    expect(await queryDatabase(CREDENTIALS, 'its-database', 'SELECT 1', get)).toEqual([
      { name: 'series' },
    ]);
    expect(asked[0]?.url).toBe(
      'https://api.cloudflare.com/client/v4/accounts/invented-account/d1/database/its-database/query',
    );
  });

  it('stops the deploy when it is not answered, without naming the database', async () => {
    const { get } = fetching(() => ({ success: false }), 500);

    const failed = queryDatabase(CREDENTIALS, 'its-database', 'SELECT 1', get);

    await expect(failed).rejects.toThrow('Nothing was changed');
    await expect(failed).rejects.not.toThrow('its-database');
  });
});

describe('the photo store', () => {
  it('is asked for by its name, as a list has one page', async () => {
    const { asked, get } = fetching(() => ({ success: true, result: { name: 'invented' } }));

    expect(await bucketNamed(CREDENTIALS, 'invented', get)).toBe('present');
    expect(asked[0]?.url).toBe(
      'https://api.cloudflare.com/client/v4/accounts/invented-account/r2/buckets/invented',
    );
  });

  it.each([
    ['missing', 10006, 404],
    ['unavailable', 10042, 403],
  ])('is %s when the API says so', async (found, code, status) => {
    const { get } = fetching(() => ({ success: false, errors: [{ code }] }), status);

    expect(await bucketNamed(CREDENTIALS, 'invented', get)).toBe(found);
  });

  it.each([
    [{ success: false, errors: [{ code: 10000 }] }, 403],
    [{ success: false }, 404],
    [{}, 200],
  ])('is not taken for missing when the answer is %o', async (body, status) => {
    const { get } = fetching(() => body, status);

    await expect(bucketNamed(CREDENTIALS, 'invented', get)).rejects.toThrow('photo store');
  });
});

describe('the records of a name in public DNS', () => {
  const answering = (type: string, data: string, code: number) =>
    fetching((url) =>
      url.searchParams.get('type') === type
        ? { Status: 0, Answer: [{ type: code, data }] }
        : // What a name with only mail has.
          { Status: 0, Authority: [{ type: 6, data: 'soa' }] },
    );

  it.each([
    ['A', 1, '192.0.2.1'],
    ['AAAA', 28, '2001:db8::1'],
    ['CNAME', 5, 'elsewhere.invented.ar.'],
  ])('include an %s record', async (type, code, data) => {
    expect(await records('a.invented.ar', answering(type, data, code).get)).toEqual([data]);
  });

  it('are none for a name that is not there', async () => {
    const { get } = fetching(() => ({ Status: 3 }));

    expect(await records('a.invented.ar', get)).toEqual([]);
  });

  it('are not taken for none when the request is refused, whatever it says', async () => {
    const { get } = fetching(() => ({ Status: 0 }), 500);

    await expect(records('a.invented.ar', get)).rejects.toThrow('a.invented.ar');
  });

  it('are not taken for none when DNS fails', async () => {
    const { get } = fetching(() => ({ Status: 2 }));

    await expect(records('a.invented.ar', get)).rejects.toThrow('a.invented.ar');
  });
});

describe('whether the site is live', () => {
  const policy = { 'content-security-policy': "default-src 'none'" };
  const answering = (response: () => Response) => () => Promise.resolve().then(response);

  it('is told by its own answer at /health, well or not', async () => {
    let asked = '';
    const well = (address: string | URL | Request) => {
      asked = address instanceof Request ? address.url : String(address);
      return Promise.resolve(Response.json({ status: 'ok' }, { headers: policy }));
    };

    expect(await siteIsLive(well)).toBe(true);
    expect(asked).toBe('https://patricioaumedes.ar/health');
    const unwell = () => Response.json({ status: 'unavailable' }, { status: 503, headers: policy });
    expect(await siteIsLive(answering(unwell))).toBe(true);
  });

  it.each([
    [
      'nothing answers',
      () => {
        throw new TypeError('fetch failed');
      },
    ],
    ['a parked page does', () => new Response('for sale')],
    ['another health check does', () => Response.json({ status: 'ok' })],
    ['a page with our policy does', () => new Response('page', { headers: policy })],
  ])('is not so where %s', async (_, response) => {
    expect(await siteIsLive(answering(response))).toBe(false);
  });
});

describe('the tip of main', () => {
  it('is what the remote has, not what is checked out', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'tip-'));
    const git = (at: string, ...args: string[]) =>
      execFileSync('git', ['-C', at, ...args], { encoding: 'utf8' }).trim();
    const commit = (at: string, message: string) => {
      const who = ['-c', 'user.name=Invented', '-c', 'user.email=invented'];
      git(at, ...who, 'commit', '-q', '--allow-empty', '-m', message);
    };
    const remote = join(folder, 'remote');
    const clone = join(folder, 'clone');
    execFileSync('git', ['init', '-q', '-b', 'main', remote]);
    commit(remote, 'one');
    execFileSync('git', ['clone', '-q', remote, clone]);
    commit(remote, 'two');

    try {
      expect(await tipOfMain(clone)).toBe(git(remote, 'rev-parse', 'HEAD'));
      git(clone, 'remote', 'set-url', 'origin', join(folder, 'gone'));
      await expect(tipOfMain(clone)).rejects.toThrow('tip of main');
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });
});

describe('the file of secrets', () => {
  it('can be read by its owner alone, and is gone afterwards, even on a failure', async () => {
    let kept = '';
    const failed = withSecretsFile('{"a":"b"}', async (path) => {
      kept = path;
      expect(await readFile(path, 'utf8')).toBe('{"a":"b"}');
      expect((await stat(path)).mode & 0o777).toBe(0o600);
      throw new Error('deploy broke');
    });

    await expect(failed).rejects.toThrow('deploy broke');
    await expect(stat(kept)).rejects.toThrow('ENOENT');
  });
});
