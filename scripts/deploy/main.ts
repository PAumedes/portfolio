/** `node scripts/deploy/main.ts`, run by .github/workflows/deploy.yml: the deploy, wired up. */
import { writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { launch } from './launch.ts';
import { attachedDomains, records, runNode, withSecretsFile } from './outside.ts';
import { readRun } from './plan.ts';
import { smokeTest } from './smoke.ts';

const CONFIG = 'wrangler.deploy.json';
const REQUEST_TIMEOUT = 20_000;

const node = (args: readonly string[]) => runNode(args, process.env);

const say = (line: string) => {
  console.log(line.trimEnd());
};

try {
  process.exitCode = await launch(process.env, {
    wrangler: (args) => node(['node_modules/wrangler/bin/wrangler.js', ...args]),
    attachedDomains: () => {
      const { credentials } = readRun(process.env);
      // launch asks only once it has them.
      if (!credentials) throw new Error('No credentials');
      return attachedDomains(credentials);
    },
    records: (host) => records(host),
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
    smoke: (patience) =>
      smokeTest({
        get: (address) =>
          fetch(address, { redirect: 'manual', signal: AbortSignal.timeout(REQUEST_TIMEOUT) }),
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
