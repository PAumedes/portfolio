import { describe, expect, it } from 'vitest';
import { launch, type Outside } from '../../scripts/deploy/launch.ts';

const SECRETS = {
  CLOUDFLARE_API_TOKEN: 'invented-token',
  CLOUDFLARE_ACCOUNT_ID: 'invented-account',
  ACCESS_TEAM_DOMAIN: 'https://invented-team.cloudflareaccess.com',
  ACCESS_AUD: 'ab'.repeat(32),
};
const AT = { ...SECRETS, GITHUB_SHA: 'the-tip' };
const PUSH = { ...AT, GITHUB_EVENT_NAME: 'push' };
const FIRST = { ...AT, GITHUB_EVENT_NAME: 'workflow_dispatch', FIRST_LAUNCH: 'true' };

interface World {
  database?: boolean;
  bucket?: boolean;
  /** What answers a DNS question for any of the names. */
  records?: string[];
  smoke?: string[];
  warnings?: string[];
  failing?: string;
  /** The Worker of our name, when there is one. */
  worker?: { databaseId: string | null };
  /** The tables and the applied migrations of the database. */
  tables?: string[];
  applied?: string[];
  /** Whether the site answers on its own address. */
  live?: boolean;
}

/** A Cloudflare account and a runner that keep what was done to them. */
function world(start: World = {}) {
  const state = { database: false, bucket: false, ...start };
  const done: string[] = [];
  const asked: string[] = [];
  const teams: (string | null)[] = [];
  const said: string[] = [];
  const files = new Map<string, string>();
  const secrets: unknown[] = [];
  const outside: Outside = {
    wrangler: (args) => {
      const command = args.join(' ');
      done.push(command);
      const answer = (stdout: string) => Promise.resolve({ ok: true, stdout, stderr: '' });
      if (state.failing && command.startsWith(state.failing)) {
        return Promise.resolve({ ok: false, stdout: '', stderr: 'broke' });
      }
      // What wrangler says of what it made names its id.
      if (command.startsWith('d1 create') || command.startsWith('r2 bucket create')) {
        state.database ||= command.startsWith('d1');
        state.bucket ||= command.startsWith('r2');
        return answer('made: database_name and database_id');
      }
      if (command.startsWith('d1 list')) {
        return answer(
          JSON.stringify(
            state.database ? [{ uuid: 'id-1', name: 'patricioaumedes-portfolio' }] : [],
          ),
        );
      }
      const at = args.indexOf('--secrets-file');
      if (at >= 0) secrets.push(JSON.parse(files.get(args[at + 1] ?? '') ?? 'null'));
      return answer('done');
    },
    attachedDomains: () => Promise.resolve([]),
    bucket: (name) => {
      expect(name).toBe('patricioaumedes-portfolio-photos');
      return Promise.resolve(state.bucket ? 'present' : 'missing');
    },
    live: () => Promise.resolve(state.live ?? false),
    tip: () => Promise.resolve('the-tip'),
    query: (id, sql) => {
      expect(id).toBe('id-1');
      const names = sql.includes('sqlite_master') ? (state.tables ?? []) : (state.applied ?? []);
      return Promise.resolve(names.map((name) => ({ name })));
    },
    worker: (name) => {
      asked.push(name);
      return Promise.resolve(state.worker ?? null);
    },
    records: () => Promise.resolve(state.records ?? []),
    build: () => {
      done.push('build');
      return Promise.resolve();
    },
    writeConfig: (content) => {
      files.set('wrangler.deploy.json', content);
      return Promise.resolve('wrangler.deploy.json');
    },
    withSecretsFile: async (content, use) => {
      files.set('access.json', content);
      try {
        return await use('access.json');
      } finally {
        files.delete('access.json');
      }
    },
    sleep: (ms) => {
      done.push(`sleep ${ms}`);
      return Promise.resolve();
    },
    smoke: (patience, team) => {
      done.push(`smoke ${patience}`);
      teams.push(team);
      return Promise.resolve({ failures: state.smoke ?? [], warnings: state.warnings ?? [] });
    },
    say: (line) => said.push(line),
  };
  return { outside, done, asked, teams, said, files, secrets };
}

const changes = (done: string[]) => done.filter((one) => !one.includes('list'));
const DEPLOY =
  'deploy --config wrangler.deploy.json --experimental-provision=false --experimental-auto-create=false';

