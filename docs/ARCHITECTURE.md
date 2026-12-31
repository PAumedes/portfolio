# Architecture

## Stack

| Part | Choice | Why |
|---|---|---|
| Runtime | Cloudflare Workers | Free tier, no server to maintain, Patricio already uses it |
| Framework | Hono with server-rendered JSX | Every page is built from the database, so edits show at once. Small and easy to test |
| Browser code | Plain TypeScript, bundled with esbuild | Only the rack, the wall and the admin need any |
| Database | D1 (SQLite) | Free, relational, fits credits well |
| Photos | R2 | No egress fees |
| Resizing | Cloudflare Images binding, WebP only | Each size is made once, then stored in R2, so the monthly free allowance is spent once per size |
| Admin login | Cloudflare Access | No passwords in our code |
| Tests | Vitest in the Workers runtime, Playwright for the browser | |

Decisions worth remembering:

- **Hono, not Astro.** Astro shines at prebuilt pages; here all content changes from the admin. Its Cloudflare adapter also changed deploy tools in December 2026.
- **Wrangler, not `cf`.** `cf` 1.0 came out on 8 December 2026. Wrangler is still supported. Move later with `cf migrate`.
- **WebP, no AVIF.** Images makes AVIF only up to 1,200 px. In a `<picture>`, a small AVIF would win over a large WebP, and the photo would be soft.
- **Separate from the client galleries app.** No shared code, database or bucket. They may share the account's free limits.

## Layers

```
src/
  domain/      Pure rules: colour, papers, layouts, credits, slugs, languages. No I/O, no Cloudflare types.
  data/        D1 repositories. Rows are mapped to domain objects here and nowhere else.
  media/       Photos in R2: receiving, making sizes and share images, serving.
  web/         Routes and JSX views for the public site.
  admin/       Routes and JSX views for the admin, behind Access.
  client/      Browser code and stylesheets; client/admin/ is the script of the admin.
  index.ts     Wires the app together, and runs the daily sweep.
scripts/       Client build, sample data, the local admin, and deploy/.
migrations/    D1 schema, numbered, never edited once merged.
test/          Mirrors src/. Shared builders in test/support/.
```

Dependencies point inwards: `web`, `admin`, `data` and `media` may use `domain`; `domain` uses nothing. `web` may also import types, never code, from `data`, and `admin` from `data` and `media`; `index.ts` hands them what they need. `admin` may use `web`, whose pages its preview shows; `web` never uses `admin`. `client` stands alone, but for `client/admin`, which may use `domain`, so that the same rules run in the browser and in the Worker, and `admin/words.ts`, so that every text of the admin is in one place. Lint rules enforce this, including a ban on dynamic imports in `domain`, `data`, `web` and `admin`.

## The public site

- **One address.** `www.patricioaumedes.ar`, `patricioaumedes.com.ar`, `www.patricioaumedes.com.ar` and plain HTTP answer everything, `/admin` included, with a 301 to the same path on `https://patricioaumedes.ar`, before any handler (`web/canonical-address.ts`). Only those exact names, with or without a final dot, so a local server is left alone. Static assets are served without it.
- **Reads go together.** The database is far from the visitors, so what a page reads is asked at once (`test/web/reads.test.ts`): 2 trips a page (the settings, and a batch of 3 statements for the series), 3 for a person.
- **Printing.** Printing the home page from a wide window can leave out the photo, as the page on paper counts as an upright screen. Accepted.
- **For search and sharing.** Every public page has its canonical and `hreflang` links, Open Graph and Twitter tags. Home and about describe the photographer as a schema.org `Person`. `/sitemap.xml` lists every public page in both languages, dated by `series.updated_at`, which triggers keep up with its photos and credits (`migrations/0003`). `/robots.txt` keeps robots out of `/admin`.
- **Share images.** `/share/<slug>.jpg` is the opening photo of a published series, 1200×630 JPEG. A photo that loses at most 30% by filling it (most horizontal ones) fills it, cropped around its focus point as `object-position` places it; the crop is worked out in `domain/share.ts`, on the upright photo, and passed to Images as a `trim`, after the turn and not within it. Any other (vertical, square, long panorama) is shown whole on the colour of its paper nearest the middle (`fit: pad`). Home, work and about use the first series of the rack, a person page the first of theirs. It is made on the first request and kept as `sizes/<storage key>/share-<colour or crop>.jpg`, so only the current photo and frame can be asked for, a new colour or focus point makes a new file, and it is deleted with the photo. The query names both, for apps to fetch a new one. If it cannot be made (quota), the answer is 404. The local binding takes no notice of `trim`, so a local server keeps the middle of a filling photo, whatever its focus point.
- **Icons.** `scripts/build-client.ts` draws the touch icon and the manifest icons from `favicon.svg`.

