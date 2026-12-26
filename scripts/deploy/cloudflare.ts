/** What the answers about the account mean. No calls. An unreadable answer is never "missing". */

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
    // Its name is left out: the log is public, and says nothing of the owner's other projects.
    if (owner !== undefined) {
      const where = 'Workers & Pages shows which, under Domains & Routes';
      return [`${host} is a domain of another Worker in the account (${where})`];
    }
    return records(host).length > 0 ? [`${host} has a DNS record already`] : [];
  });
}
