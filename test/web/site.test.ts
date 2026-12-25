import { HTTPException } from 'hono/http-exception';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSite, type SiteServices } from '../../src/web/site';
import { services } from '../support/services';

const working = (overrides: Partial<SiteServices> = {}) => createSite(services(overrides));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /health', () => {
  it('says ok when the database answers, and is never cached', async () => {
    const response = await working().request('/health');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('says unavailable, and nothing more, when it does not', async () => {
    const site = working({ databaseAnswers: () => Promise.resolve(false) });

    const response = await site.request('/health');

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: 'unavailable' });
  });
});

describe('not-found page', () => {
  it.each([
    ['/nope', 'es', 'Página no encontrada'],
    ['/en/nope', 'en', 'Page not found'],
  ])('answers %s in its language (%s)', async (path, language, heading) => {
    const response = await working().request(path);
    const body = await response.text();

    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toContain('text/html');
    expect(body.startsWith('<!doctype html>')).toBe(true);
    expect(body).toContain(`<html lang="${language}">`);
    expect(body).toContain(`<h1>${heading}</h1>`);
  });

  it('does not repeat anything from the address', async () => {
    const response = await working().request('/<script>alert(1)</script>?q=<b>');

    expect(await response.text()).not.toMatch(/alert|<b>/);
  });
});

describe('error page', () => {
  it.each([
    ['/boom', 'es', 'Algo salió mal'],
    ['/en/boom', 'en', 'Something went wrong'],
  ])('answers %s without details, and logs them', async (path, language, heading) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failure = new Error('secret table name');
    const site = working();
    site.get(path, () => {
      throw failure;
    });

    const response = await site.request(path);
    const body = await response.text();

    expect(response.status).toBe(500);
    expect(body).toContain(`<html lang="${language}">`);
    expect(body).toContain(`<h1>${heading}</h1>`);
    expect(body).not.toMatch(/secret table name|at /);
    expect(log).toHaveBeenCalledWith(failure);
  });
});

describe('HTTP exceptions', () => {
  it.each([
    [403, '/en/stop', 'Something went wrong'],
    [404, '/en/stop', 'Page not found'],
    [503, '/stop', 'Algo salió mal'],
  ] as const)('keep status %i and show our page', async (status, path, heading) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const site = working();
    site.get(path, () => {
      throw new HTTPException(status, { message: 'secret reason' });
    });

    const response = await site.request(path);
    const body = await response.text();

    expect(response.status).toBe(status);
    expect(body).toContain(`<h1>${heading}</h1>`);
    expect(body).not.toContain('secret reason');
    expect(response.headers.get('content-security-policy')).toContain("default-src 'none'");
  });

  it('are logged only when they are the server’s fault', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const site = working();
    site.get('/forbidden', () => {
      throw new HTTPException(403);
    });

    await site.request('/forbidden');

    expect(log).not.toHaveBeenCalled();
  });
});

describe('security headers', () => {
  it.each(['/health', '/nope', '/boom'])('are on %s', async (path) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const site = working();
    site.get('/boom', () => {
      throw new Error('boom');
    });

    const { headers } = await site.request(path);
    const policy = headers.get('content-security-policy');

    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("script-src 'self';");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain('unsafe');
    expect(headers.get('x-content-type-options')).toBe('nosniff');
    expect(headers.get('x-frame-options')).toBe('DENY');
    expect(headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(headers.get('permissions-policy')).toContain('camera=()');
    expect(headers.get('strict-transport-security')).toBe('max-age=31536000');
  });
});

describe('an address with a trailing slash', () => {
  it.each([
    ['/about/', '/about'],
    ['/en/series/lilac//', '/en/series/lilac'],
    ['/work/?from=a&b=%20', '/work?from=a&b=%20'],
    ['//evil.example/', '/evil.example'],
    ['/%5Cevil.example/', '/%5Cevil.example'],
    ['/\\evil.example/', '/evil.example'],
    ['//', '/'],
  ])('%s moves for good to %s, on this site', async (path, target) => {
    const response = await working().request(`https://example.com${path}`);

    expect(response.status).toBe(301);
    expect(response.headers.get('Location')).toBe(target);
  });

  it.each(['/', '/en/'])('%s is a home page and stays', async (path) => {
    expect((await working().request(path)).status).toBe(200);
  });
});
