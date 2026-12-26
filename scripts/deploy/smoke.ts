/**
 * Looks at the site after a deploy, over HTTPS as a visitor would. What it reports says the path
 * and what came of it, never where a redirect leads, as that names the Access team.
 */
import { SITE_HOSTS, SITE_ORIGIN } from '../../src/web/canonical-address.ts';

export interface SmokeTest {
  /** Fetches without following redirects. */
  readonly get: (address: string) => Promise<Response>;
  /** How long to wait for all to be right, as a new certificate takes minutes. */
  readonly patience: number;
  readonly now: () => number;
  readonly sleep: (ms: number) => Promise<void>;
}

/** Null when the answer is right, or else what is wrong with it. */
type Judge = (response: Response) => string | null | Promise<string | null>;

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

const page: Judge = (response) => {
  if (response.status !== 200) return `got ${response.status}`;
  const policy = response.headers.get('content-security-policy') ?? '';
  return policy.includes("default-src 'none'") ? null : 'no policy of the site';
};

/** Refused, or sent to the login of Access. Never the admin itself. */
const closed: Judge = (response) => {
  if (response.status === 401 || response.status === 403) return null;
  const location = response.headers.get('location');
  const login = location && /\.cloudflareaccess\.com$|^\/cdn-cgi\/access\//;
  if (login && response.status >= 300 && response.status < 400) {
    const { hostname, pathname } = new URL(location, SITE_ORIGIN);
    if (login.test(hostname) || login.test(pathname)) return null;
  }
  return `got ${response.status}, neither refused nor sent to the login`;
};

const movedTo =
  (address: string): Judge =>
  (response) => {
    if (response.status !== 301) return `got ${response.status}`;
    return response.headers.get('location') === address ? null : 'leads elsewhere';
  };

function checks(): Check[] {
  const at = (path: string, judge: Judge) => ({ address: `${SITE_ORIGIN}${path}`, judge });
  const [site = '', ...others] = SITE_HOSTS;
  const moved = '/work?from=smoke';
  const elsewhere = [`http://${site}`, ...others.map((host) => `https://${host}`)];
  return [
    at('/health', healthy),
    at('/', page),
    at('/en/', page),
    at('/admin', closed),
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

async function failure(get: SmokeTest['get'], { address, judge }: Check): Promise<string | null> {
  try {
    const wrong = await judge(await get(address));
    return wrong && `${address}: ${wrong}`;
  } catch (error) {
    return `${address}: ${reason(error)}`;
  }
}

/** Tries until every check passes or patience ends, and returns what still fails. */
export async function smokeTest({ get, patience, now, sleep }: SmokeTest): Promise<string[]> {
  const until = now() + patience;
  let left = checks();
  for (;;) {
    const failures = await Promise.all(left.map((check) => failure(get, check)));
    left = left.filter((_, index) => failures[index] !== null);
    if (left.length === 0 || now() >= until) return failures.flatMap((one) => one ?? []);
    await sleep(BETWEEN_TRIES);
  }
}
