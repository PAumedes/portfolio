# Architecture

## Stack

| Part | Choice | Why |
|---|---|---|
| Runtime | Cloudflare Workers | Free tier, no server to maintain, Patricio already uses it |
| Framework | Hono with server-rendered JSX | Every page is built from the database, so edits show at once. Small and easy to test |
| Browser code | Plain TypeScript, bundled with esbuild | Only the rack, the wall and the admin need any |
| Database | D1 (SQLite) | Free, relational, fits credits well |
| Photos | R2 | No egress fees |
| Resizing | Cloudflare Images binding | Each size is made once, then stored in R2, so the monthly free allowance is spent once per size |
| Admin login | Cloudflare Access | No passwords in our code |
| Tests | Vitest in the Workers runtime, Playwright for the browser | |

Decisions worth remembering:

- **Hono, not Astro.** Astro shines at prebuilt pages; here all content changes from the admin. Its Cloudflare adapter also changed deploy tools in December 2026.
- **Wrangler, not `cf`.** `cf` 1.0 came out on 8 December 2026. Wrangler is still supported. Move later with `cf migrate`.
- **Separate from the client galleries app.** No shared code, database or bucket. They may share the account's free limits.

## Layers

```
src/
  domain/      Pure rules: colour, papers, layouts, credits, slugs, languages. No I/O, no Cloudflare types.
  data/        D1 repositories. Rows are mapped to domain objects here and nowhere else.
  media/       R2 storage and image sizes.
  web/         Routes and JSX views for the public site.
  admin/       Routes and JSX views for the admin, behind Access.
  client/      Browser code.
  index.ts     Wires the app together.
migrations/    D1 schema, numbered, never edited once merged.
test/          Mirrors src/. Shared builders in test/support/.
```

Dependencies point inwards: `web`, `admin`, `data` and `media` may use `domain`; `domain` uses nothing. A lint rule enforces it.

## Data model

- **series**: slug, title_es, title_en, category (`beauty`, `test`, `editorial`), publication (optional), paper, ink, layout (`cover`, `single`, `pair`, `framed`), home_position (null = not in the rack), position, published, timestamps.
  - `paper` is one or more colour stops. One stop is a flat colour. It is stored as JSON, validated by the domain, and only the domain turns it into CSS. Raw CSS is never stored.
- **photo**: series, storage key, width, height, alt_es, alt_en, position, starts_developed (for the wall), optional title_es and title_en for its tile, optional paper and ink overriding the series.
- **person**: name, slug, url (optional).
- **credit**: series, person, role (`model`, `agency`, `makeup`, `hair`, `styling`, `retouch`), position. Unique per series, person and role.
- **setting**: key and value, for the about text in both languages, email and Instagram.

Deleting a series removes its photos and credits, and their files in R2. Deleting a person who has credits is refused.

## Security

- `/admin` sits behind Cloudflare Access **and** the Worker verifies the Access token itself (signature, audience, issuer, expiry). If the Access settings are missing, the admin is closed, never open.
- Changes need a same-origin request.
- Uploads: JPEG only, checked by content rather than file name, 20 MB at most. Storage keys are generated, never taken from the file name. Location and other personal metadata are stripped from everything served.
- Image sizes come from a fixed list, so nobody can run up transformations.
- Strict Content-Security-Policy, no third-party scripts.
- The repository is public: no secrets, no photos, no real credits in it. Tests use generated images and invented names.

## Engineering rules

1. **Test first.** Write a failing test, make it pass, then refactor. A bug fix starts with a test that shows the bug.
2. **Refactor in small, behaviour-preserving steps** (Martin Fowler, *Refactoring*, 2nd ed.). Keep refactoring commits separate from behaviour commits. Smells to act on: mysterious name, duplicated code, long function, long parameter list, primitive obsession, data clumps, feature envy, shotgun surgery, speculative generality.
3. Test behaviour through public interfaces, not internals.
4. Every phase is reviewed by a separate adversarial reviewer before the pull request is opened.
5. Lint, types, format and tests must pass. No skipped tests, no `any`, no lint suppressions without a reason beside them.
6. Warn rather than block in the admin, unless saving would break the site.
7. Expected failures (bad input, a taken slug) are returned as `Result` values; exceptions are for bugs, broken infrastructure and corrupt stored data.
