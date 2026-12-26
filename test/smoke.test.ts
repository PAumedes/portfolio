/** What the deploy looks for after it, asked of the Worker itself. */
import { exports } from 'cloudflare:workers';
import { beforeEach, expect, it } from 'vitest';
import { smokeTest } from '../scripts/deploy/smoke.ts';
import { freshDatabase } from './support/database';

beforeEach(async () => {
  await freshDatabase();
});

const look = (team: string | null) => {
  const get = (address: string) => exports.default.fetch(address, { redirect: 'manual' });
  return smokeTest({ get, team, patience: 0, now: Date.now, sleep: () => Promise.resolve() });
};

it('passes the smoke test of the deploy, without an Access token', async () => {
  expect(await look(null)).toEqual({ failures: [], warnings: [] });
});

it('is warned of where no Access application stands before the admin', async () => {
  const { failures, warnings } = await look('https://invented-team.cloudflareaccess.com');

  expect(failures).toEqual([]);
  expect(warnings).toHaveLength(2);
});
