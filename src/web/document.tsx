import { html, raw } from 'hono/html';
import { LANGUAGES, localisedPath } from '../domain/language';
import type { View } from './view';
import { LOCALES, NAME } from './words';

interface Head {
  readonly title: string;
  readonly description?: string;
  /** Classes of the body. */
  readonly className: string;
  /** `early` runs before the page is painted; a `deferred` one once it is parsed. */
  readonly script?: { readonly src: string; readonly run: 'early' | 'deferred' };
}

/** A whole HTML document around `body`. */
export function htmlDocument(view: View, head: Head, body: { toString(): string }) {
  // The body is rendered first: doing so collects the rules of the style element.
  const content = raw(String(body));
  const { language, path, origin, assets, nonce, theme } = view;
  const url = `${origin}${localisedPath(language, path)}`;
  return html`<!doctype html>${(
      <html lang={language}>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>{head.title}</title>
          <link
            rel="preload"
            href={assets.font}
            as="font"
            type="font/woff2"
            crossorigin="anonymous"
          />
          <link rel="stylesheet" href={assets.css} />
          <style nonce={nonce}>{raw(theme.css())}</style>
          <link rel="icon" href={assets.favicon} type="image/svg+xml" />
          {head.description && (
            <>
              <meta name="description" content={head.description} />
              <link rel="canonical" href={url} />
              {LANGUAGES.map((other) => (
                <link
                  rel="alternate"
                  hreflang={other}
                  href={`${origin}${localisedPath(other, path)}`}
                />
              ))}
              <link rel="alternate" hreflang="x-default" href={`${origin}${path}`} />
              <meta property="og:type" content="website" />
              <meta property="og:site_name" content={NAME} />
              <meta property="og:locale" content={LOCALES[language]} />
              <meta property="og:title" content={head.title} />
              <meta property="og:description" content={head.description} />
              <meta property="og:url" content={url} />
            </>
          )}
          {/* In the head, so it hears of photos that fail while the page is still arriving. */}
          <script src={assets.photos}></script>
          {head.script && (
            <script src={head.script.src} defer={head.script.run === 'deferred'}></script>
          )}
        </head>
        <body class={head.className}>{content}</body>
      </html>
    )}`;
}

export const pageTitle = (title: string): string => `${title} · ${NAME}`;