## CI

`ci.yml` runs `check`, the Chromium tests in shards (`browser-shards`) and Safari's engine and Firefox's in shards (`engines-shards`, not on a deploy). `browser` and `engines` pass only if all their shards did. The specs of `order` run in a job of their own with `--no-deps`: they need data no other test has added to, not the other tests. `test/deploy/ci.test.ts` fails if a project of Playwright or a shard of one is missing from the matrix. A newer push to a pull request cancels the run it replaces. The shards run in Playwright's image (`mcr.microsoft.com/playwright`), which holds the browsers and their system packages; its tag must be the version of `@playwright/test` in the lock file, which the same test checks.

## Deploying

`.github/workflows/deploy.yml` runs on every push to `main` and by hand; started by hand on another branch it fails and says so. It calls `ci.yml`, and only when `check` and `browser` pass does the deploy job, alone with the secrets, run `scripts/deploy/main.ts`. One runs at a time, is never cancelled halfway, and every one that waits is kept (`queue: max`). A run whose commit is no longer the tip of `main` does nothing and stays green, so that an older commit never deploys over a newer one. [LAUNCH.md](LAUNCH.md) is the owner's guide.

The account holds other projects, and `wrangler deploy` replaces a Worker of the same name without asking. So the names are `patricioaumedes-portfolio` (Worker and D1) and `patricioaumedes-portfolio-photos` (R2), and before anything is made:

- A Worker of that name has to have our database as its `DB`; if it does not, or its settings cannot be read, nothing is changed.
- A database of that name that no Worker uses yet has to be empty, or have our migration history and the tables it makes.

| Found | On a push | By hand | By hand, "First launch" |
|---|---|---|---|
| No token or account id | warning, green | fails | fails |
| No database, no bucket | notice, green | fails | creates both (`enam`), deploys |
| Database, no bucket | fails | fails | creates the bucket, deploys |
| Bucket, no database | fails | fails | fails |
| Both | deploys | deploys | deploys |

"Green" is for a site that is not launched: where its own `/health` answers on `patricioaumedes.ar`, a push with a missing secret or resource fails. A database is never made beside photos that have lost theirs: the daily sweep would take them for leftovers. Once both are there a push deploys, launched or not. The steps of a deploy:

1. Ask Cloudflare which custom domains Workers have, and public DNS (over HTTPS) what records the four names have. A name with a record the Worker did not make stops the deploy. This matters: without a terminal, `wrangler deploy` replaces DNS records and takes domains from other Workers without asking.
2. Build, and write `wrangler.deploy.json` (not committed): `wrangler.jsonc` with the database id, looked up by name, and the four custom domains. They are not in `wrangler.jsonc`, as `wrangler dev` would take the first for the address of local requests. `workers_dev` and `preview_urls` are off.
3. Apply the migrations to the database, then `wrangler deploy` with automatic provisioning off and the two Access settings as secrets. While one is missing or malformed the deploy goes on with a warning; the Worker keeps the secrets it had.
4. Smoke test over HTTPS, waiting up to 10 minutes on a first launch: `/health`, the home pages and their policy, `/admin` and `/admin/series/new` sent to the login of our team (or refused while no login is configured), the other names moving, `/masters/x` a 404. A refusal by the Worker itself while the login is configured is a warning: the Access application is missing or does not cover the path.

The log is public, and after a refused request wrangler prints who is logged in. Everything a run says or throws goes through `scripts/deploy/redact.ts`, which cuts that part off and hides addresses, account names and ids.

