/**
 * The browser tests run in shards across jobs, so nothing but ci.yml says that all of them run.
 * Read as text, as in workflow.test.ts.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Without the lines commented out, which run nothing. */
const workflow = readFileSync('.github/workflows/ci.yml', 'utf8').replace(/^\s*#.*\n/gm, '');
const config = readFileSync('playwright.config.ts', 'utf8');
/** The lines of one job. */
const job = (name: string) =>
  new RegExp(`^  ${name}:\\n((?: {4}.*\\n|\\n)+)`, 'm').exec(workflow)?.[1] ?? '';

const PROJECTS = [...config.matchAll(/\bname: '([\w-]+)'/g)].map((found) => found[1] ?? '');
/** What `npm run test:browser` runs is what a deploy waits for: the rest, it does not. */
const script =
  (JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> }).scripts[
    'test:browser'
  ] ?? '';
const GATING = [...script.matchAll(/--project[= ]([\w-]+)/g)].map((found) => found[1] ?? '');

const VERSION =
  (
    JSON.parse(readFileSync('package-lock.json', 'utf8')) as {
      packages: Record<string, { version: string } | undefined>;
    }
  ).packages['node_modules/@playwright/test']?.version ?? 'none';

const shards = (name: string) =>
  [...job(name).matchAll(/- \{ project: ([\w-]+), shard: (\d+), of: (\d+) \}/g)].map((found) => ({
    project: found[1] ?? '',
    shard: Number(found[2]),
    of: Number(found[3]),
  }));

describe.each([
  { gate: 'browser', projects: GATING },
  { gate: 'engines', projects: PROJECTS.filter((name) => !GATING.includes(name)) },
])('the shards of $gate', ({ gate, projects }) => {
  const matrix = shards(`${gate}-shards`);

  it('are of these projects and no other', () => {
    expect(projects.length).toBeGreaterThan(0);
    expect([...new Set(matrix.map(({ project }) => project))].sort()).toEqual(projects.sort());
  });

  it.each(projects)('run every shard of %s once', (project) => {
    const own = matrix.filter((one) => one.project === project);

    expect(own.map(({ of }) => of)).toEqual(own.map(() => own.length));
    expect(own.map(({ shard }) => shard)).toEqual(own.map((_, index) => index + 1));
  });

  it('run what the matrix says, each to its end, and keep their reports apart', () => {
    const lines = job(`${gate}-shards`);
    expect(lines).toContain(
      'npx playwright test --project=${{ matrix.project }} --shard=${{ matrix.shard }}/${{ matrix.of }} --no-deps\n',
    );
    expect(lines).toContain('fail-fast: false\n');
    expect(lines).toContain('name: playwright-report-${{ matrix.project }}-${{ matrix.shard }}\n');
    expect(lines).not.toContain('continue-on-error');
  });

  it('run in the image of Playwright, at the version the lock file installs', () => {
    const lines = job(`${gate}-shards`);
    // Its browsers are those of one version: another would not find them, or find old ones.
    expect(lines).toContain(`image: mcr.microsoft.com/playwright:v${VERSION}-noble\n`);
    expect(lines).not.toContain('playwright install');
    // As Playwright asks: shared memory for Chromium, and a home of root's own for Firefox.
    expect(lines).toContain('options: --ipc=host\n');
    expect(lines).toContain('HOME: /root\n');
    expect(lines).toContain('shell: bash\n');
  });

  it('leave out no shard and no step', () => {
    const lines = job(`${gate}-shards`);
    expect(lines).not.toMatch(/^\s*exclude:/m);
    // Of the steps, the reports of a failure alone have a condition.
    const conditions = [...lines.matchAll(/^ {6,}(?:- )?if: (.*)$/gm)].map((found) => found[1]);
    expect(conditions).toEqual(['failure()']);
  });

  it('pass as one only if every one of them passed', () => {
    const lines = job(gate);
    expect(lines).toContain(`needs: ${gate}-shards\n`);
    // Also after a failure or a cancellation: a skipped check would count as passed.
    expect(lines).toContain('always()');
    expect(lines).toContain(`if: needs.${gate}-shards.result != 'success'\n        run: exit 1\n`);
  });
});

describe('the workflow of CI', () => {
  it('leaves no project of Playwright out', () => {
    const run = [...shards('browser-shards'), ...shards('engines-shards')];

    expect(new Set(run.map(({ project }) => project))).toEqual(new Set(PROJECTS));
  });

  it('cancels a run that a newer push of its pull request replaces, and no other', () => {
    expect(workflow).toContain(
      "concurrency:\n  group: ci-${{ github.event.pull_request.number || github.run_id }}\n  cancel-in-progress: ${{ github.event_name == 'pull_request' }}\n",
    );
  });
});
