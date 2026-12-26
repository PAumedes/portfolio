/** What of the deploy only the workflow can do. Read as text: there is no YAML reader here. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const workflow = readFileSync('.github/workflows/deploy.yml', 'utf8');
/** The lines of one job. */
const job = (name: string) =>
  new RegExp(`^  ${name}:\\n((?:    .*\\n|\\n)+)`, 'm').exec(workflow)?.[1] ?? '';

describe('the workflow of the deploy', () => {
  it('runs one deploy at a time, and cancels none that waits', () => {
    expect(job('deploy')).toContain('group: deploy\n      cancel-in-progress: false\n');
    // Without it a push that waits takes the place of a run started by hand.
    expect(job('deploy')).toContain('queue: max\n');
  });

  it('says that another branch is not deployed, and fails', () => {
    expect(job('other-branch')).toContain(
      "if: github.event_name == 'workflow_dispatch' && github.ref != 'refs/heads/main'",
    );
    expect(job('other-branch')).toContain('::error title=Not deployed::');
    expect(job('other-branch')).toContain('exit 1');
    expect(job('other-branch')).not.toContain('secrets.');
    expect(job('deploy')).toContain("if: github.ref == 'refs/heads/main'");
  });
});
