/**
 * The admin, everything of it under /admin. It is an app of its own, which index.ts gives every
 * such request, so nothing reaches it but through the guard in front.
 */
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { SecureHeadersVariables } from 'hono/secure-headers';
import { securityHeaders } from '../web/security-headers';
import { withoutTrailingSlash } from '../web/trailing-slash';
import { sameOrigin, signedIn, unlisted, type Verify } from './guard';
import { show } from './respond';
import { addHomePages, type HomeServices } from './routes/home';
import { addPeoplePages, type PeopleServices } from './routes/people';
import { addPhotoPages, type PhotoServices } from './routes/photos';
import { addSeriesPages, type SeriesServices } from './routes/series';
import { addTextPages, type TextServices } from './routes/texts';
import { addUploads, type UploadServices } from './routes/uploads';
import type { AdminContext } from './view';
import { WORDS } from './words';

/** What the admin needs from the outside world. */
export interface AdminServices
  extends
    Omit<SeriesServices, 'series' | 'people' | 'store'>,
    Omit<PhotoServices, 'series' | 'people' | 'store' | 'photos'>,
    Omit<UploadServices, 'series' | 'photos' | 'store'>,
    Omit<HomeServices, 'series'>,
    Omit<PeopleServices, 'people'>,
    TextServices {
  readonly verify: Verify;
  readonly series: SeriesServices['series'] & UploadServices['series'] & HomeServices['series'];
  readonly photos: PhotoServices['photos'] & UploadServices['photos'];
  readonly people: SeriesServices['people'] & PeopleServices['people'];
  readonly store: SeriesServices['store'] & UploadServices['store'];
}

export type Admin = Hono<{ Variables: SecureHeadersVariables }>;

export function createAdmin(services: AdminServices): Admin {
  const admin: Admin = new Hono();
  admin.use(unlisted);
  admin.use(securityHeaders);
  admin.use(signedIn(services.verify));
  admin.use(sameOrigin);
  admin.use(withoutTrailingSlash);

  addSeriesPages(admin, services);
  addPhotoPages(admin, services);
  addHomePages(admin, services);
  addPeoplePages(admin, services);
  addTextPages(admin, services);
  addUploads(admin, services);

  const message = (c: AdminContext, text: string, status: 404 | 500) =>
    show(
      c,
      services.assets,
      text,
      () => (
        <main>
          <h1>{text}</h1>
        </main>
      ),
      status,
    );

  admin.notFound((c) => message(c, WORDS.notFound, 404));
  admin.onError((error, c) => {
    if (error instanceof HTTPException) return error.getResponse();
    console.error(error);
    return message(c, WORDS.failed, 500);
  });

  return admin;
}
