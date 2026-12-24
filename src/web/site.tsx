import { Hono, type Context } from 'hono';
import { resolvePath } from '../domain/language';
import { FAILED, messagePage, NOT_FOUND } from './pages';
import { securityHeaders } from './security-headers';

/** What the public site needs from the outside world. */
export interface SiteServices {
  databaseAnswers(): Promise<boolean>;
}

export function createSite(services: SiteServices): Hono {
  const site = new Hono();
  site.use(securityHeaders);

  site.get('/health', async (c) => {
    const up = await services.databaseAnswers();
    c.header('Cache-Control', 'no-store');
    return c.json({ status: up ? 'ok' : 'unavailable' }, up ? 200 : 503);
  });

  site.notFound((c) => {
    const language = languageOf(c);
    return c.html(messagePage(language, NOT_FOUND[language]), 404);
  });

  site.onError((error, c) => {
    console.error(error);
    const language = languageOf(c);
    return c.html(messagePage(language, FAILED[language]), 500);
  });

  return site;
}

function languageOf(c: Context) {
  return resolvePath(c.req.path).language;
}
