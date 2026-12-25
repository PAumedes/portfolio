import { describe, expect, it } from 'vitest';
import { parseWebAddress } from '../../src/domain/web-address';
import { valueOf } from '../support/result';

describe('parseWebAddress', () => {
  it('takes an http or https address, without the space around it', () => {
    expect(valueOf(parseWebAddress(' https://example.com/a?b '))).toBe('https://example.com/a?b');
    expect(valueOf(parseWebAddress('HTTP://example.com'))).toBe('HTTP://example.com');
  });

  it.each(['', '  ', null, undefined])('takes %o as none', (blank) => {
    expect(valueOf(parseWebAddress(blank))).toBeNull();
  });

  it.each(['example.com', 'javascript:alert(1)', 'https://', 'https:// a.com', 'https://a b'])(
    'refuses %s',
    (bad) => {
      expect(parseWebAddress(bad).ok).toBe(false);
    },
  );
});
