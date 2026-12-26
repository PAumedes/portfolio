import type { MiddlewareHandler } from 'hono';
import { NONCE, secureHeaders } from 'hono/secure-headers';

const SELF = ["'self'"];
const NONE = ["'none'"];
/** A year of HTTPS only. */
const TRANSPORT = 'max-age=31536000';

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
    manifestSrc: SELF,
    connectSrc: SELF,
    formAction: SELF,
    baseUri: NONE,
    frameAncestors: NONE,
  },
  permissionsPolicy: { camera: [], microphone: [], geolocation: [], payment: [], usb: [] },
  referrerPolicy: 'strict-origin-when-cross-origin',
  strictTransportSecurity: TRANSPORT,
  xFrameOptions: 'DENY',
});

/** For a name of the site that is not its own, which is kept to HTTPS too. */
export const movedForGood = (location: string): Response =>
  new Response(null, {
    status: 301,
    headers: { Location: location, 'Strict-Transport-Security': TRANSPORT },
  });

/** Where photos are served: to the public, to the admin, and to where links are shared. */
const FILES = /^(\/admin\/files|\/photos|\/share)\//;

/**
 * A photo is not a page and loads nothing. Used before `securityHeaders`, so it has the last
 * word; a missing photo is answered with a page, which keeps the policy of pages.
 */
export const filePolicy: MiddlewareHandler = async (c, next) => {
  await next();
  const isPage = c.res.headers.get('Content-Type')?.startsWith('text/html') ?? false;
  if (FILES.test(c.req.path) && !isPage) {
    c.res.headers.set('Content-Security-Policy', "default-src 'none'");
    // A share image is there for other sites to show.
    if (c.req.path.startsWith('/share/')) {
      c.res.headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
    }
  }
};
