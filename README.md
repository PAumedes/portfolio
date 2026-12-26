# Portfolio

The website of Patricio Aumedes, fashion photographer: `patricioaumedes.ar`.

**Status: phase 5 of 5, built and waiting to be merged.** The public site in Spanish and
English, photos served in several sizes, and the admin that publishes them. Launching it is a
step of its own, after the merge: [docs/LAUNCH.md](docs/LAUNCH.md). See
[docs/PLAN.md](docs/PLAN.md).

It runs on Cloudflare Workers with Hono, D1 (database) and R2 (photos).

## See it

You need Node 22.24 or newer (see `.nvmrc`). No Cloudflare account is needed; everything
runs locally.

```sh
npm ci
npm run sample   # fills the local database and bucket with invented series
npm run dev      # http://localhost:8787
```

`npm run dev:admin` instead opens the admin too, at http://127.0.0.1:8787/admin, standing in
for Cloudflare Access on your machine. [docs/ADMIN.md](docs/ADMIN.md) says how to use it.

### With your own photos

`npm run sample -- path/to/folder` loads a folder holding JPEGs and a `manifest.json` instead,
and `--first <series address>` starts the home page rack with that series.
Each photo goes through the same
cleaning and resizing as an upload, so it must be a JPEG of at most 20 MB. It replaces the
local data and never touches anything online. Keep the folder outside the
repository.

```json
{
  "people": [{ "name": "A name", "url": "https://example.com" }],
  "settings": { "about_es": "", "about_en": "", "email": "", "instagram": "" },
  "series": [
    {
      "title": { "es": "Lila", "en": "Lilac" },
      "category": "beauty",
      "publication": "A magazine",
      "paper": "#fde9fb",
      "ink": "#a3125f",
      "layout": "single",
      "credits": [{ "person": "A name", "role": "model" }],
      "photos": [
        {
          "file": "one.jpg",
          "alt": { "es": "Retrato", "en": "Portrait" },
          "focus": { "x": 50, "y": 30 },
          "home": 0,
          "developed": true
        }
      ]
    }
  ]
}
```

- `category`: `beauty`, `test` or `editorial`. `layout`: `cover`, `single`, `pair` or `framed`.
- `role`: `model`, `agency`, `makeup`, `hair`, `styling` or `retouch`.
- `paper` is one colour, or `{ "direction": "vertical", "stops": [{ "colour": "#e7e6e4",
"position": 0 }, …] }` (`horizontal` too).
- `focus` is the point that stays visible when a photo is cropped, in percent. `home` marks the
  photos that open the series on the home page, from 0.
- A photo may have its own `title` (both languages), `paper` and `ink`.
- Series appear in the order written. `"rack": false` keeps one off the home page;
  `"published": false` makes it a draft.
- Only `title`, `category`, `paper`, `ink`, `layout`, and each photo's `file` and `alt` are
  required.

## Test it

```sh
npm test               # tests, inside the Workers runtime against a local D1 and R2
npm run check          # lint, format, types, tests, build
npm run test:browser   # Playwright, after `npx playwright install chromium`
npm run test:engines   # Safari's engine and Firefox, after `npx playwright install webkit firefox`
```

CI runs the last three. `npm run format` fixes formatting.

## Where things are

| Path          | What                                              |
| ------------- | ------------------------------------------------- |
| `src/domain/` | Rules: colour, papers, series, credits, languages |
| `src/data/`   | Database repositories                             |
| `src/web/`    | Routes and pages of the public site               |
| `src/admin/`  | The admin, behind Cloudflare Access               |
| `src/media/`  | Photos in R2: receiving, sizes, serving, sweeping |
| `src/client/` | Stylesheet and browser code                       |
| `scripts/`    | Client build, sample data and deploy              |
| `migrations/` | Database schema                                   |
| `test/`       | Tests, mirroring `src/`                           |
| `docs/`       | Design, architecture, plan and mockups            |

The old Laravel version of this project is in the Git history; its last commit is `0bb225d`.

## Rights

All rights reserved.
