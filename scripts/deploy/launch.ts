/** The deploy from end to end. What is outside it is handed in, so that tests can stand there. */
import { SITE_HOSTS } from '../../src/web/canonical-address.ts';
import { readDatabaseId, takenDomains, type Answer, type AttachedDomain } from './cloudflare.ts';
import { deployConfig, readBaseConfig } from './config.ts';
import { isOurDatabase, readContents, readMigrations } from './database.ts';
import { decide, readRun, type Found, type Run } from './plan.ts';
import { redact } from './redact.ts';
import type { Looked } from './smoke.ts';

export interface Outside {
  readonly wrangler: (args: readonly string[]) => Promise<Answer>;
  /** The custom domains of every Worker of the account. */
  readonly attachedDomains: () => Promise<readonly AttachedDomain[]>;
  /** The Worker of this name, if there is one, and the database it uses. */
  readonly worker: (name: string) => Promise<Found['worker']>;
  readonly bucket: (name: string) => Promise<Found['bucket']>;
  /** The rows that a statement finds in a database. */
  readonly query: (databaseId: string, sql: string) => Promise<readonly unknown[]>;
  /** Whether the site already answers on its own address. */
  readonly live: () => Promise<boolean>;
  /** The commit that `main` is at now. */
  readonly tip: () => Promise<string>;
  /** The address records that public DNS has for a name. */
  readonly records: (host: string) => Promise<readonly string[]>;
  readonly build: () => Promise<void>;
  /** Writes the configuration of the deploy and returns its path. */
  readonly writeConfig: (content: string) => Promise<string>;
  /** Lends a private file with `content`, which is gone afterwards. */
  readonly withSecretsFile: <T>(content: string, use: (path: string) => Promise<T>) => Promise<T>;
  readonly sleep: (ms: number) => Promise<void>;
  /** What is still wrong with the site after `patience`, and what wants attention. */
  readonly smoke: (patience: number, team: string | null) => Promise<Looked>;
  readonly say: (line: string) => void;
}

/** Near where the visitors are, of the places Cloudflare offers as a hint. */
const LOCATION = 'enam';
const FIRST_PATIENCE = 600_000;
const PATIENCE = 180_000;
/** So that no name is asked for before it is there, and its absence remembered. */
const HEAD_START = 30_000;

/** A line that GitHub shows at the top of the run. */
const annotation = (kind: 'notice' | 'warning' | 'error', title: string, text: string) =>
  `::${kind} title=${title}::${text}`;

/** Runs a command that has to work, and shows what it said unless that names an id. */
async function must(outside: Outside, args: readonly string[], quiet = false): Promise<void> {
  const { ok, stdout, stderr } = await outside.wrangler(args);
  // Each apart, as what is cut from one must not take the other with it.
  if (!ok || !quiet) for (const said of [stdout, stderr]) if (said) outside.say(said);
  if (!ok) throw new Error(`"wrangler ${args.slice(0, 3).join(' ')}" failed`);
}

type Env = Readonly<Record<string, string | undefined>>;

/** What the run was given that its log must not repeat. */
const GIVEN = ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'ACCESS_TEAM_DOMAIN', 'ACCESS_AUD'];

/**
 * The exit code: 0 when the site was deployed, or a push found it not launched. What it says and
 * what it throws is fit for a public log.
 */
export async function launch(env: Env, outside: Outside): Promise<number> {
  const secrets = GIVEN.map((name) => env[name] ?? '');
  const clean = (text: string) => redact(text, secrets);
  const say = (line: string) => {
    // The one line that has to hold what it hides: GitHub reads it and shows nothing.
    outside.say(line.startsWith('::add-mask::') ? line : clean(line));
  };
  try {
    return await deployAsAsked(env, { ...outside, say });
  } catch (error) {
    // eslint-disable-next-line preserve-caught-error -- its cause would hold what is hidden here.
    throw new Error(clean(error instanceof Error ? error.message : String(error)));
  }
}

