import { Hono, type Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { resolvePath, type Language } from '../domain/language';
import { FAILED, messagePage, NOT_FOUND, type Message } from './pages';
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

  site.notFound((c) => show(c, NOT_FOUND, 404));

  site.onError((error, c) => {
    const status = error instanceof HTTPException ? error.status : 500;
    if (status >= 500) console.error(error);
    return show(c, status === 404 ? NOT_FOUND : FAILED, status);
  });

  return site;
}

function show(c: Context, message: Record<Language, Message>, status: ContentfulStatusCode) {
  const { language } = resolvePath(c.req.path);
  return c.html(messagePage(language, message[language]), status);
}
