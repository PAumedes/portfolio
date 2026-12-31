import { describe, expect, it } from 'vitest';
import { parseArguments } from '../../scripts/sample/arguments';
import { errorOf, valueOf } from '../support/result';

describe('the arguments of npm run sample', () => {
  it('takes nothing, a folder, where to keep the local data and which series opens', () => {
    expect(valueOf(parseArguments([]))).toEqual({
      folder: null,
      state: '.wrangler/state',
      first: null,
      copies: [],
    });
    expect(
      valueOf(parseArguments(['--persist-to', 'elsewhere', 'mine', '--first', 'gloss'])),
    ).toEqual({ folder: 'mine', state: 'elsewhere', first: 'gloss', copies: [] });
  });

  it('takes where else to leave what was loaded, as it is or opening with a series', () => {
    const args = ['--copy', 'one', '--copy-opening', 'gloss', 'two'];

    expect(valueOf(parseArguments(args)).copies).toEqual([
      { directory: 'one', first: null },
      { directory: 'two', first: 'gloss' },
    ]);
  });

  it.each([
    ['--remote'],
    ['--env'],
    ['--persist-to'],
    ['--first'],
    ['--copy'],
    ['--copy-opening', 'gloss'],
    ['one', 'two'],
  ])('refuses %j', (...args: string[]) => {
    expect(errorOf(parseArguments(args))).not.toBe('');
  });

  it('refuses to reach Cloudflare, saying so', () => {
    expect(errorOf(parseArguments(['mine', '--remote']))).toContain('local');
  });
});
