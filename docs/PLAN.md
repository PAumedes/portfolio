# Plan

One pull request per phase. Patricio merges each one before the next begins.

## Phase 1: foundation

- Remove the Laravel project. It stays in the Git history; the last commit is `0bb225d`.
- Tooling: TypeScript (strict), ESLint, Prettier, Vitest in the Workers runtime, Wrangler, GitHub Actions.
- `domain/`: colours and contrast, papers, series layouts, credits, slugs, languages.
- `migrations/` and `data/`: schema and repositories.
- A Worker that answers `/health` and a plain not-found page with security headers.
- Documentation for people and agents.

Done when: CI is green, the domain and data layers are covered by tests, and a new agent can start from `CLAUDE.md` alone.

## Phase 2: public site

Home with the paper rack, All work with the swatch wall, series pages, people pages, about, contact, both languages. A person page is a 404 when the person has no published series. esbuild arrives in this phase. Browser tests for the rack, the wall, keyboard use, reduced motion and no JavaScript. Sample data uses generated images.

## Phase 3: photos

Upload pipeline into R2, fixed sizes in WebP (Images makes AVIF only up to 1,200 px), stored variants, metadata stripped, cache headers, responsive pages. No upload page or endpoint: that needs the admin login.

## Phase 4: admin

Access login. Create, edit, reorder, publish and delete series; upload, edit, reorder and delete photos; manage people and credits; edit about and contact. Suggests paper and ink from the photo itself, warns on low contrast, previews before publishing. Works on a phone.

Built in two parts: first the server, every page with plain forms, and the preview; then the script of the admin (upload, suggested colours, focus point, dragging) and the contact sheet of photos.

- Feather width per series for `single` (some skies need a wider fade than 8%).
- Suggest the paper from the photo's edges, as a vertical gradient when they are uneven.
- Upload with `media/photo-store.ts`: one request to receive, then one for each size. Show its warnings. Delete the files of a deleted photo or series.

## Phase 5: launch

The Access application covers `/admin` on the site's domain; put its team domain and AUD tag in the secrets `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD`.

Cloudflare resources, deploy from GitHub Actions, `patricioaumedes.ar`, redirect from `patricioaumedes.com.ar`, share images, sitemap, speed check, WebKit and Firefox tests, real content. [LAUNCH.md](LAUNCH.md) is the owner's guide: merging does not launch the site.

Left to the owner: the steps of the guide, and the real content through the admin.

## After the launch: photos first

Launched on 26 December 2026. No large name anywhere; a series takes its look from its first photos; publishing puts it on the home page and shows that page first; a warning for a series still on white; a series that opens with a landscape shows it on the first screen.

## Needed from Patricio

- Real credits for each series, including which ones an outside retouch studio retouched.
- Email and Instagram to show, and a short about text.
- To launch: R2 turned on, an Access application for `/admin`, a Cloudflare API token and four GitHub secrets ([LAUNCH.md](LAUNCH.md)).