The logic is in pure modules with `launch.ts` over them, tested in Node; `test/deploy/wrangler.test.ts` runs a launch with the installed wrangler against a stand-in for Cloudflare's API. Logs and errors of the Worker are kept by Workers Logs (`observability`). To roll back, see [LAUNCH.md](LAUNCH.md); a rollback does not undo migrations, so a migration has to leave the previous version working.

## Media

A photo goes in as a camera JPEG, through `media/photo-store.ts`: from the admin, or from `npm run sample`.

- `receive(bytes)` checks the file and stores it, cleaned, as the master: `masters/<key>.jpg`. Its orientation and upright size are in its custom metadata. It returns warnings, such as a colour profile that is not sRGB.
- `domain/jpeg.ts` cleans by walking the segments, without decoding. It keeps the JFIF header, the colour profile, the Adobe marker and what a decoder needs. It drops EXIF, XMP, IPTC, comments, thumbnails and everything after the end of the image. To find that end it searches each scan for the byte `0xFF` with `indexOf`. A file may make it stop at 500,000 of them at most, and at 1,024 fill bytes in a row; a real 20 MB photo has under 200,000. At the limit, 20 MB takes about 25 ms on a desktop, above the 10 ms of CPU a free Worker is given; an ordinary 20 MB file takes about 7 ms.
- `makeSize(key, width)` makes `sizes/<key>/<width>.webp` at quality 88, turned upright by an explicit flip and rotation. It does nothing if the file is there. One call makes one size, to stay inside the 10 ms of CPU and 50 subrequests of a free Worker.
- `inspect(key)` gives the upright size of a stored master and the widths still to make.
- `delete(key)` removes the master and the sizes.
- The widths are 480, 800, 1200, 1800 and 2560 px, and the photo's own width if that is smaller than 2560 (`domain/sizes.ts`). Nothing is enlarged.
- **Free allowance:** 5,000 transformations a month, about 5 per photo, so about 1,000 new photos a month. Past that Images answers error 9422, which `makeSize` reports.
- **Pages** give each photo a `srcset` of its widths and a `sizes` for the place it appears (`web/photo-sizes.ts`). `sizes` follows the stylesheet by hand: change them together. On upright screens the height of the photo depends on the length of the title, so `sizes` there is an estimate on the generous side.
- **Local tools differ from Cloudflare.** The offline Images binding ignores `flip` and `quality`. Tests of the mirrored orientations use a stand-in (`test/node/`).

### Uploading

Each step is a request of its own, because a free Worker gives each 10 ms of CPU. Any step can be tried again, and nothing is in a series until every file of it exists.

| Request | Body | Answer |
|---|---|---|
| `POST /admin/series/:id/photos` | the JPEG, as `image/jpeg` | 201 `{key, width, height, widths, warnings}`; 404, 413, 415 or 422 `{error}` |
| `POST /admin/photos/:key/sizes/:width` | none | 200 `{ok}`; 422 `{error}` |
| `POST /admin/series/:id/photos/:key` | none | 201 `{id}`, or 200 when it was there already; 404 `{error}`; 409 `{error, missing?}` |
| `POST /admin/photos/:key/discard` | none | 200 `{ok}`; 409 `{error}` for a photo that a series has |

Width and height come from the stored master, never from the browser. A step that breaks answers 500 `{error}`.

The script sends two files at a time (`client/admin/queue.ts`, `upload.ts`), adds photos to the series in the order they were chosen, and on Retry goes on from the step that failed. An answer that is not JSON means Access did not let the request through, and says to sign in again. After each photo it takes the parts of the page marked `data-refresh` anew, so that nothing typed elsewhere is lost.

### Deleting and the daily sweep

A delete writes to the database first and then removes the files. Once a day (`triggers` in `wrangler.jsonc`), `media/sweep.ts` removes the files older than 24 hours whose key no photo has: uploads given up, and files a delete could not remove. Losing a photo is the worst it could do, so it holds back in doubt. It deletes nothing it cannot ask the database about, nothing at all while the database has no photo, and nothing when a run would delete the files of more than 50 photos; the last two are logged with `console.error`, with the counts. Just before deleting the files of a photo it asks about that photo again. A run looks at most at 5,000 files and the next goes on from there (`sweep/cursor` in the bucket, saved after each page so that a run that is cut off does not repeat for ever).

