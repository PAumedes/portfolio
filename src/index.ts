import { env } from 'cloudflare:workers';
import { databaseAnswers } from './data/health';
import { photoRepository } from './data/photos';
import { photoRoute } from './media/photo-route';
import { createSite } from './web/site';

const site = createSite({ databaseAnswers: () => databaseAnswers(env.DB) });

site.get(
  '/photos/*',
  photoRoute({
    bucket: () => env.PHOTOS,
    isPublished: (key) => photoRepository(env.DB).isPublished(key),
  }),
);

export default site;
