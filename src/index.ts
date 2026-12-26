import { env } from 'cloudflare:workers';
import { getPath } from 'hono/utils/url';
import assets from '../build/assets.json';
import { accessVerifier } from './admin/access';
import { createAdmin } from './admin/app';
import { databaseAnswers } from './data/health';
import { peopleRepository } from './data/people';
import { photoRepository } from './data/photos';
import { seriesRepository } from './data/series';
import { settingsRepository } from './data/settings';
import { shareShot } from './domain/share';
import { photoRoute, PUBLIC_CACHE } from './media/photo-route';
import { photoStore } from './media/photo-store';
import { shareRoute } from './media/share-route';
import { sweepLeftovers } from './media/sweep';
import { movedAddress, SITE_ORIGIN } from './web/canonical-address';
import { movedForGood } from './web/security-headers';
import { createSite } from './web/site';

const site = createSite({
  databaseAnswers: () => databaseAnswers(env.DB),
  series: seriesRepository(env.DB),
  people: peopleRepository(env.DB),
  settings: settingsRepository(env.DB),
  assets,
  origin: SITE_ORIGIN,
});

site.get(
  '/photos/*',
  photoRoute({
    bucket: () => env.PHOTOS,
    widthOf: (key) => photoRepository(env.DB).publishedWidth(key),
    prefix: '/photos/',
    cache: PUBLIC_CACHE,
  }),
);

site.get(
  '/share/*',
  shareRoute({
    bucket: () => env.PHOTOS,
    store: () => photoStore({ bucket: env.PHOTOS, images: env.IMAGES }),
    shotOf: async (slug) => {
      const series = await seriesRepository(env.DB).findPublishedBySlug(slug);
      const shot = series && shareShot(series);
      return shot ? { key: shot.photo.storageKey, colour: shot.colour } : null;
    },
    prefix: '/share/',
    cache: PUBLIC_CACHE,
  }),
);

const admin = createAdmin({
  verify: accessVerifier(() => ({ ...env })),
  assets,
  origin: SITE_ORIGIN,
  file: photoRoute({
    bucket: () => env.PHOTOS,
    widthOf: (key) => photoRepository(env.DB).width(key),
    prefix: '/admin/files/',
    cache: 'private, no-store',
  }),
  series: seriesRepository(env.DB),
  photos: photoRepository(env.DB),
  people: peopleRepository(env.DB),
  settings: settingsRepository(env.DB),
  store: photoStore({ bucket: env.PHOTOS, images: env.IMAGES }),
});

/** Judged by the path the router sees, so no encoding of it slips between the two. */
const isAdmin = (request: Request): boolean => /^\/admin(\/|$)/.test(getPath(request));

export default {
  fetch: (request: Request, bindings: Env, context: ExecutionContext) => {
    // Before anything else, the admin included: its other names have no Access in front.
    const moved = movedAddress(request.url);
    if (moved) return movedForGood(moved);
    return (isAdmin(request) ? admin : site).fetch(request, bindings, context);
  },
  // Daily (wrangler.jsonc).
  scheduled: () =>
    sweepLeftovers({
      bucket: env.PHOTOS,
      usedKeys: (keys) => photoRepository(env.DB).usedKeys(keys),
      hasPhotos: () => photoRepository(env.DB).any(),
      now: new Date(),
    }),
} satisfies ExportedHandler<Env>;
