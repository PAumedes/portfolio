import { env } from 'cloudflare:workers';
import assets from '../build/assets.json';
import { databaseAnswers } from './data/health';
import { peopleRepository } from './data/people';
import { photoRepository } from './data/photos';
import { seriesRepository } from './data/series';
import { settingsRepository } from './data/settings';
import { photoRoute } from './media/photo-route';
import { createSite } from './web/site';

const site = createSite({
  databaseAnswers: () => databaseAnswers(env.DB),
  series: seriesRepository(env.DB),
  people: peopleRepository(env.DB),
  settings: settingsRepository(env.DB),
  assets,
  origin: 'https://patricioaumedes.ar',
});

site.get(
  '/photos/*',
  photoRoute({
    bucket: () => env.PHOTOS,
    publishedWidth: (key) => photoRepository(env.DB).publishedWidth(key),
  }),
);

export default site;
