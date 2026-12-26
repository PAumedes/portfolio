/**
 * A launch with the installed wrangler, against a stand-in for Cloudflare. It pins what the
 * scripts take for granted of wrangler: its flags, what it prints and what it sends.
 */
import { rm, writeFile } from 'node:fs/promises';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { launch, type Outside } from '../../scripts/deploy/launch.ts';
import {
  bucketNamed,
  queryDatabase,
  runNode,
  withSecretsFile,
  workerAt,
} from '../../scripts/deploy/outside.ts';
import { fakeCloudflare } from './fake-cloudflare.ts';

const CONFIG = 'wrangler.deploy.test.json';
const AUD = 'ab'.repeat(32);
const RUN = {
  CLOUDFLARE_API_TOKEN: 'invented-token',
  CLOUDFLARE_ACCOUNT_ID: 'invented-account',
  ACCESS_TEAM_DOMAIN: 'https://invented-team.cloudflareaccess.com',
  ACCESS_AUD: AUD,
  GITHUB_SHA: 'the-tip',
};
const FIRST = { ...RUN, GITHUB_EVENT_NAME: 'workflow_dispatch', FIRST_LAUNCH: 'true' };
const PUSH = { ...RUN, GITHUB_EVENT_NAME: 'push' };

let cloudflare: Awaited<ReturnType<typeof fakeCloudflare>>;

afterEach(async () => {
  await cloudflare.close();
});

afterAll(async () => {
  await rm(CONFIG, { force: true });
});

const CREDENTIALS = { token: RUN.CLOUDFLARE_API_TOKEN, accountId: RUN.CLOUDFLARE_ACCOUNT_ID };

/** The calls of the scripts themselves go to the stand-in too. */
const atTheFake = (address: string | URL | Request, init?: RequestInit) => {
  const url = address instanceof Request ? address.url : String(address);
  return fetch(url.replace('https://api.cloudflare.com/client/v4', cloudflare.url), init);
};

function outside(said: string[]): Outside {
  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    CLOUDFLARE_API_BASE_URL: cloudflare.url,
    CLOUDFLARE_API_TOKEN: RUN.CLOUDFLARE_API_TOKEN,
    CLOUDFLARE_ACCOUNT_ID: RUN.CLOUDFLARE_ACCOUNT_ID,
  };
  return {
    wrangler: (args) => runNode(['node_modules/wrangler/bin/wrangler.js', ...args], env),
    attachedDomains: () => Promise.resolve([]),
    worker: (name) => workerAt(CREDENTIALS, name, atTheFake),
    bucket: (name) => bucketNamed(CREDENTIALS, name, atTheFake),
    live: () => Promise.resolve(false),
    tip: () => Promise.resolve('the-tip'),
    query: (id, sql) => queryDatabase(CREDENTIALS, id, sql, atTheFake),
    records: () => Promise.resolve([]),
    // `npm test` has built already.
    build: () => Promise.resolve(),
    writeConfig: async (content) => {
      await writeFile(CONFIG, content);
      return CONFIG;
    },
    withSecretsFile,
    sleep: () => Promise.resolve(),
    smoke: () => Promise.resolve({ failures: [], warnings: [] }),
    say: (line) => said.push(line),
  };
}

const sent = (method: string, end: string) =>
  cloudflare.asked.filter((one) => one.method === method && one.path.endsWith(end));
const created = () => [...sent('POST', '/d1/database'), ...sent('POST', '/r2/buckets')];

describe('a launch with wrangler', () => {
  it('makes what is missing, then deploys to the four names alone, and again on a push', async () => {
    cloudflare = await fakeCloudflare();
    const said: string[] = [];

    expect(await launch(FIRST, outside(said)), said.join('\n')).toBe(0);

    expect(created().map(({ body }) => JSON.parse(body) as unknown)).toEqual([
      { name: 'patricioaumedes-portfolio', primary_location_hint: 'enam' },
      { name: 'patricioaumedes-portfolio-photos', locationHint: 'enam' },
    ]);
    const upload = sent('PUT', '/workers/scripts/patricioaumedes-portfolio')[0]?.body ?? '';
    expect(upload).toContain(`{"name":"ACCESS_AUD","type":"secret_text","text":"${AUD}"}`);
    expect(upload).toContain('"observability":{"enabled":true}');
    expect(sent('POST', '/subdomain').map(({ body }) => JSON.parse(body) as unknown)).toEqual([
      { enabled: false, previews_enabled: false },
    ]);
    const domains = JSON.parse(sent('PUT', '/domains/records')[0]?.body ?? '{}') as {
      origins: { hostname: string }[];
    };
    expect(domains.origins.map(({ hostname }) => hostname)).toEqual([
      'patricioaumedes.ar',
      'www.patricioaumedes.ar',
      'patricioaumedes.com.ar',
      'www.patricioaumedes.com.ar',
    ]);
    expect(sent('PUT', '/schedules')).toHaveLength(1);
    // Nothing of the user or of a zone: what the token of docs/LAUNCH.md covers. The fake
    // leaves whole the path of a request outside the account.
    expect(cloudflare.asked.filter(({ path }) => path.startsWith('/client/'))).toEqual([]);

    cloudflare.asked.length = 0;
    expect(await launch(PUSH, outside(said)), said.join('\n')).toBe(0);
    expect(created()).toEqual([]);
    expect(sent('POST', '/versions')).toHaveLength(1);
  }, 120_000);

  it('leaves alone a Worker of our name that is not ours', async () => {
    cloudflare = await fakeCloudflare({ worker: 'of-another-project' });
    const said: string[] = [];

    expect(await launch(FIRST, outside(said))).toBe(1);
    expect(said.join('\n')).toContain('Nothing was changed');
    expect(cloudflare.asked.filter(({ method }) => method !== 'GET')).toEqual([]);
  }, 60_000);

  it('leaves alone a database of our name that holds something else', async () => {
    cloudflare = await fakeCloudflare({ tables: ['customers'] });
    const said: string[] = [];

    expect(await launch(FIRST, outside(said))).toBe(1);
    expect(said.join('\n')).toContain('Nothing was changed');
    expect(created()).toEqual([]);
    expect(sent('PUT', '/workers/scripts/patricioaumedes-portfolio')).toEqual([]);
  }, 60_000);

  it('says nothing of who is logged in when the token is refused', async () => {
    const email = ['someone.invented', 'example.com'].join('@');
    const denied = { email, account: 'Invented Holdings' };
    cloudflare = await fakeCloudflare({ denied });
    const said: string[] = [];

    const failed = await launch(FIRST, outside(said)).catch((error: unknown) => String(error));
    const log = `${said.join('\n')}\n${String(failed)}`;

    expect(log).toContain('10000');
    for (const hidden of [email, 'Invented', '0123456789abcdef', '11111111-2222']) {
      expect(log.replaceAll(/::add-mask::.*/g, '')).not.toContain(hidden);
    }
  }, 60_000);

  it('knows when R2 is off, and makes nothing', async () => {
    cloudflare = await fakeCloudflare({ r2: false });
    const said: string[] = [];

    expect(await launch(FIRST, outside(said))).toBe(1);
    expect(said.join('\n')).toContain('R2 is not turned on');
    expect(created()).toEqual([]);
  }, 60_000);
});