## Admin

`admin/app.tsx` is a Hono app of its own. `index.ts` gives it every request whose path, as the router reads it, is `/admin` or under it, so no public route leads there and no spelling of the address goes around its guard. In front of all of it:

1. `Cache-Control: no-store`, `X-Robots-Tag: noindex` and the security headers of the site.
2. The Access token.
3. For anything but `GET` and `HEAD`, an `Origin` header of this same origin. A `GET` changes nothing.

Every page works with plain forms and no script, except uploading and reading colours from a photo. A save answers 303; a refused form answers 422 with what was typed and the reason beside the field. Each photo has a page of its own (`/admin/photos/:id`) with its fields. A new order of the series or of the home page (`/admin/series/order`, `/admin/home/order`, each with a repeated `ids`) is answered with JSON to a request that accepts it. Forms are read up to 256 KB, counted as they arrive. An uploaded photo must say its length (`Content-Length`, 411 without it), is refused from that above 20 MB, and is read by the runtime in one piece (`arrayBuffer()`), as gathering it in JavaScript would use up the CPU of the request. Its texts are in `admin/words.ts`, in English alone.

The preview (`/admin/preview/…`, the address of the public page after that) renders the pages of `web/` with the series included, draft or not. A view says where its pages and photos are (`web/urls.ts`, `Addresses`); the preview's lead to previews and to `/admin/files/<key>/<width>.webp`, which serves the sizes of any photo, `private, no-store`.

### The editor's one save

The editor is one form, posted to `/admin/series/:id` with `action` `save`, `publish` or `unpublish`. `domain/draft.ts` reads it against the stored series into what differs; what a form does not send is not touched, and what is as stored is never refused by today's rules. So saving the form as it loaded writes nothing. `data/series-save.ts` writes all of it in one D1 batch, or none.

- **Changed elsewhere.** The form carries a mark of what it was loaded with (`domain/mark.ts`: details, look, whether it has a place on the home page, credits, the order and marks of the photos it showed, and the photo chosen for phones, added since or not). Another mark now means 409, nothing written, and the page with what was typed and a new mark. Photos added meanwhile, publishing, and a look taken by itself by a series that had none (`look_new`) do not count, except where the save would write over it: the look, or the order of photos added since that someone moved. Once the script shows a series its look, `look/auto` answers with a new mark that holds it, or with one nothing matches when something else had changed.
- **Inside the write.** The route reads a revision of the series, then the series. The batch begins with a statement that fails (a null into a `NOT NULL` column) when the revision is no longer that, which rolls back the whole batch; the route then reads again.
- The `add`, `up:n`, `down:n`, `remove:n`, `earlier:id` and `later:id` actions draw the page again as asked and write nothing.
- The addresses of the old forms of the editor (`…/details`, `look`, `look/colours`, `credits`, `publish`, `unpublish`, `order`) answer 409 and write nothing, for a page left open across a deploy.

### The script of the admin

`client/admin/admin.ts`, a bundle of its own that only the admin's pages load. Besides uploading it shows the colours as they are chosen, suggests them, gives a new series its look (below), fits the preview into the editor, sets the focus point by touch, puts lists in order by dragging, adds rows of credits, and asks before unsaved changes are left. In the editor it also shows the parts as tabs (`tabs.ts`), says how saving stands (`bar.ts`, over `unsaved.ts`, which compares the form as it would be stored), marks the opening as photos are tapped (`sheet.ts`; `sheet-state.ts` over `domain/opening.ts`), draws the layouts with the photos (`pictures.ts`), offers the colour pairs (`pairs.ts` over `domain/suggest-pairs.ts`, from small copies of at most six photos) and keeps the preview up to date (`preview.ts`: the answer of the draft routes in a hidden frame that takes the place of the one in sight, the latest asked for winning). Which choices the preview's switches had is kept in `sessionStorage` (`memory.ts`). What decides something is in modules with tests (`domain/suggest-*.ts`, `client/admin/queue.ts`, `upload.ts`, `focus-point.ts`, `drag-gesture.ts`); the rest only moves it to and from the page. The server sends no style attributes: the script sets them through the CSSOM, which the policy allows.

