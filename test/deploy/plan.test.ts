import { describe, expect, it } from 'vitest';
import { decide, readRun, type Found } from '../../scripts/deploy/plan.ts';

const SECRETS = {
  CLOUDFLARE_API_TOKEN: 'invented-token',
  CLOUDFLARE_ACCOUNT_ID: 'invented-account',
  ACCESS_TEAM_DOMAIN: 'https://invented-team.cloudflareaccess.com',
  ACCESS_AUD: 'ab'.repeat(32),
};

describe('what a run is asked to do', () => {
  it('reads who it is, the login of the admin and how it was started', () => {
    const run = readRun({
      ...SECRETS,
      GITHUB_EVENT_NAME: 'workflow_dispatch',
      FIRST_LAUNCH: 'true',
    });

    expect(run).toEqual({
      credentials: { token: 'invented-token', accountId: 'invented-account' },
      access: {
        teamDomain: SECRETS.ACCESS_TEAM_DOMAIN,
        audience: SECRETS.ACCESS_AUD,
      },
      manual: true,
      firstLaunch: true,
    });
  });

  it.each([
    ['a push', 'push', 'true'],
    ['a manual run with the box not ticked', 'workflow_dispatch', 'false'],
  ])('is never a first launch for %s', (_, event, box) => {
    expect(readRun({ GITHUB_EVENT_NAME: event, FIRST_LAUNCH: box }).firstLaunch).toBe(false);
  });

  it.each(['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'])('has no one without %s', (name) => {
    expect(readRun({ ...SECRETS, [name]: '' }).credentials).toBeNull();
  });

  it.each([
    ['ACCESS_AUD', ''],
    ['ACCESS_AUD', 'short'],
    ['ACCESS_TEAM_DOMAIN', 'invented-team.cloudflareaccess.com'],
    ['ACCESS_TEAM_DOMAIN', 'https://invented-team.cloudflareaccess.com/'],
    ['ACCESS_TEAM_DOMAIN', 'http://127.0.0.1:9000'],
  ])('has no login when %s is "%s"', (name, value) => {
    expect(readRun({ ...SECRETS, [name]: value }).access).toBeNull();
  });
});

describe('what is done with what is found', () => {
  const found = (database: boolean, bucket: Found['bucket']): Found => ({
    databaseId: database ? 'invented-id' : null,
    bucket,
    worker: null,
  });
  const PUSH = { manual: false, firstLaunch: false };
  const RUN = { manual: true, firstLaunch: false };
  const FIRST = { manual: true, firstLaunch: true };

  it.each([PUSH, RUN, FIRST])('deploys when both are there (%o)', (run) => {
    expect(decide(found(true, 'present'), run)).toEqual({
      kind: 'deploy',
      create: { database: false, bucket: false },
    });
  });

  it('makes both on a first launch, and only then', () => {
    expect(decide(found(false, 'missing'), FIRST)).toEqual({
      kind: 'deploy',
      create: { database: true, bucket: true },
    });
    expect(decide(found(false, 'missing'), PUSH)).toMatchObject({ kind: 'not-launched' });
    expect(decide(found(false, 'missing'), RUN)).toMatchObject({ kind: 'not-launched' });
  });

  it('goes on with a first launch that stopped after the database', () => {
    expect(decide(found(true, 'missing'), FIRST)).toEqual({
      kind: 'deploy',
      create: { database: false, bucket: true },
    });
    expect(decide(found(true, 'missing'), PUSH)).toMatchObject({ kind: 'stop' });
  });

  it.each([PUSH, RUN, FIRST])(
    'never puts an empty database beside the photos of a lost one (%o)',
    (run) => {
      expect(decide(found(false, 'present'), run)).toMatchObject({
        kind: 'stop',
        reason: expect.stringContaining('database') as string,
      });
    },
  );

  it.each([
    ['another database', true, { databaseId: 'not-ours' }],
    ['no database', true, { databaseId: null }],
    ['a database, where ours is not there', false, { databaseId: 'not-ours' }],
    ['no database, where ours is not there', false, { databaseId: null }],
  ])('leaves alone a Worker of our name that uses %s', (_, database, worker) => {
    for (const run of [PUSH, RUN, FIRST]) {
      expect(decide({ ...found(database, 'missing'), worker }, run)).toMatchObject({
        kind: 'stop',
        reason: expect.stringContaining('Nothing was changed') as string,
      });
    }
  });

  it('deploys over the Worker that uses our database', () => {
    const ours = { ...found(true, 'present'), worker: { databaseId: 'invented-id' } };

    expect(decide(ours, PUSH)).toMatchObject({ kind: 'deploy' });
  });

  it('asks for R2 to be turned on before it makes anything', () => {
    expect(decide(found(false, 'unavailable'), FIRST)).toMatchObject({
      kind: 'stop',
      reason: expect.stringContaining('R2') as string,
    });
    expect(decide(found(false, 'unavailable'), PUSH)).toMatchObject({ kind: 'not-launched' });
    expect(decide(found(true, 'unavailable'), FIRST)).toMatchObject({ kind: 'stop' });
    // Once there is a database, the site was launched: a push that cannot reach R2 fails.
    expect(decide(found(true, 'unavailable'), PUSH)).toMatchObject({ kind: 'stop' });
  });
});
