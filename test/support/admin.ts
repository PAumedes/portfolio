import { env } from 'cloudflare:workers';
import type { AdminServices } from '../../src/admin/app';
import { peopleRepository } from '../../src/data/people';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
import { settingsRepository } from '../../src/data/settings';
import { photoStore } from '../../src/media/photo-store';
import { services } from './services';

/**
 * The admin on the local database and bucket, open to the token `let me in`, unless told
 * otherwise.
 */
export function adminServices(overrides: Partial<AdminServices> = {}): AdminServices {
  return {
    verify: (token) => Promise.resolve(token === OPEN),
    assets: {
      ...services().assets,
      adminCss: '/admin.css',
      adminJs: '/admin.js',
      previewCss: '/preview.css',
    },
    origin: 'https://example.com',
    file: (c) => c.notFound(),
    series: seriesRepository(env.DB),
    photos: photoRepository(env.DB),
    people: peopleRepository(env.DB),
    settings: settingsRepository(env.DB),
    store: photoStore({ bucket: env.PHOTOS, images: env.IMAGES }),
    ...overrides,
  };
}

export const OPEN = 'let me in';
export const ORIGIN = 'https://example.com';
/** What a browser on the admin sends with a change. */
export const SIGNED = { 'Cf-Access-Jwt-Assertion': OPEN, Origin: ORIGIN };

/** An address for each route of the admin, with something in place of each parameter. */
export const routesOf = (admin: { routes: readonly { method: string; path: string }[] }) =>
  admin.routes
    .filter(({ method }) => method !== 'ALL')
    .map(({ method, path }) => ({
      method,
      path: path
        .replace(/:\w+\{\[0-9\]\+\}/g, '1')
        .replace(/:\w+(\{[^/]*\})?/g, 'x')
        .replace('*', 'x'),
    }));