`domain/suggest-look.ts` is given the pixels of the smallest size of a photo. The paper comes from the outer 4% at each side, in 24 bands from top to bottom, leaving out what reaches one edge or both, such as hair or a shoulder: flat where the bands agree, else a vertical gradient of up to four stops. A backdrop lit from one side is halfway between its sides. Where the edges are busy it says so and offers a flat paper, as Framed takes. The inks are colours from inside the photo, made darker or lighter only as far as it takes to read 4.5:1 on that paper, and near black or white. On a gradient that goes from dark to light there may be none. It is a suggestion: nothing is saved by it. A look that is saved unseen (`lookToTake`) takes the one colour of such a gradient instead.

Where the edges of a photo are mostly black, their top quarter too, and something lighter reaches them, the paper is that black rather than a gradient into skin or hair. Black that is most of the edges but not of their top is a floor or a dress, and is left out. On a black paper the inks are read hue by hue from the light, tinted pixels, those unlike skin first.

The server cannot read pixels, so the script sends what it found. `POST /admin/series/:id/look/auto` is for the end of the first batch of uploads: it writes only while the stored look is that of a new series, and is refused (409) with the stored one, which the page then shows (`domain/own-look.ts`: paper, ink, layout and feather), and the server chooses the layout from the stored shapes. A look saved by hand with all four as they were cannot be told from one never chosen; that would take a column. Elsewhere a change writes its own columns alone, so that it undoes nothing saved since the series was read (two tabs, or a slow request). An upload adds to the contact sheet at its end and never replaces it, so that an order or a tick not saved yet stays.

A finger drags an item of a list only after resting on it, so that a swipe still scrolls.

### The preview in the editor

The editor frames `/admin/preview/home/<slug>?framed`, the preview without its bar and with its body `inert`, drawn at the size of a screen (1440×900, or 390×844 below 1024 px) and scaled down. `POST /admin/preview[/en]/draft/:id/(home|series)` takes the editor's form and draws the same pages from it: what cannot be read yet is as stored, and its services hold nothing that writes. It holds the papers as they will be (`domain/rack.ts`), open on the series. `admin/framing.ts` lets `/admin/preview/*` alone be framed, by this origin alone (`frame-ancestors 'self'`, `X-Frame-Options: SAMEORIGIN`), and gives the editor alone `frame-src 'self'`; every other response keeps `'none'` and `DENY`.

### Access

Cloudflare Access stands in front of `/admin`, and the Worker checks the `Cf-Access-Jwt-Assertion` header itself on every request there, never the cookie: RS256, the team domain as issuer, the AUD tag as audience, expiry and start. The keys come from `<team domain>/cdn-cgi/access/certs`, are kept by `jose`, and are fetched again for an unknown key id. Two settings, neither committed:

| Setting | Value |
|---|---|
| `ACCESS_TEAM_DOMAIN` | `https://<team>.cloudflareaccess.com` |
| `ACCESS_AUD` | the Application Audience (AUD) tag of the Access application |

Set them as secrets (`npx wrangler secret put ACCESS_TEAM_DOMAIN`), which a deploy leaves alone. While either is missing or malformed the admin answers 403. There is no switch that turns the check off. `npm run dev:admin` stands in for Access on this machine instead: it makes a key, serves its certs on `127.0.0.1`, hands the Worker that address with `--var`, and signs each request in a proxy in front of it. The only other issuer the Worker accepts is such a one, on `127.0.0.1`.

## Data model

