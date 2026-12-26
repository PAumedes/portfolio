/** What a run of the deploy does, from what it was given and what it finds. No calls. */
import { accessSettings, type AccessSettings } from '../../src/admin/access.ts';

export interface Run {
  /** Null while GitHub has no token or account to deploy with. */
  readonly credentials: { readonly token: string; readonly accountId: string } | null;
  /** Null unless both settings of Access are well formed. */
  readonly access: AccessSettings | null;
  /** Started by hand, rather than by a push. */
  readonly manual: boolean;
  /** The box that allows the database and the photo store to be made. */
  readonly firstLaunch: boolean;
}

export function readRun(env: Readonly<Record<string, string | undefined>>): Run {
  const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: accountId } = env;
  const manual = env.GITHUB_EVENT_NAME === 'workflow_dispatch';
  const access = accessSettings(env);
  return {
    credentials: token && accountId ? { token, accountId } : null,
    // The Worker also takes a stand-in on this machine, which is no use online.
    access: access?.teamDomain.startsWith('https://') ? access : null,
    manual,
    firstLaunch: manual && env.FIRST_LAUNCH === 'true',
  };
}

export interface Found {
  readonly databaseId: string | null;
  /** `unavailable` while R2 is not turned on for the account. */
  readonly bucket: 'present' | 'missing' | 'unavailable';
  /** The Worker that already has our name, with the database it uses; null if there is none. */
  readonly worker: { readonly databaseId: string | null } | null;
}

export type Decision =
  | {
      readonly kind: 'deploy';
      readonly create: { readonly database: boolean; readonly bucket: boolean };
    }
  /** Nothing is wrong: the site has not been launched. */
  | { readonly kind: 'not-launched'; readonly reason: string }
  | { readonly kind: 'stop'; readonly reason: string };

const TICK = 'Run the Deploy workflow by hand with "First launch" ticked (docs/LAUNCH.md).';

/**
 * A missing database or store is made on a first launch alone, the database first, so that a
 * launch that stopped halfway can go on. A store without a database is what is left when a
 * database is lost: nothing is made beside it, as the daily sweep would take its photos for
 * files that no one uses.
 */
export function decide(
  { databaseId, bucket, worker }: Found,
  run: Pick<Run, 'firstLaunch'>,
): Decision {
  const database = databaseId !== null;
  const stop = (reason: string): Decision => ({ kind: 'stop', reason });

  // wrangler replaces a Worker of the same name without asking, whosever it is.
  if (worker && (!database || worker.databaseId !== databaseId)) {
    return stop(
      "A Worker with this site's name is in the account and it does not use the site's " +
        'database. Nothing was changed. If the site was launched before, restore its database.',
    );
  }
  if (bucket === 'unavailable') {
    const reason = `R2 is not turned on for this account (docs/LAUNCH.md, step 1). ${TICK}`;
    return database || run.firstLaunch ? stop(reason) : { kind: 'not-launched', reason };
  }
  if (!database && bucket === 'present') {
    return stop(
      'The photo store is there and the database is not. If the site was launched before, ' +
        'restore the database. If the store was made by hand and is empty, delete it.',
    );
  }
  if (!database) {
    return run.firstLaunch
      ? { kind: 'deploy', create: { database: true, bucket: true } }
      : { kind: 'not-launched', reason: `There is no database yet. ${TICK}` };
  }
  if (bucket === 'missing') {
    return run.firstLaunch
      ? { kind: 'deploy', create: { database: false, bucket: true } }
      : stop(`The database is there and the photo store is not. ${TICK}`);
  }
  return { kind: 'deploy', create: { database: false, bucket: false } };
}
