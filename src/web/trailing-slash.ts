import type { MiddlewareHandler } from 'hono';
import { LANGUAGES, localisedPath } from '../domain/language';

/** The home page of a language other than the first ends in a slash. */
const HOMES: ReadonlySet<string> = new Set(['/', ...LANGUAGES.map((l) => localisedPath(l, '/'))]);

/**
 * `/about/` moves for good to `/about`. The target starts with exactly one slash, so it can only
 * be on this site: `//host` would name another one.
 */
export const withoutTrailingSlash: MiddlewareHandler = async (c, next) => {
  // The URL parser turns backslashes into slashes, as the browser would.
  const { pathname, search } = new URL(c.req.url);
  if (!pathname.endsWith('/') || HOMES.has(pathname)) {
    await next();
    return;
  }
  const target = pathname.replace(/^\/+/, '/').replace(/(?<=.)\/+$/, '');
  return c.redirect(`${target}${search}`, 301);
};
