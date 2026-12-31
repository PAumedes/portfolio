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
case "$(basename "$0") $*" in
  tee*) kind=wait; cat >/dev/null ;;
  pkill*) kind=kill ;;
  apt-get*) kind=repair ;;
  dpkg*) kind=dpkg ;;
  *install-deps*) kind=deps ;;
  *) kind=download ;;
esac
echo "$kind $*" >> "$FOLDER/calls"
plan="$FOLDER/$kind"
[ -f "$plan" ] || exit 0
next=$(head -n 1 "$plan")
sed -i 1d "$plan"
case "$next" in stall) sleep 30 ;; slow) sleep 2 ;; fail) exit 1 ;; esac
`;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'install-'));
  for (const name of ['sudo', 'npx', 'node', 'dpkg', 'apt-get', 'pkill', 'tee']) {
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
      INSTALL_FIRST_LIMIT: '1s',
      INSTALL_SECOND_LIMIT: '4s',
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
    expect(calls).toEqual(['wait', 'deps', 'download']);
    // apt waits for whoever holds its lock, rather than failing at once.
    expect(lines[0]).toContain('/etc/apt/apt.conf.d/');
    expect(lines[1]).toContain('install-deps chromium');
    expect(lines[2]).toContain('install --only-shell chromium');
  });

  it.each(['stall', 'fail'])('tries the system packages again after a %s', (what) => {
    const { status, calls } = install({ deps: [what] });

    expect(status).toBe(0);
    // What still holds a lock is ended, and what was stopped halfway is finished, first.
    expect(calls).toEqual(['wait', 'deps', 'kill', 'dpkg', 'repair', 'deps', 'download']);
  });

  it.each(['stall', 'fail'])('tries the download again after a %s', (what) => {
    const { status, calls } = install({ download: [what] });

    expect(status).toBe(0);
    expect(calls).toEqual(['wait', 'deps', 'download', 'download']);
  });

  it('goes on to the second try when the repair fails too', () => {
    const { status } = install({ deps: ['fail'], dpkg: ['fail'], repair: ['fail'] });

    expect(status).toBe(0);
  });

  it.each(['deps', 'download'])('gives the second try of the %s longer', (kind) => {
    expect(install({ [kind]: ['stall', 'slow'] }).status).toBe(0);
  });

  it('limits the first try to 75 seconds and the second to 180', () => {
    const script = readFileSync('scripts/ci/install-browser.sh', 'utf8');

    expect(script).toContain('first=${INSTALL_FIRST_LIMIT:-75s}\n');
    expect(script).toContain('second=${INSTALL_SECOND_LIMIT:-180s}\n');
  });

  it.each(['deps', 'download'])('fails when the %s stalls or fails twice', (kind) => {
    const { status } = install({ [kind]: ['stall', 'fail'] });

    expect(status).not.toBe(0);
  });
});
