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

describe('paths that would leave the site', () => {
  it.each([
    ['/en//evil.com', 'en', '/evil.com'],
    ['/en/\\evil.com', 'en', '/evil.com'],
    ['//evil.com', 'es', '/evil.com'],
    ['\\/\\evil.com', 'es', '/evil.com'],
    ['//en//evil.com', 'en', '/evil.com'],
    ['/\t/evil.com', 'es', '/evil.com'],
  ] as const)('reads %j as %s at %s', (pathname, language, path) => {
    expect(resolvePath(pathname)).toEqual({ language, path });
  });

  it.each([
    ['es', '//evil.com', '/evil.com'],
    ['es', '/\\evil.com', '/evil.com'],
    ['en', '//evil.com', '/en/evil.com'],
  ] as const)('builds the %s path of %j as %s', (language, path, expected) => {
    expect(localisedPath(language, path)).toBe(expected);
  });
});
