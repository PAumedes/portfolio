/** The calls to what is outside the repository, other than wrangler's. */
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SITE_ORIGIN } from '../../src/web/canonical-address.ts';
import type { Answer, AttachedDomain } from './cloudflare.ts';
import type { Found, Run } from './plan.ts';

/** Runs a script with Node and gives back what it said, whether it failed or not. */
export const runNode = (args: readonly string[], env: NodeJS.ProcessEnv): Promise<Answer> =>
  new Promise((resolve) => {
    const options = { env: { ...env, ...QUIET }, maxBuffer: 16 * 1024 * 1024 };
    execFile(process.execPath, args, options, (error, stdout, stderr) => {
      resolve({ ok: !error, stdout, stderr });
    });
  });

/** wrangler asks nothing and sends nothing of its own. */
const QUIET = { CI: 'true', WRANGLER_HIDE_BANNER: 'true', WRANGLER_SEND_METRICS: 'false' };

/** The variable wrangler reads too, where it is set. */
const API = process.env.CLOUDFLARE_API_BASE_URL ?? 'https://api.cloudflare.com/client/v4';
/** Asked over HTTPS, so that the runner's own resolver remembers nothing. */
const DNS = 'https://cloudflare-dns.com/dns-query';
const LIVE_TIMEOUT = 20_000;
const NO_SUCH_NAME = 3;
/** A, CNAME and AAAA. */
const ADDRESS_TYPES: readonly number[] = [1, 5, 28];

export async function attachedDomains(
  { token, accountId }: NonNullable<Run['credentials']>,
  get: typeof fetch = fetch,
): Promise<AttachedDomain[]> {
  const response = await get(`${API}/accounts/${accountId}/workers/domains`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error(`Could not list the domains of the Workers: ${response.status}`);
  }
  return ((await response.json()) as { result: AttachedDomain[] }).result;
}

/** The codes of the API for a Worker that is not there. */
const NO_WORKER: readonly number[] = [10007, 10090];

/** What of an answer of the API these scripts read. */
interface Envelope {
  readonly success?: boolean;
  readonly errors?: readonly { readonly code?: number }[];
  readonly result?: unknown;
}

async function ask(
  { token, accountId }: NonNullable<Run['credentials']>,
  path: string,
  get: typeof fetch,
  init: RequestInit = {},
) {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const response = await get(`${API}/accounts/${accountId}${path}`, { ...init, headers });
  const body = (await response.json().catch(() => ({}))) as Envelope;
  return {
    status: response.status,
    ok: response.ok && body.success === true,
    codes: (body.errors ?? []).map((error) => error.code),
    result: body.result,
  };
}

interface Binding {
  readonly type: string;
  readonly name: string;
  readonly id?: string;
}

/** The Worker of this name: null if there is none, or else the database it has as `DB`. */
export async function workerAt(
  credentials: NonNullable<Run['credentials']>,
  name: string,
  get: typeof fetch = fetch,
): Promise<Found['worker']> {
  const answer = await ask(credentials, `/workers/scripts/${name}/settings`, get);
  if (answer.status === 404 && answer.codes.some((code) => NO_WORKER.includes(code ?? 0))) {
    return null;
  }
  const { bindings } = (answer.ok ? answer.result : {}) as { bindings?: readonly Binding[] };
  if (!bindings) {
    throw new Error(
      `Could not read the settings of the Worker "${name}" (${answer.status}). Nothing was changed.`,
    );
  }
  const database = bindings.find((one) => one.type === 'd1' && one.name === 'DB');
  return { databaseId: database?.id ?? null };
}

const NO_BUCKET = 10006;
const R2_OFF = 10042;

/** Asked by name: a list of buckets has one page. */
export async function bucketNamed(
  credentials: NonNullable<Run['credentials']>,
  name: string,
  get: typeof fetch = fetch,
): Promise<Found['bucket']> {
  const answer = await ask(credentials, `/r2/buckets/${name}`, get);
  if (answer.ok) return 'present';
  if (answer.codes.includes(R2_OFF)) return 'unavailable';
  if (answer.codes.includes(NO_BUCKET)) return 'missing';
  throw new Error(
    `Could not tell whether the photo store is there (${answer.status}). Nothing was changed.`,
  );
}

/** The rows that a statement finds in a database. */
export async function queryDatabase(
  credentials: NonNullable<Run['credentials']>,
  databaseId: string,
  sql: string,
  get: typeof fetch = fetch,
): Promise<unknown[]> {
  const answer = await ask(credentials, `/d1/database/${databaseId}/query`, get, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sql }),
  });
  const [first] = (answer.ok ? answer.result : []) as { results: unknown[] }[];
  if (!first) {
    throw new Error(`Could not read the database (${answer.status}). Nothing was changed.`);
  }
  return first.results;
}

export async function records(host: string, get: typeof fetch = fetch): Promise<string[]> {
  const ask = async (type: string) => {
    const response = await get(`${DNS}?name=${host}&type=${type}`, {
      headers: { Accept: 'application/dns-json' },
    });
    const answer = response.ok
      ? ((await response.json()) as {
          Status: number;
          Answer?: { type: number; data: string }[];
        })
      : null;
    if (!answer || (answer.Status !== 0 && answer.Status !== NO_SUCH_NAME)) {
      throw new Error(`Could not look up ${host} in DNS`);
    }
    return (answer.Answer ?? [])
      .filter((record) => ADDRESS_TYPES.includes(record.type))
      .map((record) => record.data);
  };
  const found = await Promise.all(['A', 'AAAA', 'CNAME'].map(ask));
  return [...new Set(found.flat())];
}

/** Whether this site, rather than anything else, already answers on its own address. */
export async function siteIsLive(get: typeof fetch = fetch): Promise<boolean> {
  try {
    const response = await get(`${SITE_ORIGIN}/health`, {
      signal: AbortSignal.timeout(LIVE_TIMEOUT),
    });
    const policy = response.headers.get('content-security-policy') ?? '';
    const body = (await response.json()) as { status?: unknown };
    return (
      policy.includes("default-src 'none'") &&
      (body.status === 'ok' || body.status === 'unavailable')
    );
  } catch {
    return false;
  }
}

/** The commit that `main` is at now, asked of the remote of the checkout in `folder`. */
export const tipOfMain = (folder = '.'): Promise<string> =>
  new Promise((resolve, reject) => {
    const args = ['-C', folder, 'ls-remote', 'origin', 'refs/heads/main'];
    execFile('git', args, (error, stdout) => {
      const [tip] = stdout.split(/\s/);
      if (!error && tip) resolve(tip);
      else reject(new Error('Could not ask for the tip of main. Nothing was changed.'));
    });
  });

export async function withSecretsFile<T>(
  content: string,
  use: (path: string) => Promise<T>,
): Promise<T> {
  const folder = await mkdtemp(join(tmpdir(), 'deploy-'));
  try {
    const path = join(folder, 'secrets.json');
    await writeFile(path, content, { mode: 0o600 });
    return await use(path);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
