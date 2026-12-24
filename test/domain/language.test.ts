import { describe, expect, it } from 'vitest';
import { DEFAULT_LANGUAGE, localisedPath, resolvePath } from '../../src/domain/language';

describe('languages', () => {
  it('defaults to Spanish', () => {
    expect(DEFAULT_LANGUAGE).toBe('es');
  });

  it.each([
    ['es', '/', '/'],
    ['es', '/series/lilac', '/series/lilac'],
    ['en', '/', '/en/'],
    ['en', '/series/lilac', '/en/series/lilac'],
  ] as const)('builds the %s path of %s as %s', (language, path, expected) => {
    expect(localisedPath(language, path)).toBe(expected);
  });

  it.each([
    ['/', 'es', '/'],
    ['/series/lilac', 'es', '/series/lilac'],
    ['/en', 'en', '/'],
    ['/en/', 'en', '/'],
    ['/en/series/lilac', 'en', '/series/lilac'],
    ['/english', 'es', '/english'],
  ] as const)('reads %s as %s at %s', (pathname, language, path) => {
    expect(resolvePath(pathname)).toEqual({ language, path });
  });
});
