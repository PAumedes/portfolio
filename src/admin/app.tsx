/**
 * The admin, everything of it under /admin. It is an app of its own, which index.ts gives every
 * such request, so nothing reaches it but through the guard in front.
 */
import { Hono, type Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { SecureHeadersVariables } from 'hono/secure-headers';
import { securityHeaders } from '../web/security-headers';
import { Theme } from '../web/theme';
import { withoutTrailingSlash } from '../web/trailing-slash';
import { adminDocument } from './document';
import { sameOrigin, signedIn, unlisted, type Verify } from './guard';
import { addUploads, type UploadServices } from './routes/uploads';
import type { AdminAssets, AdminView } from './view';
import { WORDS } from './words';

/** What the admin needs from the outside world. */
export interface AdminServices extends UploadServices {
  readonly verify: Verify;
  readonly assets: AdminAssets;
}

export type Admin = Hono<{ Variables: SecureHeadersVariables }>;
export type AdminContext = Context<{ Variables: SecureHeadersVariables }>;

export function createAdmin(services: AdminServices): Admin {
  const admin: Admin = new Hono();
  admin.use(unlisted);
  admin.use(securityHeaders);
  admin.use(signedIn(services.verify));
  admin.use(sameOrigin);
  admin.use(withoutTrailingSlash);

  const view = (c: AdminContext): AdminView => ({
    path: c.req.path,
    assets: services.assets,
    nonce: c.get('secureHeadersNonce') ?? '',
    theme: new Theme(),
  });

  admin.get('/admin', (c) => c.html(adminDocument(view(c), WORDS.series, <h1>{WORDS.series}</h1>)));

  addUploads(admin, services);

  const message = (c: AdminContext, text: string, status: 404 | 500) =>
    c.html(adminDocument(view(c), text, <h1>{text}</h1>), status);

  admin.notFound((c) => message(c, WORDS.notFound, 404));
  admin.onError((error, c) => {
    if (error instanceof HTTPException) return error.getResponse();
    console.error(error);
    return message(c, WORDS.failed, 500);
  });

  return admin;
}
