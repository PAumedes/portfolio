/** `node scripts/deploy/main.ts`, run by .github/workflows/deploy.yml: the deploy, wired up. */
import { writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { launch } from './launch.ts';
import {
  attachedDomains,
  bucketNamed,
  queryDatabase,
  records,
  runNode,
  siteIsLive,
  tipOfMain,
  withSecretsFile,
  workerAt,
} from './outside.ts';
import { readRun } from './plan.ts';
import { smokeTest } from './smoke.ts';

const CONFIG = 'wrangler.deploy.json';
const REQUEST_TIMEOUT = 20_000;

const node = (args: readonly string[]) => runNode(args, process.env);

const say = (line: string) => {
  console.log(line.trimEnd());
};

/** launch asks about the account only once it has them. */
function credentials() {
  const found = readRun(process.env).credentials;
  if (!found) throw new Error('No credentials');
  return found;
}

try {
  process.exitCode = await launch(process.env, {
    wrangler: (args) => node(['node_modules/wrangler/bin/wrangler.js', ...args]),
    attachedDomains: () => attachedDomains(credentials()),
    worker: (name) => workerAt(credentials(), name),
    bucket: (name) => bucketNamed(credentials(), name),
    query: (id, sql) => queryDatabase(credentials(), id, sql),
    records: (host) => records(host),
    tip: () => tipOfMain(),
    live: () => siteIsLive(),
    build: async () => {
      const built = await node(['scripts/build-client.ts']);
      if (!built.ok) throw new Error(`The build failed. ${built.stderr}`);
    },
    writeConfig: async (content) => {
      await writeFile(CONFIG, content);
      return CONFIG;
    },
    withSecretsFile,
    sleep: (ms) => sleep(ms),
    smoke: (patience, team) =>
      smokeTest({
        get: (address) =>
          fetch(address, { redirect: 'manual', signal: AbortSignal.timeout(REQUEST_TIMEOUT) }),
        team,
        patience,
        now: Date.now,
        sleep: (ms) => sleep(ms),
      }),
    say,
  });
} catch (error) {
  say(`::error title=Deploy failed::${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
