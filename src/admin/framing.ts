/**
 * The editor shows the preview of the home page in a frame. The preview alone may be framed, by
 * this origin alone, and the editor alone may frame it; every other page does neither.
 */
import { defineMiddleware } from 'hono/handler';
import { PREVIEW } from './preview-urls';
import type { AdminEnv } from './view';

/** Used before `securityHeaders`, so it has the last word. */
export const framing = defineMiddleware<AdminEnv>(async (c, next) => {
  await next();
  const headers = c.res.headers;
  const policy = headers.get('Content-Security-Policy') ?? '';
  if (c.get('framesPreview')) {
    headers.set('Content-Security-Policy', `${policy}; frame-src 'self'`);
  }
  if (c.req.path.startsWith(`${PREVIEW}/`) && c.res.status === 200) {
    headers.set(
      'Content-Security-Policy',
      policy.replace("frame-ancestors 'none'", "frame-ancestors 'self'"),
    );
    headers.set('X-Frame-Options', 'SAMEORIGIN');
  }
});
