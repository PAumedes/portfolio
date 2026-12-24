import { describe, expect, it } from 'vitest';
import { parseArguments } from '../../scripts/sample/arguments';
import { errorOf, valueOf } from '../support/result';

describe('the arguments of npm run sample', () => {
  it('takes nothing, a folder, and where to keep the local data', () => {
    expect(valueOf(parseArguments([]))).toEqual({ folder: null, state: '.wrangler/state' });
    expect(valueOf(parseArguments(['--persist-to', 'elsewhere', 'mine']))).toEqual({
      folder: 'mine',
      state: 'elsewhere',
    });
  });

  it.each([['--remote'], ['--env'], ['--persist-to'], ['one', 'two']])(
    'refuses %j',
    (...args: string[]) => {
      expect(errorOf(parseArguments(args))).not.toBe('');
    },
  );

  it('refuses to reach Cloudflare, saying so', () => {
    expect(errorOf(parseArguments(['mine', '--remote']))).toContain('local');
  });
});