describe('a launch', () => {
  it('on the first run makes the database and the store, then deploys and looks', async () => {
    const { outside, done, secrets, files } = world();

    expect(await launch(FIRST, outside)).toBe(0);
    expect(changes(done)).toEqual([
      'd1 create patricioaumedes-portfolio --location enam --update-config=false',
      'r2 bucket create patricioaumedes-portfolio-photos --location enam --update-config=false',
      'build',
      'd1 migrations apply DB --remote --config wrangler.deploy.json',
      `${DEPLOY} --secrets-file access.json`,
      // So that no name is asked for before it is there, and its absence remembered.
      'sleep 30000',
      'smoke 600000',
    ]);
    expect(secrets).toEqual([
      { ACCESS_TEAM_DOMAIN: SECRETS.ACCESS_TEAM_DOMAIN, ACCESS_AUD: SECRETS.ACCESS_AUD },
    ]);
    expect(files.has('access.json')).toBe(false);
    expect(JSON.parse(files.get('wrangler.deploy.json') ?? '')).toMatchObject({
      d1_databases: [{ database_id: 'id-1' }],
    });
  });

  it('has GitHub hide the id of the database, and does not repeat what names it', async () => {
    const { outside, said } = world();
    await launch(FIRST, outside);

    expect(said).toContain('::add-mask::id-1');
    expect(said.join('\n')).not.toContain('database_id');
  });

  it('on a push deploys what is there and makes nothing', async () => {
    const { outside, done } = world({ database: true, bucket: true });

    expect(await launch(PUSH, outside)).toBe(0);
    expect(changes(done)).toEqual([
      'build',
      'd1 migrations apply DB --remote --config wrangler.deploy.json',
      `${DEPLOY} --secrets-file access.json`,
      'smoke 180000',
    ]);
  });

  it.each(['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'])(
    'without %s does nothing: a warning on a push, a failure by hand',
    async (name) => {
      for (const [env, code, mark] of [
        [PUSH, 0, '::warning title=Not launched yet::'],
        [FIRST, 1, '::error title=Not launched yet::'],
      ] as const) {
        const { outside, done, said } = world();

        expect(await launch({ ...env, [name]: '' }, outside)).toBe(code);
        expect(done).toEqual([]);
        expect(said.join('\n')).toContain(mark);
      }
    },
  );

  it('fails a push that cannot reach the account of a site that is live', async () => {
    const { outside, done, said } = world({ live: true });

    expect(await launch({ ...PUSH, CLOUDFLARE_API_TOKEN: '' }, outside)).toBe(1);
    expect(done).toEqual([]);
    expect(said.join('\n')).toMatch(/::error title=Not deployed::.*live.*CLOUDFLARE_API_TOKEN/);
  });

  it('fails a push that finds nothing in the account where the site is live', async () => {
    const { outside, done, said } = world({ live: true });

    expect(await launch(PUSH, outside)).toBe(1);
    expect(changes(done)).toEqual([]);
    expect(said.join('\n')).toMatch(/::error title=Not deployed::.*live.*no database/);
  });

  it('before the first launch is green on a push, and says how to launch', async () => {
    const { outside, done, said } = world();

    expect(await launch(PUSH, outside)).toBe(0);
    expect(changes(done)).toEqual([]);
    expect(said.join('\n')).toMatch(/::notice title=Not launched yet::.*First launch/);
  });

  it('by hand without the box fails where nothing was made yet', async () => {
    const { outside, done, said } = world();

    expect(await launch({ ...FIRST, FIRST_LAUNCH: 'false' }, outside)).toBe(1);
    expect(changes(done)).toEqual([]);
    expect(said.join('\n')).toContain('::error');
  });

  it.each([
    ['before the first launch', {}],
    ['beside our database and store', { database: true, bucket: true }],
  ])('changes nothing where a Worker of our name is not ours, %s', async (_, there) => {
    for (const env of [FIRST, PUSH]) {
      const { outside, done, asked, said } = world({ ...there, worker: { databaseId: 'x' } });

      expect(await launch(env, outside)).toBe(1);
      expect(asked).toEqual(['patricioaumedes-portfolio']);
      expect(changes(done)).toEqual([]);
      expect(said.join('\n')).toMatch(/::error.*Nothing was changed/);
    }
  });

  it('deploys over the Worker that uses our database', async () => {
    const worker = { databaseId: 'id-1' };
    const { outside, done } = world({ database: true, bucket: true, worker });

    expect(await launch(PUSH, outside)).toBe(0);
    expect(changes(done)).toContain(`${DEPLOY} --secrets-file access.json`);
  });

  it.each([FIRST, PUSH])(
    'changes nothing where the database of our name holds something else (%#)',
    async (env) => {
      const start = { database: true, bucket: true, tables: ['customers'] };
      const { outside, done, said } = world(start);

      expect(await launch(env, outside)).toBe(1);
      expect(changes(done)).toEqual([]);
      expect(said.join('\n')).toMatch(/::error.*database.*Nothing was changed/);
    },
  );

  it('goes on with a database of ours that no Worker uses yet', async () => {
    const tables = ['d1_migrations', 'series', 'photo', 'person', 'credit', 'setting'];
    const applied = ['0001_initial.sql', '0002_series_feather.sql'];
    const { outside, done } = world({ database: true, tables, applied });

    expect(await launch(FIRST, outside)).toBe(0);
    expect(changes(done)).toContain(
      'r2 bucket create patricioaumedes-portfolio-photos --location enam --update-config=false',
    );
  });

  it.each([
    [PUSH, '::notice'],
    [FIRST, '::warning'],
  ])('deploys nothing where main has moved on, and stays green (%#)', async (env, mark) => {
    const { outside, done, said } = world({ database: true, bucket: true });

    expect(await launch({ ...env, GITHUB_SHA: 'an-older-one' }, outside)).toBe(0);
    expect(done).toEqual([]);
    expect(said.join('\n')).toContain(`${mark} title=Not deployed::`);
  });

  it('stops where the database is gone and the photos are not', async () => {
    const { outside, done } = world({ bucket: true });

    expect(await launch(FIRST, outside)).toBe(1);
    expect(changes(done)).toEqual([]);
  });

  it('goes on with the admin closed when the login is missing, and warns', async () => {
    const { outside, done, said } = world({ database: true, bucket: true });

    expect(await launch({ ...PUSH, ACCESS_AUD: 'wrong' }, outside)).toBe(0);
    expect(changes(done)).toContain(DEPLOY);
    expect(said.join('\n')).toContain('::warning');
  });

  it('stops before making anything when a name has a DNS record of its own', async () => {
    const { outside, done, said } = world({ records: ['192.0.2.1'] });

    expect(await launch(FIRST, outside)).toBe(1);
    expect(changes(done)).toEqual([]);
    expect(said.join('\n')).toContain('www.patricioaumedes.com.ar has a DNS record already');
  });

  it.each(['d1 create', 'r2 bucket create', 'd1 migrations', 'deploy'])(
    'stops at the step that failed (%s)',
    async (failing) => {
      const { outside, done, files } = world({ failing });

      await expect(launch(FIRST, outside)).rejects.toThrow(failing);
      expect(done.at(-1)).toMatch(new RegExp(`^${failing}`));
      expect(files.has('access.json')).toBe(false);
    },
  );

  it('fails when the site does not answer as it should, and says how to go back', async () => {
    const { outside, said } = world({ database: true, bucket: true, smoke: ['/health: got 503'] });

    expect(await launch(PUSH, outside)).toBe(1);
    expect(said.join('\n')).toMatch(/::error.*\/health: got 503/);
    expect(said.join('\n')).toContain('roll back');
  });

  it('looks for the login of our team, and shows what the look warns of', async () => {
    const start = { database: true, bucket: true, warnings: ['/admin: no application'] };
    const { outside, teams, said } = world(start);

    expect(await launch(PUSH, outside)).toBe(0);
    expect(await launch({ ...PUSH, ACCESS_AUD: '' }, outside)).toBe(0);
    expect(teams).toEqual([SECRETS.ACCESS_TEAM_DOMAIN, null]);
    expect(said.join('\n')).toMatch(/::warning title=The admin::\/admin: no application/);
  });

  it('never says a secret', async () => {
    for (const start of [{}, { database: true, bucket: true, smoke: ['/admin: got 200'] }]) {
      const { outside, said } = world(start);
      await launch(FIRST, outside);

      for (const value of Object.values(SECRETS)) expect(said.join('\n')).not.toContain(value);
    }
  });
});
