/** What the deploy looks for after it, asked of the Worker itself. */
import { exports } from 'cloudflare:workers';
import { beforeEach, expect, it } from 'vitest';
import { smokeTest } from '../scripts/deploy/smoke.ts';
import { freshDatabase } from './support/database';

beforeEach(async () => {
  await freshDatabase();
});

it('passes the smoke test of the deploy, without an Access token', async () => {
  const get = (address: string) => exports.default.fetch(address, { redirect: 'manual' });

  expect(
    await smokeTest({ get, patience: 0, now: Date.now, sleep: () => Promise.resolve() }),
  ).toEqual([]);
});