async function deployAsAsked(env: Env, outside: Outside): Promise<number> {
  const run = readRun(env);
  // A run that waited, or one that is run again, must not undo a newer one.
  if (env.GITHUB_SHA !== (await outside.tip())) {
    const kind = run.manual ? 'warning' : 'notice';
    const reason = 'main has moved on, and only its latest commit is deployed.';
    const again = run.manual ? ' Run the workflow again.' : '';
    outside.say(annotation(kind, 'Not deployed', `${reason}${again}`));
    return 0;
  }
  /** There is nothing to deploy to, which is as it should be only before the launch. */
  const nothing = async (kind: 'notice' | 'warning', reason: string) => {
    if (await outside.live()) {
      const failed = `The site is live and this run cannot deploy to it. ${reason}`;
      outside.say(annotation('error', 'Not deployed', failed));
      return 1;
    }
    outside.say(annotation(run.manual ? 'error' : kind, 'Not launched yet', reason));
    return run.manual ? 1 : 0;
  };
  if (!run.credentials) {
    // Without the account no one can tell for sure, so it is more than a notice.
    return nothing(
      'warning',
      'GitHub has no CLOUDFLARE_API_TOKEN or CLOUDFLARE_ACCOUNT_ID secret (docs/LAUNCH.md). ' +
        'If the site was launched, this run has not updated it.',
    );
  }

  const base = readBaseConfig('wrangler.jsonc');
  const worker = base.name ?? '';
  const database = base.d1_databases?.[0]?.database_name ?? '';
  const bucket = base.r2_buckets?.[0]?.bucket_name ?? '';
  const databaseId = async () =>
    readDatabaseId(await outside.wrangler(['d1', 'list', '--json']), database);

  const found: Found = {
    databaseId: await databaseId(),
    bucket: await outside.bucket(bucket),
    worker: await outside.worker(worker),
  };
  const decision = decide(found, run);
  if (decision.kind === 'not-launched') return nothing('notice', decision.reason);
  if (decision.kind === 'stop') {
    outside.say(annotation('error', 'Not deployed', decision.reason));
    return 1;
  }

  const migrations = base.d1_databases?.[0]?.migrations_dir ?? '';
  // With no Worker bound to it, nothing says yet whose this database is.
  if (found.databaseId !== null && !found.worker) {
    const id = found.databaseId;
    const contents = await readContents((sql) => outside.query(id, sql));
    if (!isOurDatabase(contents, readMigrations(migrations))) {
      const reason = `The database "${database}" holds something else. Nothing was changed.`;
      outside.say(annotation('error', 'Not deployed', reason));
      return 1;
    }
  }

  const taken = await domainsInTheWay(outside, worker);
  if (taken.length > 0) {
    outside.say(annotation('error', 'Not deployed', `${taken.join('; ')}. Nothing was changed.`));
    return 1;
  }

  const create = async (kind: string[], name: string) => {
    const args = [...kind, 'create', name, '--location', LOCATION, '--update-config=false'];
    await must(outside, args, true);
  };
  if (decision.create.database) await create(['d1'], database);
  if (decision.create.bucket) await create(['r2', 'bucket'], bucket);

  await outside.build();
  const id = await databaseId();
  if (id === null) throw new Error('The database that was just made is not in the list');
  outside.say(`::add-mask::${id}`);
  const config = await outside.writeConfig(JSON.stringify(deployConfig(base, id), null, 2));

  await must(outside, ['d1', 'migrations', 'apply', 'DB', '--remote', '--config', config]);
  await deploy(outside, config, run);
  return look(outside, run);
}

async function domainsInTheWay(outside: Outside, worker: string): Promise<string[]> {
  const attached = await outside.attachedDomains();
  const records = new Map(
    await Promise.all(SITE_HOSTS.map(async (host) => [host, await outside.records(host)] as const)),
  );
  return takenDomains(SITE_HOSTS, attached, worker, (host) => records.get(host) ?? []);
}

async function deploy(outside: Outside, config: string, { access }: Run): Promise<void> {
  // Provisioning off: wrangler would otherwise make what it finds missing.
  const args = [
    ...['deploy', '--config', config],
    ...['--experimental-provision=false', '--experimental-auto-create=false'],
  ];
  if (!access) {
    outside.say(
      annotation(
        'warning',
        'No login for the admin',
        'ACCESS_TEAM_DOMAIN or ACCESS_AUD is missing or malformed. The Worker keeps what it ' +
          'had: on a first launch the admin is closed to everyone.',
      ),
    );
    return must(outside, args);
  }
  const secrets = { ACCESS_TEAM_DOMAIN: access.teamDomain, ACCESS_AUD: access.audience };
  await outside.withSecretsFile(JSON.stringify(secrets), (file) =>
    must(outside, [...args, '--secrets-file', file]),
  );
}

async function look(outside: Outside, { firstLaunch, access }: Run): Promise<number> {
  if (firstLaunch) await outside.sleep(HEAD_START);
  const patience = firstLaunch ? FIRST_PATIENCE : PATIENCE;
  const { failures, warnings } = await outside.smoke(patience, access?.teamDomain ?? null);
  for (const warning of warnings) outside.say(annotation('warning', 'The admin', warning));
  if (failures.length === 0) {
    outside.say('The site answers as it should.');
    return 0;
  }
  for (const failed of failures) outside.say(annotation('error', 'Smoke test', failed));
  outside.say('The new version is live all the same. To roll back, see docs/LAUNCH.md.');
  return 1;
}
