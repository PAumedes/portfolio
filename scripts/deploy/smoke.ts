/**
 * Looks at the site after a deploy, over HTTPS as a visitor would. What it reports says the path
 * and what came of it, never where a redirect leads, as that names the Access team.
 */
import { SITE_HOSTS, SITE_ORIGIN } from '../../src/web/canonical-address.ts';

export interface SmokeTest {
  /** Fetches without following redirects. */
  readonly get: (address: string) => Promise<Response>;
  /** The team domain of Access, when GitHub has the login configured. */
  readonly team: string | null;
  /** How long to wait for all to be right, as a new certificate takes minutes. */
  readonly patience: number;
  readonly now: () => number;
  readonly sleep: (ms: number) => Promise<void>;
}

export interface Looked {
  readonly failures: string[];
  /** What passes and still wants attention. */
  readonly warnings: string[];
}

/** Null when the answer is right, or else what is wrong with it, or worth a warning. */
type Verdict = string | { readonly warning: string } | null;
type Judge = (response: Response) => Verdict | Promise<Verdict>;

interface Check {
  readonly address: string;
  readonly judge: Judge;
}

const BETWEEN_TRIES = 10_000;

const status =
  (...wanted: number[]): Judge =>
  (response) =>
    wanted.includes(response.status) ? null : `got ${response.status}`;

const healthy: Judge = async (response) => {
  if (response.status !== 200) return `got ${response.status}`;
  const body: unknown = await response.json();
  const ok = typeof body === 'object' && body !== null && 'status' in body && body.status === 'ok';
  return ok ? null : 'the database does not answer';
};

const hasPolicy = (response: Response) =>
  (response.headers.get('content-security-policy') ?? '').includes("default-src 'none'");

const page: Judge = (response) => {
  if (response.status !== 200) return `got ${response.status}`;
  return hasPolicy(response) ? null : 'no policy of the site';
};

const NO_APPLICATION =
  'the Worker itself refused it: the Access application is missing or does not cover this path ' +
  '(docs/LAUNCH.md, step 2)';

/** Where Access asks who is there; of any team while ours is not known. */
function isLogin(location: string, team: string | null): boolean {
  const { protocol, hostname, origin, pathname } = new URL(location, SITE_ORIGIN);
  const teams = team
    ? origin === new URL(team).origin
    : protocol === 'https:' && hostname.endsWith('.cloudflareaccess.com');
  return teams && pathname.startsWith('/cdn-cgi/access/login');
}

/** Sent to the login of Access, or refused. Never the admin, and never a page that is not there. */
const closed =
  (team: string | null): Judge =>
  (response) => {
    if (response.status === 403) {
      if (!team) return null;
      const ours = hasPolicy(response) && response.headers.get('x-robots-tag') === 'noindex';
      return ours ? { warning: NO_APPLICATION } : 'refused, but not by the site or its login';
    }
    const location = response.headers.get('location');
    const sent = response.status >= 300 && response.status < 400;
    if (sent && location && isLogin(location, team)) return null;
    return `got ${response.status}, neither refused nor sent to the login`;
  };

const movedTo =
  (address: string): Judge =>
  (response) => {
    if (response.status !== 301) return `got ${response.status}`;
    return response.headers.get('location') === address ? null : 'leads elsewhere';
  };

function checks(team: string | null): Check[] {
  const at = (path: string, judge: Judge) => ({ address: `${SITE_ORIGIN}${path}`, judge });
  const [site = '', ...others] = SITE_HOSTS;
  const moved = '/work?from=smoke';
  const elsewhere = [`http://${site}`, ...others.map((host) => `https://${host}`)];
  return [
    at('/health', healthy),
    at('/', page),
    at('/en/', page),
    at('/admin', closed(team)),
    at('/admin/series/new', closed(team)),
    at('/masters/x', status(404)),
    ...elsewhere.map((origin) => ({
      address: `${origin}${moved}`,
      judge: movedTo(`${SITE_ORIGIN}${moved}`),
    })),
  ];
}

/** What of a failed request says why: the code of its cause, where there is one. */
function reason(error: unknown): string {
  const cause =
    error instanceof Error ? (error.cause as { code?: unknown } | undefined) : undefined;
  return typeof cause?.code === 'string' ? cause.code : String(error);
}

async function verdict(get: SmokeTest['get'], { address, judge }: Check): Promise<Verdict> {
  try {
    const found = await judge(await get(address));
    if (found === null) return null;
    return typeof found === 'string'
      ? `${address}: ${found}`
      : { warning: `${address}: ${found.warning}` };
  } catch (error) {
    return `${address}: ${reason(error)}`;
  }
}

/** Tries until every check passes or patience ends, and returns what still fails. */
export async function smokeTest({ get, team, patience, now, sleep }: SmokeTest): Promise<Looked> {
  const until = now() + patience;
  const warnings: string[] = [];
  let left = checks(team);
  for (;;) {
    const found = await Promise.all(left.map((check) => verdict(get, check)));
    warnings.push(...found.flatMap((one) => (one && typeof one === 'object' ? one.warning : [])));
    const failures = found.filter((one) => typeof one === 'string');
    left = left.filter((_, index) => typeof found[index] === 'string');
    if (left.length === 0 || now() >= until) return { failures, warnings };
    await sleep(BETWEEN_TRIES);
  }
}
