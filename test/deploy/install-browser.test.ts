/**
 * scripts/ci/install-browser.sh, run for real with stand-ins for `sudo`, `npx` and `dpkg`, which
 * note how they were called and stall or fail when told to.
 */
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

let folder = '';

/** Each call takes the next word of the plan for its kind: ok when there is none. */
const STAND_IN = `#!/usr/bin/env bash
if [ "$(basename "$0")" = sudo ]; then exec "$@"; fi
case "$*" in *install-deps*) kind=deps ;; *dpkg* | *--configure*) kind=dpkg ;; *) kind=download ;; esac
echo "$kind $*" >> "$FOLDER/calls"
plan="$FOLDER/$kind"
[ -f "$plan" ] || exit 0
next=$(head -n 1 "$plan")
sed -i 1d "$plan"
case "$next" in stall) sleep 30 ;; fail) exit 1 ;; esac
`;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'install-'));
  for (const name of ['sudo', 'npx', 'node', 'dpkg']) {
    writeFileSync(join(folder, name), STAND_IN);
    chmodSync(join(folder, name), 0o755);
  }
});
afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

function install(plans: Record<string, string[]>, args = ['--only-shell', 'chromium']) {
  for (const [kind, plan] of Object.entries(plans)) {
    writeFileSync(join(folder, kind), `${plan.join('\n')}\n`);
  }
  const { status } = spawnSync('bash', ['scripts/ci/install-browser.sh', ...args], {
    env: {
      PATH: `${folder}:${process.env.PATH ?? ''}`,
      FOLDER: folder,
      INSTALL_LIMIT: '1s',
    },
    timeout: 20_000,
  });
  const calls = readFileSync(join(folder, 'calls'), 'utf8').trim().split('\n');
  return { status, calls: calls.map((line) => line.split(' ')[0]), lines: calls };
}

describe('installing a browser in CI', () => {
  it('installs what the system needs, then the browser, once each', () => {
    const { status, calls, lines } = install({});

    expect(status).toBe(0);
    expect(calls).toEqual(['deps', 'download']);
    expect(lines[0]).toContain('install-deps chromium');
    expect(lines[1]).toContain('install --only-shell chromium');
  });

  it.each(['stall', 'fail'])('tries the system packages again after a %s', (what) => {
    const { status, calls } = install({ deps: [what] });

    expect(status).toBe(0);
    // What was stopped halfway is finished before the second try.
    expect(calls).toEqual(['deps', 'dpkg', 'deps', 'download']);
  });

  it.each(['stall', 'fail'])('tries the download again after a %s', (what) => {
    const { status, calls } = install({ download: [what] });

    expect(status).toBe(0);
    expect(calls).toEqual(['deps', 'download', 'download']);
  });

  it.each(['deps', 'download'])('fails when the %s stalls or fails twice', (kind) => {
    const { status } = install({ [kind]: ['stall', 'fail'] });

    expect(status).not.toBe(0);
  });
});
