import type { MiddlewareHandler } from 'hono';
import { NONCE, secureHeaders } from 'hono/secure-headers';

const SELF = ["'self'"];
const NONE = ["'none'"];

/**
 * Sent with every response the Worker makes; src/client/_headers covers the static assets. No
 * inline or third-party scripts or styles, but for the one style element that carries the nonce.
 */
export const securityHeaders = secureHeaders({
  contentSecurityPolicy: {
    defaultSrc: NONE,
    scriptSrc: SELF,
    styleSrc: [...SELF, NONCE],
    imgSrc: SELF,
    fontSrc: SELF,
    connectSrc: SELF,
    formAction: SELF,
    baseUri: NONE,
    frameAncestors: NONE,
  },
  permissionsPolicy: { camera: [], microphone: [], geolocation: [], payment: [], usb: [] },
  referrerPolicy: 'strict-origin-when-cross-origin',
  strictTransportSecurity: 'max-age=31536000',
  xFrameOptions: 'DENY',
});

/** Where photos are served: to the public, and to the admin. */
const FILES = /^(\/admin\/files|\/photos)\//;

/**
 * A photo is not a page and loads nothing. Used before `securityHeaders`, so it has the last
 * word; a missing photo is answered with a page, which keeps the policy of pages.
 */
export const filePolicy: MiddlewareHandler = async (c, next) => {
  await next();
  const isPage = c.res.headers.get('Content-Type')?.startsWith('text/html') ?? false;
  if (FILES.test(c.req.path) && !isPage) {
    c.res.headers.set('Content-Security-Policy', "default-src 'none'");
  }
};
