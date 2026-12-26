/** The calls to what is outside the repository, other than wrangler's. */
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Answer, AttachedDomain } from './cloudflare.ts';
import type { Run } from './plan.ts';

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
