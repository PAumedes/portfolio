/** What the answers about the account mean. No calls. An unreadable answer is never "missing". */
import { stripVTControlCharacters } from 'node:util';
import type { Found } from './plan.ts';

export interface Answer {
  readonly ok: boolean;
  readonly stdout: string;
  readonly stderr: string;
}

export interface AttachedDomain {
  readonly hostname: string;
  /** The Worker that answers on it. */
  readonly service: string;
}

const R2_OFF = 'code: 10042';

function listed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The id of the database of this name, from `wrangler d1 list --json`; null if there is none. */
export function readDatabaseId({ ok, stdout, stderr }: Answer, name: string): string | null {
  const list = ok ? listed(stdout) : null;
  if (!Array.isArray(list)) {
    throw new Error(`Could not tell whether the database is there. ${stderr}`);
  }
  const found = (list as { uuid: string; name: string }[]).find((one) => one.name === name);
  return found?.uuid ?? null;
}

/** Whether the bucket of this name is there, from `wrangler r2 bucket list`, which has no JSON. */
export function readBucket({ ok, stdout, stderr }: Answer, name: string): Found['bucket'] {
  if (!ok && `${stdout}${stderr}`.includes(R2_OFF)) return 'unavailable';
  if (!ok || !stdout.includes('Listing buckets')) {
    throw new Error(`Could not tell whether the photo store is there. ${stderr}`);
  }
  // Colours, where the output has them.
  const plain = stripVTControlCharacters(stdout);
  const names = [...plain.matchAll(/^name:\s+(\S+)\s*$/gm)].map(([, found]) => found);
  return names.includes(name) ? 'present' : 'missing';
}

/**
 * Why the deploy must not take each of these names. Without a terminal wrangler replaces the DNS
 * records and takes domains from other Workers without asking, so this asks first.
 */
export function takenDomains(
  hosts: readonly string[],
  attached: readonly AttachedDomain[],
  worker: string,
  records: (host: string) => readonly string[],
): string[] {
  return hosts.flatMap((host) => {
    const owner = attached.find((one) => one.hostname === host)?.service;
    if (owner === worker) return [];
    if (owner !== undefined) return [`${host} is a domain of the Worker "${owner}"`];
    return records(host).length > 0 ? [`${host} has a DNS record already`] : [];
  });
}
