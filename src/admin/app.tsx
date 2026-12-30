/**
 * The admin, everything of it under /admin. It is an app of its own, which index.ts gives every
 * such request, so nothing reaches it but through the guard in front.
 */
import { Hono, type Handler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { filePolicy, securityHeaders } from '../web/security-headers';
import { withoutTrailingSlash } from '../web/trailing-slash';
import { framing } from './framing';
import { sameOrigin, signedIn, unlisted, type Verify } from './guard';
import { show } from './respond';
import { addHomePages, type HomeServices } from './routes/home';
import { addOwnLook, type OwnLookServices } from './routes/own-look';
import { addPeoplePages, type PeopleServices } from './routes/people';
import { addPhotoPages, type PhotoServices } from './routes/photos';
import { addPreviewPages, type PreviewServices } from './routes/preview';
import { addSeriesPages, type SeriesServices } from './routes/series';
import { addTextPages, type TextServices } from './routes/texts';
import { addUploads, type UploadServices } from './routes/uploads';
import type { AdminAssets, AdminContext, AdminEnv } from './view';
import { WORDS } from './words';

/** What the admin needs from the outside world. */
export interface AdminServices
  extends
    Omit<SeriesServices, 'series' | 'people' | 'store' | 'assets'>,
    Omit<PhotoServices, 'series' | 'store' | 'photos' | 'assets'>,
    Omit<UploadServices, 'series' | 'photos' | 'store'>,
    Omit<HomeServices, 'series' | 'assets'>,
    Omit<PeopleServices, 'people' | 'assets'>,
    Omit<TextServices, 'settings' | 'assets'>,
    Omit<PreviewServices, 'series' | 'settings' | 'assets'> {
  readonly verify: Verify;
  readonly assets: AdminAssets & PreviewServices['assets'];
  /** Serves the files of photos, published or not, under /admin/files/. */
  readonly file: Handler;
  readonly series: SeriesServices['series'] &
    UploadServices['series'] &
    HomeServices['series'] &
    PreviewServices['series'] &
    OwnLookServices['series'];
  readonly settings: TextServices['settings'] & PreviewServices['settings'];
  readonly photos: PhotoServices['photos'] & UploadServices['photos'];
  readonly people: SeriesServices['people'] & PeopleServices['people'];
  readonly store: SeriesServices['store'] & UploadServices['store'];
}

export type Admin = Hono<AdminEnv>;

/** The addresses of what the script sends: the steps of an upload, and a look it read. */
const SCRIPTED =
  /^\/admin\/(photos\/[\w-]+\/(sizes\/\d+|discard)|series\/\d+\/(photos(\/[\w-]+)?|look\/auto|order))$/;

export function createAdmin(services: AdminServices): Admin {
  const admin: Admin = new Hono();
  admin.use(unlisted);
  admin.use(filePolicy);
  admin.use(framing);
  admin.use(securityHeaders);
  admin.use(signedIn(services.verify));
  admin.use(sameOrigin);
  admin.use(withoutTrailingSlash);

  addSeriesPages(admin, services);
  addOwnLook(admin, services);
  addPhotoPages(admin, services);
  addHomePages(admin, services);
  addPeoplePages(admin, services);
  addTextPages(admin, services);
  addUploads(admin, services);
  // The preview is given nothing that writes.
  addPreviewPages(admin, {
    series: { listAll: services.series.listAll },
    people: { list: services.people.list },
    settings: { read: services.settings.read },
    assets: services.assets,
    origin: services.origin,
  });
  admin.get('/admin/files/*', services.file);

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
    // The script reads JSON, whatever became of its request.
    if (SCRIPTED.test(c.req.path)) return c.json({ error: WORDS.failed }, 500);
    return message(c, WORDS.failed, 500);
  });

  return admin;
}
