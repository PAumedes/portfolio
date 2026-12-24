# Portfolio

The website of Patricio Aumedes, fashion photographer: `patricioaumedes.ar`.

**Status: phase 1 of 5.** There is no visible site yet. What exists is the foundation: the
rules of the site, its database, and a Worker that answers `/health` and shows a plain
not-found page. It is not deployed. See [docs/PLAN.md](docs/PLAN.md) for what comes next.

It runs on Cloudflare Workers with Hono, D1 (database) and, from phase 3, R2 (photos).

## Run it

You need Node 22.24 or newer (see `.nvmrc`). No Cloudflare account is needed; everything
runs locally.

```sh
npm ci
npm run db:migrate:local   # creates the local database
npm run dev                # http://localhost:8787/health
```

## Test it

```sh
npm test         # tests, inside the Workers runtime against a local D1
npm run check    # everything CI runs: lint, format, types, tests, build
```

`npm run format` fixes formatting.

## Where things are

| Path          | What                                              |
| ------------- | ------------------------------------------------- |
| `src/domain/` | Rules: colour, papers, series, credits, languages |
| `src/data/`   | Database repositories                             |
| `src/web/`    | Routes and pages of the public site               |
| `migrations/` | Database schema                                   |
| `test/`       | Tests, mirroring `src/`                           |
| `docs/`       | Design, architecture, plan and mockups            |

The old Laravel version of this project is in the Git history; its last commit is `0bb225d`.

## Rights

All rights reserved.
