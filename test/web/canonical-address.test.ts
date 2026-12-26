import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { movedAddress } from '../../src/web/canonical-address';

const HOME = 'https://patricioaumedes.ar';
const OTHERS = ['www.patricioaumedes.ar', 'patricioaumedes.com.ar', 'www.patricioaumedes.com.ar'];

describe('the address a request should have been made to', () => {
  it.each(OTHERS)('is on the site, with the same path and query, for %s', (host) => {
    expect(movedAddress(`https://${host}/en/work?from=a&b=%20`)).toBe(
      `${HOME}/en/work?from=a&b=%20`,
    );
    expect(movedAddress(`http://${host}/`)).toBe(`${HOME}/`);
  });

  it('is https for the site itself', () => {
    expect(movedAddress('http://patricioaumedes.ar/about')).toBe(`${HOME}/about`);
    expect(movedAddress(`${HOME}/about`)).toBeNull();
  });

  it('takes a name written with its final dot for the same name', () => {
    expect(movedAddress('https://www.patricioaumedes.ar./about?x=1')).toBe(`${HOME}/about?x=1`);
    expect(movedAddress('http://patricioaumedes.com.ar./')).toBe(`${HOME}/`);
    expect(movedAddress('https://patricioaumedes.ar./about')).toBe(`${HOME}/about`);
    expect(movedAddress('http://localhost./')).toBeNull();
  });

  it('cannot be made to lead to another host', () => {
    expect(movedAddress('https://www.patricioaumedes.ar//evil.example/x')).toBe(
      `${HOME}//evil.example/x`,
    );
  });

  it.each([
    'http://127.0.0.1:8788/admin',
    'http://localhost:8787/',
    'https://example.com/about',
    'https://patricioaumedes.ar.evil.example/',
    'https://old.patricioaumedes.ar/',
  ])('is none for %s', (address) => {
    expect(movedAddress(address)).toBeNull();
  });
});

describe('the Worker on another name of the site', () => {
  it.each(['/', '/health', '/admin', '/admin/series/1?x=1', '/photos/a/480.webp', '/nope/'])(
    'moves %s for good before anything else',
    async (path) => {
      const response = await exports.default.fetch(`https://www.patricioaumedes.com.ar${path}`, {
        redirect: 'manual',
      });

      expect(response.status).toBe(301);
      expect(response.headers.get('Location')).toBe(`${HOME}${path}`);
      expect(response.headers.get('Strict-Transport-Security')).toBe('max-age=31536000');
    },
  );

  it('moves a change too, without making it', async () => {
    const response = await exports.default.fetch('https://www.patricioaumedes.ar/admin/texts', {
      method: 'POST',
      redirect: 'manual',
    });

    expect(response.status).toBe(301);
  });
});
