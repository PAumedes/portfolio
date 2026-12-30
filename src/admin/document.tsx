import { html, raw } from 'hono/html';
import type { AdminView } from './view';
import { WORDS } from './words';

const SECTIONS = [
  ['/admin', WORDS.series],
  ['/admin/home', WORDS.homePage],
  ['/admin/people', WORDS.people],
  ['/admin/texts', WORDS.texts],
] as const;

export interface PageOptions {
  /** Without the navigation of the admin, for a page with a bar of its own. */
  readonly bare?: boolean;
}

/** A whole page of the admin around `body`. */
export function adminDocument(
  view: AdminView,
  title: string,
  body: { toString(): string },
  { bare }: PageOptions = {},
) {
  const { path, assets, nonce, theme } = view;
  // The body is rendered first: doing so collects the rules of the style element.
  const content = raw(String(body));
  return html`<!doctype html>${(
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <meta name="robots" content="noindex" />
          <title>{`${title} · ${WORDS.admin}`}</title>
          <link
            rel="preload"
            href={assets.font}
            as="font"
            type="font/woff2"
            crossorigin="anonymous"
          />
          <link rel="stylesheet" href={assets.adminCss} />
          <style nonce={nonce}>{raw(theme.css())}</style>
          <script src={assets.adminJs} defer></script>
          <link rel="icon" href={assets.favicon} type="image/svg+xml" />
        </head>
        <body>
          {!bare && (
            <header class="top">
              <nav aria-label={WORDS.navigation}>
                {SECTIONS.map(([address, name]) => (
                  <a href={address} aria-current={path === address ? 'page' : undefined}>
                    {name}
                  </a>
                ))}
                <a href="/">{WORDS.viewSite}</a>
                <a href="/cdn-cgi/access/logout">{WORDS.logOut}</a>
              </nav>
            </header>
          )}
          {content}
        </body>
      </html>
    )}`;
}
