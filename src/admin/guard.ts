/** What stands in front of every address of the admin. */
import type { MiddlewareHandler } from 'hono';
import { WORDS } from './words';

export type Verify = (token: string | undefined) => Promise<boolean>;

/** Set on every answer, the refusals too. */
export const unlisted: MiddlewareHandler = async (c, next) => {
  await next();
  c.res.headers.set('Cache-Control', c.res.headers.get('Cache-Control') ?? 'no-store');
  c.res.headers.set('X-Robots-Tag', 'noindex');
};

/** The header of Access alone: a cookie would come with a request from anywhere. */
export const signedIn =
  (verify: Verify): MiddlewareHandler =>
  async (c, next) => {
    if (!(await verify(c.req.header('Cf-Access-Jwt-Assertion')))) {
      return c.text(WORDS.forbidden, 403);
    }
    await next();
  };

/** A change comes from a page of this site. GET and HEAD change nothing. */
export const sameOrigin: MiddlewareHandler = async (c, next) => {
  const reads = c.req.method === 'GET' || c.req.method === 'HEAD';
  if (!reads && c.req.header('Origin') !== new URL(c.req.url).origin) {
    return c.text(WORDS.forbidden, 403);
  }
  await next();
};