- **series**: slug, title_es, title_en, category (`beauty`, `test`, `editorial`), publication (optional; the admin calls it Magazine), paper, ink, layout (`cover`, `single`, `pair`, `framed`), feather (0 to 30, default 8: the percent of a `single` photo's width that fades into the paper at each side), home_position (null = not in the rack), position, published, timestamps.
  - `paper` is one or more colour stops. One stop is a flat colour. It is stored as JSON, validated by the domain, and only the domain turns it into CSS. Raw CSS is never stored.
- **photo**: series, storage key, width, height (upright), alt_es, alt_en, position (order on the series page), starts_developed (for the wall), on_phone, optional title_es and title_en for its tile, optional paper and ink overriding the series, focus_x and focus_y, home_position.
  - `focus_x`, `focus_y` (0 to 100, default 50) are the point that must stay visible when the photo is cropped.
  - `home_position` (null or from 0, unique within a series) marks the photos shown when the series opens on the home page, in that order. It is independent of `position`. A series with none marked opens with its first photo by position; a `pair` with its first two verticals, a `framed` series with its first two photos. An upright screen shows one photo: the first of the opening if vertical, else the one with `on_phone`, else the first vertical of the series, else the landscape (`domain/opening.ts`).
  - `on_phone` (0 or 1, one per series at most) is set by the editor's save alone, not by a photo's page.
- **person**: name, slug, url (optional).
- **credit**: series, person, role (`model`, `agency`, `makeup`, `hair`, `styling`, `retouch`), position. Unique per series, person and role. The admin types them as one row per person with their roles, and the pages show roles held by the same people together (`domain/credits.ts`): both are views of these rows.
- **setting**: key and value, for the about text in both languages, email and Instagram.

Deleting a series removes its photos and credits, and their files in R2. Deleting a person who has credits is refused.

## Security

- `/admin` sits behind Cloudflare Access **and** the Worker verifies the Access token itself (signature, audience, issuer, expiry). If the Access settings are missing, the admin is closed, never open.
- Changes need a same-origin request.
- Uploads: JPEG only, checked by content rather than file name. At most 20 MB, 12,000 px a side and 100 megapixels; no CMYK. Storage keys are generated, never taken from the file name. Location and other personal metadata are stripped before anything is stored.
- Masters are never served: a photo address can only name a size.
- Image sizes come from a fixed list, so nobody can run up transformations.
- Strict Content-Security-Policy, no third-party scripts.
- Account ids, tokens and the Access settings are GitHub secrets, never in the repository. The deploy log of a public repository is public: the scripts print no secret, and hide the database id.
- The CSP stays strict when pages take series colours (phase 2): paper and ink reach the page through one generated `<style>` element per response, carrying a per-response nonce, with class names and never `style` attributes. Only domain values get into that CSS: `domain` writes the papers (`paperToCss`), and `web/theme.ts` writes the rules around them.
- Static assets (`build/public`, made by `scripts/build-client.ts` with hashed names) are served without running the Worker, so their headers come from `src/client/_headers`.
- HTML carries the nonce, so it is sent `private, no-cache`. A photo is sent with `default-src 'none'` instead of the policy of pages.
- Unpublished photos are seen under `/admin` alone.
- Sizes are served at `/photos/<storage key>/<width>.webp`, for the widths of the photo alone, while its series is published. They are cached for a day (`public, max-age=86400`) and then revalidated by ETag, so unpublishing or deleting a photo takes effect within a day.
- The repository is public: no secrets, no photos, no real credits in it. Tests use generated images and invented names.

## Engineering rules

1. **Test first.** Write a failing test, make it pass, then refactor. A bug fix starts with a test that shows the bug.
2. **Refactor in small, behaviour-preserving steps** (Martin Fowler, *Refactoring*, 2nd ed.). Keep refactoring commits separate from behaviour commits. Smells to act on: mysterious name, duplicated code, long function, long parameter list, primitive obsession, data clumps, feature envy, shotgun surgery, speculative generality.
3. Test behaviour through public interfaces, not internals.
4. Every phase is reviewed by a separate adversarial reviewer before the pull request is opened.
5. Lint, types, format and tests must pass. No skipped tests, no `any`, no lint suppressions without a reason beside them.
6. Warn rather than block in the admin, unless saving would break the site.
7. Expected failures (bad input, a taken slug) are returned as `Result` values; exceptions are for bugs, broken infrastructure and corrupt stored data.
